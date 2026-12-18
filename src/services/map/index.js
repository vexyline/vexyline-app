/**
 * Keeping maps current — INCREMENTALLY. Nothing here rebuilds a whole map
 * after a change; each change replaces only the rows its owner produced
 * (db/maps.replaceOwned):
 *
 *   updateProjectFile(map, path, text)   one file after an edit
 *   syncNotebook()                       only entries whose signature changed,
 *                                        plus removal of deleted ones
 *   syncConversation(roomId)             only messages not yet mapped
 *   mapsFor(roomId)                      what an assistant here may navigate
 *
 * Orphaned shared nodes (a term nobody uses after an edit) are collected
 * after each update, so the map stays consistent both ways.
 */
import {
  saveMap, saveMapRow, replaceOwned, ownersOf, ownerSignatures, getMap, listMaps, fileNodes,
} from '../../db/maps';
import { readText } from '../documents/storage';
import { appGetState } from '../appState';
import { listMessages } from '../../db/messages';
import { fileGraph, isCodePath, buildProjectMap, indexProjectFiles } from './builders/project';
import { CONTRACT as INDEX_CONTRACT } from '../core/codeIndex';
import { listFiles, readFile as readWorkspaceFile } from '../workspace/storage';
import { artifactGraph, signatureOf, termInputs, NOTEBOOK_MAP } from './builders/notebook';
import { proseTermsBatch } from './terms';
import { messageGraph, convMapId } from './builders/conversation';
import { indexCode } from '../core/codeIndex';

/**
 * One file changed: re-map that file only. The code index comes from the
 * native Rust core when it is linked (services/core/codeIndex), else its
 * JS port — the same contract either way.
 */
export async function updateProjectFile(map, path, text) {
  const files = await fileNodes(map.id);
  const fileSet = new Set(files.map(n => n.contentRef));
  fileSet.add(path);
  const index = isCodePath(path) ? await indexCode(path, text) : null;
  const g = fileGraph({ mapId: map.id, path, text, fileSet, index });
  return replaceOwned(map.id, path, g);   // orphans are cleaned inside, scoped
}

/** Bring the Notebook map up to date: changed entries only. */
/** How many Notebook entries a sync would remap (cheap: one signature read). */
export async function notebookStaleCount() {
  const artifacts = appGetState().notebook?.artifacts || [];
  const sigs = await ownerSignatures(NOTEBOOK_MAP, 'artifact');
  return artifacts.filter(a => sigs.get(a.id) !== signatureOf(a)).length;
}

/** onProgress(done, total): entries remapped so far. */
export async function syncNotebook({ onProgress } = {}) {
  const st = appGetState();
  const artifacts = st.notebook?.artifacts || [];
  const rooms = st.rooms?.rooms || [];
  const assistants = (st.contacts?.contacts || []).filter(c => c.type === 'assistant');
  await saveMapRow({
    id: NOTEBOOK_MAP, kind: 'notebook', title: 'Library', rootId: `${NOTEBOOK_MAP}:notebook:`,
    summary: `${artifacts.length} entries`,
    meta: { limitations: ['Entries are linked through the terms they mention; "mentions" of plain keywords are low-confidence.'] },
  });
  // The root is shared (no owner): make sure it exists.
  await replaceOwned(NOTEBOOK_MAP, '__root', {
    nodes: [{ id: `${NOTEBOOK_MAP}:notebook:`, type: 'notebook', title: 'Library', provenance: 'inventory', owner: null }],
  });

  const present = new Set(artifacts.map(a => a.id));
  let changed = 0;
  let removed = 0;
  // One read of every entry's signature (was one read PER entry).
  const sigs = await ownerSignatures(NOTEBOOK_MAP, 'artifact');
  const todo = artifacts.filter(a => sigs.get(a.id) !== signatureOf(a)).length;
  // A workflow links to its workspace's entry: workspace id → entry id.
  const workspaceEntries = new Map(artifacts.filter(a => a.type === 'workspace' && a.workspaceId).map(a => [a.workspaceId, a.id]));
  const workspaceByName = new Map(artifacts.filter(a => a.type === 'workspace' && a.workspaceId && a.title).map(a => [String(a.title).trim().toLowerCase(), a.workspaceId]));
  for (const a of artifacts) {
    if (sigs.get(a.id) === signatureOf(a)) continue;   // unchanged: untouched
    // Imported documents keep their text in a file: map the full text.
    const text = a.textUri ? await readText(a.textUri).catch(() => null) : null;
    // Term extraction — the heavy part — in the Rust core when linked.
    const terms = await proseTermsBatch(termInputs(a, text));
    await replaceOwned(NOTEBOOK_MAP, a.id, artifactGraph({ artifact: a, rooms, assistants, text, terms, workspaceEntries, workspaceByName }));
    // Let a frame through between entries: a long remap must not freeze scrolling.
    await new Promise(r => setTimeout(r, 0));
    changed += 1;
    onProgress?.(changed, todo);
  }
  for (const owner of await ownersOf(NOTEBOOK_MAP)) {
    if (owner !== '__root' && !present.has(owner)) { await replaceOwned(NOTEBOOK_MAP, owner, {}); removed += 1; }
  }
  return { changed, removed };
}

/** Add this conversation's new messages to its map (older ones untouched). */
export async function syncConversation(roomId) {
  const st = appGetState();
  const room = (st.rooms?.rooms || []).find(r => r.id === roomId) || { id: roomId };
  const mapId = convMapId(roomId);
  await saveMapRow({ id: mapId, kind: 'conversation', title: room.title || room.code || 'Conversation', scopeId: roomId, rootId: `${mapId}:conversation:${roomId}` });
  await replaceOwned(mapId, '__root', {
    nodes: [{ id: `${mapId}:conversation:${roomId}`, type: 'conversation', title: room.title || room.code || 'Conversation', contentRef: roomId, provenance: 'inventory', owner: null }],
  });
  const done = new Set(await ownersOf(mapId));
  const messages = (await listMessages(roomId, { limit: 400 }).catch(() => [])).slice().reverse();
  let q = null;
  let added = 0;
  for (const m of messages) {
    const g = messageGraph({ roomId, message: m, previousQuestionId: q });
    if (!done.has(m.id) && (g.nodes.length || g.edges.length)) {
      await replaceOwned(mapId, m.id, g);
      added += 1;
    }
    q = g.questionId;
  }
  return { added };
}

/** Maps visible from a room: every project, the Notebook, this conversation. */
export async function mapsFor(roomId) {
  const projects = await listMaps({ kind: 'project' });
  const notebook = await getMap(NOTEBOOK_MAP);
  const conv = roomId ? await getMap(convMapId(roomId)) : null;
  return [...projects, notebook, conv].filter(Boolean);
}

// Kept for callers of the old names.
export const refreshNotebookMap = syncNotebook;
export const refreshConversationMap = syncConversation;

// ── Project maps for every workspace, in the current design ─────────────────

const SKIP_DIRS = /(^|\/)(node_modules|\.git|\.expo|\.vexyline|dist|build|out|target|coverage|__pycache__|\.next|Pods|\.gradle|\.idea|\.vscode|vendor)(\/|$)/;
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|gz|tgz|jar|so|dylib|dll|exe|bin|ttf|otf|woff2?|mp3|mp4|mov|wav|ogg|apk|aab|ipa|keystore|db|sqlite|lock)$/i;
const MAX_FILE = 300 * 1024;
const MAX_FILES = 3000;

/** Is this map built by the current indexer (code index contract)? */
export const isCurrentProjectMap = (m) => !!m && m.meta?.indexContract === INDEX_CONTRACT;

/**
 * The project map of a workspace, built or rebuilt when missing or made by
 * an older indexer. Workspaces the assistant created (no .zip) and ones
 * imported before the code index get one the first time they are needed.
 * `workspace`: { id, name?, projectId? }. → map | null (no files)
 */
export async function ensureProjectMap(workspace, { force = false } = {}) {
  if (!workspace?.id) return null;
  const existing = (await listMaps({ kind: 'project', scopeId: workspace.id })).find(m => m.scopeId === workspace.id) || null;
  if (existing && !force && isCurrentProjectMap(existing)) return existing;
  const entries = listFiles(workspace.id)
    .filter(f => !SKIP_DIRS.test(f.path) && !BINARY_EXT.test(f.path) && (f.size || 0) <= MAX_FILE)
    .slice(0, MAX_FILES);
  const files = [];
  const skipped = [];
  for (const f of entries) {
    const text = await readWorkspaceFile(workspace.id, f.path).catch(() => null);
    if (text == null || /\u0000/.test(text.slice(0, 8000))) skipped.push(f.path);
    else files.push({ path: f.path, text });
  }
  if (!files.length && !existing) return null;
  const indexes = await indexProjectFiles(files);
  const built = buildProjectMap({
    mapId: existing?.id || `map_${workspace.id}`, workspaceId: workspace.id,
    projectId: workspace.projectId || existing?.meta?.projectId || null,
    name: workspace.name || existing?.title || workspace.id, files, skipped, indexes,
  });
  built.map.meta = { ...built.map.meta, indexContract: INDEX_CONTRACT };
  await saveMap(built);
  return built.map;
}

/**
 * Once per launch, in the background: every workspace gets a current project
 * map (old ones are rebuilt), and Notebook entries mapped by an older builder
 * are remapped (syncNotebook compares builder versions).
 */
export async function upgradeMaps({ workspaces = [] } = {}) {
  let rebuilt = 0;
  for (const ws of workspaces) {
    try {
      const before = (await listMaps({ kind: 'project', scopeId: ws.id })).find(m => m.scopeId === ws.id);
      if (isCurrentProjectMap(before)) continue;
      if (await ensureProjectMap(ws)) rebuilt += 1;
    } catch (e) { console.warn('[maps] upgrade', ws.id, e?.message); }
  }
  const notebook = await syncNotebook().catch(() => ({ changed: 0 }));
  return { rebuilt, notebookChanged: notebook.changed };
}

/**
 * EVERY write to a workspace re-maps that file (round 30 C5): write_file,
 * append parts, undo, checkpoints, sync and the apps' own writes went to
 * the journal without touching the map — the map went stale and assistants
 * editing big projects worked from old structure. Debounced per file; only
 * workspaces that already have a project map; a deleted file loses its rows.
 */
let following = false;
export function followWorkspaceWrites({ onChange } = {}) {
  if (following) return;
  following = true;
  // eslint-disable-next-line global-require
  const { onWorkspaceChange } = require('../workspace/journal');
  const timers = new Map();
  onWorkspaceChange((wsId, path) => {
    if (!wsId || !path || SKIP_DIRS.test(path) || BINARY_EXT.test(path)) return;
    const key = `${wsId}|${path}`;
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(async () => {
      timers.delete(key);
      try {
        const map = (await listMaps({ kind: 'project', scopeId: wsId })).find(m => m.scopeId === wsId);
        if (!map) return;
        const text = await readWorkspaceFile(wsId, path).catch(() => null);
        if (text == null) await replaceOwned(map.id, path, { nodes: [], edges: [] });
        else if (text.length <= MAX_FILE && !/\u0000/.test(text.slice(0, 8000))) await updateProjectFile(map, path, text);
        onChange?.(wsId, path);
      } catch (e) { console.warn('[maps] follow', path, e?.message); }
    }, 400));
  });
}
