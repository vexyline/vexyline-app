import { t as tx } from '../../i18n';
/**
 * Upload a project as a .zip → a workspace + its project map.
 *
 *   1. keep the archive unchanged (original.zip)
 *   2. unpack text files into the workspace (build output, dependencies,
 *      binaries and very large files are skipped — and listed as skipped)
 *   3. build the project map (services/map/builders/project.js) and save it
 *   4. add a 'workspace' entry to the Notebook and a note in the room
 *
 * A job like any import: progress in the Notebook, cancellable.
 */
import { unzipSync, strFromU8 } from 'fflate';
import { startJob } from '../jobs/jobs';
import { generateLocalId } from '../../utils/guestId';
import { addArtifact } from '../../store/slices/notebookSlice';
import { messageStore } from '../../db/store';
import { saveMapInPieces } from '../../db/maps';
import { readBytes } from '../documents/storage';
import { buildProjectMap, indexProjectFiles } from '../map/builders/project';
import { writeFile, keepArchive, listFiles as listWorkspace, deleteFile } from './storage';
import { ensureProject, ensureWorkspace, recordWorkspaceImport } from '../../db/workspaces';
import { normalizeArchiveMember } from './archivePaths';

const SKIP_DIRS = /(^|\/)(node_modules|\.git|\.expo|dist|build|out|target|coverage|__pycache__|\.next|Pods|\.gradle|\.idea|\.vscode|vendor)(\/|$)/;
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|gz|tgz|jar|so|dylib|dll|exe|bin|ttf|otf|woff2?|mp3|mp4|mov|wav|ogg|apk|aab|ipa|keystore|db|sqlite|lock)$/i;
const MAX_FILE = 300 * 1024;
const MAX_FILES = 3000;

const isBinary = (u8) => {
  const n = Math.min(u8.length, 8000);
  for (let i = 0; i < n; i++) if (u8[i] === 0) return true;
  return false;
};

/** Pure: archive bytes → { files: [{path, text}], skipped: [path] }. */
export function unpackProject(bytes) {
  const entries = unzipSync(bytes);
  const paths = Object.keys(entries).filter(p => !p.endsWith('/'));
  const normalized = paths.map(raw => ({ raw, ...normalizeArchiveMember(raw) }));
  // A zip of "project/…" — strip the single top folder so paths start at the project root.
  const safe = normalized.filter(p => !p.unsafe);
  const tops = new Set(safe.map(p => p.path.split('/')[0]));
  const prefix = tops.size === 1 && safe.every(p => p.path.includes('/')) ? `${[...tops][0]}/` : '';
  const files = [];
  const skipped = [];
  const rejected = [];
  for (const { raw, path: normalizedPath, unsafe } of normalized) {
    if (unsafe) {
      rejected.push({ path: raw, reason: 'unsafe_path' });
      continue;
    }
    const candidate = normalizedPath.startsWith(prefix) ? normalizedPath.slice(prefix.length) : normalizedPath;
    const absolute = normalizedPath.startsWith('/') || /^[A-Za-z]:($|\/)/.test(normalizedPath);
    const parts = candidate.split('/');
    if (absolute || parts.some(p => p === '..')) {
      rejected.push({ path: raw, reason: 'unsafe_path' });
      continue;
    }
    const path = parts.filter(p => p && p !== '.').join('/');
    const u8 = entries[raw];
    if (!path || SKIP_DIRS.test(path) || BINARY_EXT.test(path) || u8.length > MAX_FILE || isBinary(u8) || files.length >= MAX_FILES) {
      skipped.push(path || raw);
      continue;
    }
    files.push({ path, text: strFromU8(u8) });
  }
  return { files, skipped, rejected, archiveRoot: prefix ? prefix.slice(0, -1) : null };
}

/** The app.json of an imported project, when it makes it an app (engine bevy / canvas / web). Pure — tested. */
export function appManifestOf(files = []) {
  const f = files.find(x => x.path === 'app.json');
  if (!f) return null;
  let m;
  try { m = JSON.parse(f.text); } catch { return null; }
  if (!m || typeof m !== 'object' || !['bevy', 'canvas', 'web'].includes(m.engine)) return null;
  return { engine: m.engine, title: typeof m.title === 'string' && m.title.trim() ? m.title.trim().slice(0, 80) : null };
}

/**
 * Round 90 ("when we update projects from .zip we don't get any conflicts"): a .zip with the name of
 * one imported before (in the same folder) UPDATES that entry — same workspace, files replaced, files
 * gone from the .zip removed — instead of a second copy. Pure — tested. → the entry or null.
 */
export function sameImport(artifacts, archiveName, folderId = null) {
  const n = String(archiveName || '').trim().toLowerCase();
  if (!n) return null;
  return (artifacts || []).find(a => (a.type === 'workspace' || a.type === 'app') && a.origin === 'import' && a.workspaceId
    && String(a.archiveName || '').toLowerCase() === n && (a.folderId || null) === (folderId || null) && !a.previewing) || null;
}

export function importWorkspaceZip({ asset, roomId = null, assistantId = null, dispatch, userId = null, displayName = null, projectId = null, projectName = null, workspaceId: requestedWorkspaceId = null, folderId = null }) {
  const name = (asset.name || 'project.zip').replace(/\.zip$/i, '');
  const before = requestedWorkspaceId ? null : sameImport(require('../../store').store.getState().notebook?.artifacts, asset.name || 'project.zip', folderId);   // eslint-disable-line global-require
  const workspaceId = requestedWorkspaceId || before?.workspaceId || `ws_${generateLocalId()}`;
  const resolvedProjectId = projectId || before?.projectId || `project_${generateLocalId()}`;
  const mapId = `map_${workspaceId}`;
  const job = startJob({ kind: 'import', title: tx('steps.project', 'Project: {{p1}}', { p1: name }), roomId, assistantId });

  (async () => {
    try {
      const bytes = await job.step({ kind: 'read', label: tx('steps.readingTheArchive', 'Reading the archive') }, () => readBytes(asset.uri));
      const unpacked = await job.step({ kind: 'read', label: tx('steps.unpacking', 'Unpacking') }, async () => unpackProject(bytes));
      const { files, skipped, rejected, archiveRoot } = unpacked;
      if (job.signal.aborted) { job.cancel(); return; }
      if (rejected.length) throw Object.assign(new Error('unsafe_archive_paths'), {
        detail: `Archive contains ${rejected.length} unsafe path(s); no project files were written.`, rejected,
      });
      keepArchive(workspaceId, bytes);
      await ensureProject({ id: resolvedProjectId, displayName: projectName || displayName || name });
      await ensureWorkspace({ id: workspaceId, projectId: resolvedProjectId, displayName: displayName || name, rootKey: workspaceId });
      await recordWorkspaceImport({ id: `import_${generateLocalId()}`, workspaceId, archiveName: asset.name || 'project.zip', archiveRoot, byteCount: bytes.length, rejectedPaths: rejected, provenance: { source: 'archive', roomId, assistantId, userId } });
      job.progress(0.4);
      await job.step({ kind: 'plan', label: tx('steps.savingFiles', 'Saving {{p1}} files', { p1: files.length }) }, async () => {
        // An update: what the newer .zip no longer has goes (its built files stay — game/, dist/).
        if (before) {
          const keep = new Set(files.map(f => f.path));
          for (const f of listWorkspace(workspaceId)) {
            const p = f.path || f;
            if (!keep.has(p) && !/^(game|dist|build|target|\.vexyline)\//.test(p)) { try { deleteFile(workspaceId, p); } catch { /* */ } }
          }
        }
        files.forEach(f => writeFile(workspaceId, f.path, f.text));
      });
      // Code is indexed first — by the native core when it is linked, off
      // the JS thread — then turned into graph rows.
      const indexes = await job.step({ kind: 'retrieve', label: tx('steps.indexingTheCode', 'Indexing the code') },
        () => indexProjectFiles(files, { signal: job.signal, onProgress: p => job.progress(0.4 + 0.25 * p) }));
      const built = buildProjectMap({ mapId, workspaceId, projectId: resolvedProjectId, name: displayName || name, files, skipped, indexes });
      job.progress(0.7);
      // Saved in small per-file pieces in the background lane, so a reply
      // can use the database while a big project is being mapped.
      await job.step({ kind: 'retrieve', label: tx('steps.mappingTheProject', 'Mapping the project') },
        () => saveMapInPieces(built, { onProgress: p => job.progress(0.7 + 0.3 * p) }));

      const artifactId = `art_${workspaceId}`;
      // Round 87: a zip that IS an app (an app.json naming its engine — a Bevy game, a canvas or web
      // app) comes in as an App entry: it opens, builds and publishes like one made here.
      const app = appManifestOf(files);
      dispatch(addArtifact({ ...(folderId ? { folderId } : {}),
        id: before?.id || artifactId, type: app ? 'app' : 'workspace', ...(app ? { engine: app.engine } : {}), title: app?.title || built.map.title, origin: 'import',
        archiveName: asset.name || 'project.zip',
        createdAt: before?.createdAt || new Date().toISOString(), ...(before ? { updatedAt: new Date().toISOString() } : {}), roomId, assistantId,
        projectId: resolvedProjectId, workspaceId, mapId,
        preview: built.map.summary,
        // Round 91: an app's page comes from its files — its map summary is not its content (an app
        // without its files opened as this text).
        ...(app ? { summary: built.map.summary } : { content: `${built.map.summary}\n\nLimitations:\n${built.map.meta.limitations.map(l => `- ${l}`).join('\n')}` }),
      }));
      job.patch({ artifactId: before?.id || artifactId });
      if (roomId) {
        const id = generateLocalId();
        messageStore.add(roomId, {
          id, clientMessageId: id, userId, displayName, role: 'user', isOwn: true, createdAt: new Date().toISOString(),
          originalText: `🗺 ${built.map.title} mapped — ${built.map.summary}.`,
        });
      }
      job.done({ artifactId: before?.id || artifactId, result: { files: files.length, skipped: skipped.length, nodes: built.nodes.length, edges: built.edges.length } });
    } catch (e) {
      if (job.signal.aborted || e?.name === 'AbortError') job.cancel();
      else job.fail(e?.detail || e?.message || 'Project import failed');
    }
  })();
  return job;
}
