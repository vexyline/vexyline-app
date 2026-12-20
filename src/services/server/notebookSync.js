/**
 * NOTEBOOK SYNC — the Notebook kept in step with a linked server
 * (roadmap step 2). Turned on per server ("Sync my Notebook").
 *
 *   setNotebookSync(instanceId, on)   on: every entry and folder goes up, then followed
 *   configureNotebookSync(store)      at start: listen both ways
 *
 * OUT: the store is watched; an entry whose object changed (Redux makes a new
 * one per change) is put 1 s after it settles — only when its CONTENT changed
 * (hash) — naming the version it was based on; removed → entry.delete.
 * Folders travel as entries of type "folder" (`folder:<id>`).
 * IN: entry.changed → the entry added / changed / removed here; its files
 * downloaded first. A conflict copy (both devices changed it) arrives as its
 * own entry titled "… (conflict copy)" — nothing is lost, you choose.
 *
 * What travels: title, type, text, folder, access, sizes, transcript cues,
 * app icon and settings; photos / videos / recordings as blobs (their file
 * and their still frame).
 *
 * WHAT syncs is chosen per host (round 31 L9 — a host sees what it stores):
 * `instance.syncScope = { kinds: [..] | null (all), folders: [..] | null (all) }`
 * with kinds notes | media | apps | workflows | projects, and folder ids
 * ('none' = entries outside any folder). Turning it on runs as a JOB (Jobs).
 *
 * PROJECTS (workspaces, apps made of files — round 31 L11): the entry, plus a
 * file list `ws:<workspaceId>` naming each file's blob (the project's context
 * cards too). A changed file goes up on its own (2.5 s after the last write);
 * on the other device the files are written into the same workspace id.
 *
 * YOUR ASSISTANTS (round 96 — "how do assistants sync across devices, including ones that never
 * touch a server, and logging in on another device?"): each assistant you made travels as an entry
 * `asst:<id>` (kind "assistants") with its instructions, model choices and picture — never a key:
 * provider keys stay in this device's keychain, and a model the other device does not have falls
 * back to its routing. Others' assistants (from a server or the directory) and the built-in one stay
 * as they are. Edited on two devices: the later edit wins (no copies).
 */
import { File, Directory, Paths } from 'expo-file-system';
import { addContact, updateContact, removeContact } from '../../store/slices/contactsSlice';
import { addArtifact, patchArtifact, removeArtifacts, addFolder, renameFolder, setFolderAccess, removeFolder, moveFolder } from '../../store/slices/notebookSlice';
import { upsertInstance } from '../../store/slices/instancesSlice';
import { maxSyncBytes } from './hostRuns';
import { connectionOf, onServerEvent } from './instances';
import { uploadFile, localFile } from './blobs';
import { isLocalFile } from '../../utils/localUri';
import { entryText, textInFile } from '../../utils/entryText';
import { canon, hashOf, fileThere } from './roomSync';
import { t as tx } from '../../i18n';
import { startJob } from '../jobs/jobs';
import { onWorkspaceChange } from '../workspace/journal';
import { listFiles as listWsFiles, listDir, workspaceDir, writeBase64, deleteFile as deleteWsFile } from '../workspace/storage';
import { cmp } from '../../utils/compare';

const SETTLE_MS = 1000;
const TEXT_INLINE = 300000;   // longer text goes as a file (entries are ≤ 512 KB)
export const FIELDS = ['title', 'kind', 'folderId', 'access', 'createdAt', 'origin', 'words', 'durationMillis', 'width', 'height', 'mime', 'cues', 'appIcon', 'appSettings', 'videoRatio', 'lang', 'summary', 'workspaceId', 'projectId', 'generation', 'fileCount', 'format', 'fileName', 'transcript',
  // Round 91: an app's engine (a Bevy game opened as its summary text elsewhere), the .zip it came from
  // (a newer one updates it, on any device), and where it is online.
  'engine', 'archiveName', 'online',
  // Round 153: a web app's address (a hosted project opened inside Vexyline — "Open in Vexyline", or
  // hosting_app for a whole server). Without it the entry arrived elsewhere as an app with nothing to open.
  'url',
  // Round 156: a web app's Library project (its Files open it).
  'sourceId'];
/** Bumped when FIELDS grows: entries are sent again once so the host has the new fields. */
export const FIELDS_V = 156;

/** Which group an entry belongs to, for choosing what syncs. */
export const SYNC_KINDS = ['notes', 'media', 'apps', 'workflows', 'projects', 'assistants'];

// ── your assistants (round 96) ──────────────────────────────────────────
export const ASST = 'asst:';
/** An assistant of yours that travels: made here, not a server's or someone else's, not the built-in one. Pure — tested. */
export const ownAssistant = (c) => !!c && c.type === 'assistant' && !c.serverRef && !c.serverId && !c.instanceId && c.source !== 'builtin' && !c.isBuiltIn;
/** Fields that only mean something on this device. */
const ASST_LOCAL = ['avatarUri', 'syncedFrom', 'unread', 'lastSeenAt', 'typing'];
/** An assistant → what the host keeps (no local file paths, never a key). Pure — tested. */
export function assistantBody(c) {
  const a = {};
  for (const [k, v] of Object.entries(c || {})) {
    if (ASST_LOCAL.includes(k) || v === undefined) continue;
    if (/key|secret|token|password/i.test(k)) continue;
    a[k] = v;
  }
  if (a.blueprint && typeof a.blueprint === 'object') a.blueprint = { ...a.blueprint, avatarUri: null };
  return { type: 'assistant', assistant: a };
}
/** Whether this host takes assistants (everything, or "assistants" chosen). */
const assistantsIn = (scope) => !Array.isArray(scope?.ids) && (!Array.isArray(scope?.kinds) || scope.kinds.includes('assistants'));
async function assistantOut(inst, c) {
  const body = assistantBody(c);
  if (c.avatarUri && isLocalFile(c.avatarUri)) {
    try { body.avatarBlob = await uploadFile(inst, c.avatarUri, 'image/jpeg'); } catch { /* the colour and icon still travel */ }
  }
  await put(inst, `${ASST}${c.id}`, 'assistant', body);
}
export function kindOf(a) {
  if (!a) return 'notes';
  if (a.type === 'workspace') return 'projects';
  if (a.type === 'app') return 'apps';
  if (a.type === 'workflow') return 'workflows';
  if (['image', 'video', 'audio', 'file', 'model3d'].includes(a.type)) return 'media';
  return 'notes';
}
/** Is this entry in what the person chose to sync with this host? */
export function inScope(scope, a) {
  if (!a) return false;
  // A SERVER's entry is the server's (serverNotebook.js), never part of your own sync.
  if (a.serverId) return false;
  // Entries chosen one by one (the Notebook's selection mode): exactly those.
  if (Array.isArray(scope?.ids)) return scope.ids.includes(a.id);
  const kinds = scope?.kinds;
  if (Array.isArray(kinds) && !kinds.includes(kindOf(a))) return false;
  // An app made of files needs "projects" too (its files are a workspace).
  if (a.type === 'app' && a.workspaceId && Array.isArray(kinds) && !kinds.includes('projects')) return false;
  const folders = scope?.folders;
  if (Array.isArray(folders) && !folders.includes(a.folderId || 'none')) return false;
  return true;
}

let storeRef = null;
let book = { entries: {} };        // instanceId → { id → { v, h } } kept as book.entries[`${inst}|${id}`]
let applying = false;
let last = { artifacts: null, folders: null, contacts: null };
const timers = new Map();

// ── bookkeeping ─────────────────────────────────────────────────────────
const bookFile = () => new File(Paths.document, 'notebook-sync.json');
function loadBook() {
  try { const f = bookFile(); if (f.exists) book = { entries: {}, ...JSON.parse(f.textSync()) }; } catch { book = { entries: {} }; }
}
let saveTimer = null;
function saveBook() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { const f = bookFile(); if (!f.exists) f.create(); f.write(JSON.stringify(book)); } catch { /* next time */ } }, 300);
}
const key = (inst, id) => `${inst}|${id}`;

const targets = () => (storeRef?.getState().instances?.list || []).filter(x => x.notebookSync);
const remote = (fn) => { applying = true; try { fn(); } finally { applying = false; } };

/** A document still being written waits. */
// A preview of a published app (round 82) is never synced: it went up, came back, and the next
// preview made a "conflict copy" — the screen closed under you. Kept, it syncs like any entry; left,
// its old copy on the host is removed (the delete below).
const skip = (a) => !a || a.writing || a.previewing || privateEntry(a, storeRef?.getState().rooms?.rooms);
/**
 * Round 120 — an entry made in, or received from, an ENCRYPTED room never goes to a host's Library
 * (there it would be readable): it stays on this device. Marked `e2e` once seen, so it stays private
 * after the room is gone. Pure — tested.
 */
export function privateEntry(a, rooms) {
  if (!a) return false;
  if (a.e2e === true) return true;
  return !!a.roomId && (rooms || []).some(r => r.id === a.roomId && r.e2e === true);
}
/** Entries of encrypted rooms still without their mark → marked (after the store settles). */
function markPrivate(arts) {
  const rooms = storeRef?.getState().rooms?.rooms || [];
  const ids = (arts || []).filter(a => a && a.e2e !== true && privateEntry(a, rooms)).map(a => a.id);
  if (ids.length) setTimeout(() => { for (const id of ids) storeRef.dispatch(patchArtifact({ id, e2e: true })); }, 0);
}
const scopeOf = (inst) => (storeRef?.getState().instances?.list || []).find(x => x.id === inst)?.syncScope || null;
const wanted = (inst, a) => !skip(a) && inScope(scopeOf(inst), a);

// ── OUT ─────────────────────────────────────────────────────────────────
export async function bodyOf(inst, a) {
  const b = { type: a.type };
  for (const f of FIELDS) if (a[f] !== undefined && a[f] !== null) b[f] = a[f];
  // An imported document's text is in its own file (round 147 — it reached hosts as "no content").
  const text = await entryText(a);
  if (typeof text === 'string') {
    if (text.length > TEXT_INLINE) b.contentBlob = await uploadText(inst, a.id, text);
    else b.content = text;
  }
  if (a.uri && isLocalFile(a.uri)) b.blob = await uploadFile(inst, a.uri, a.mime || 'application/octet-stream');
  if (a.thumbUri && isLocalFile(a.thumbUri)) b.thumbBlob = await uploadFile(inst, a.thumbUri, 'image/jpeg');
  return b;
}

async function uploadText(inst, id, text) {
  const dir = new Directory(Paths.cache, 'sync-text');
  if (!dir.exists) dir.create();
  const f = new File(dir, `${String(id).replace(/[^\w-]/g, '_')}-${hashOf(text)}.txt`);
  if (!f.exists) { f.create(); f.write(text); }
  return uploadFile(inst, f.uri, 'text/plain');
}

async function put(inst, id, type, body) {
  const c = connectionOf(inst);
  if (!c) return;
  const h = hashOf(canon(body));
  const rec = book.entries[key(inst, id)];
  if (rec && rec.h === h) return;
  try {
    const r = await c.request('entry.put', { id, type, baseVersion: rec?.v || 0, body });
    c.sawEntrySeq(r.entry?.changeSeq);
    book.entries[key(inst, id)] = { v: r.entry.version, h: r.conflict ? hashOf(canon(r.entry.body)) : h };
    saveBook();
    // Stale: ours became a copy next to theirs. Theirs is the entry now; the copy arrives as an event.
    if (r.conflict) applyEntry(inst, r.entry);
    if (r.conflict) applyEntry(inst, r.conflict);
  } catch (e) { if (e?.code !== 'network') console.warn('[library sync] out', e?.message); }
}

/**
 * Put one entry on a host NOW (round 54): sharing a link from a host that doesn't keep your
 * Library — the entry goes up as it is, then the link is made there.
 */
export async function pushEntryNow(inst, a) {
  if (!a?.id || !connectionOf(inst)) return false;
  await put(inst, a.id, a.type, await bodyOf(inst, a));
  return true;
}

async function del(inst, id) {
  const k = key(inst, id);
  const rec = book.entries[k];
  if (!rec) return;
  // Offline, or the host did not answer: remembered and sent when it is back (round 89 — a delete
  // made offline was lost, and the entry came back on the next full read).
  book.del = { ...(book.del || {}), [k]: 1 };
  delete book.entries[k];
  saveBook();
  const c = connectionOf(inst);
  if (!c) return;
  try {
    const r = await c.request('entry.delete', { id });
    c.sawEntrySeq(r.entry?.changeSeq);
    delete book.del[k];
    saveBook();
  } catch (e) {
    if (e?.code === 'not_found') { delete book.del[k]; saveBook(); }
  }
}

/** Deletes still to send to this host. */
const pendingDel = (inst) => Object.keys(book.del || {}).filter(k => k.startsWith(`${inst}|`)).map(k => k.slice(inst.length + 1));
async function sendPendingDeletes(inst) {
  for (const id of pendingDel(inst)) { book.entries[key(inst, id)] = book.entries[key(inst, id)] || { v: 0, h: '' }; await del(inst, id); }
}

function schedule(id, fn) {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => { timers.delete(id); fn(); }, SETTLE_MS));
}

/** Entries the person deleted (deleteArtifacts) — only these are deleted on the host in numbers. */
const meant = new Set();
export function meantToRemove(ids) { for (const id of ids || []) meant.add(id); }
/** Was it deleted on purpose (and so may go from a host)? Taken once. Round 93: the server's Library too. */
export function takeMeant(id) { const was = meant.has(id); if (was) meant.delete(id); return was; }

/**
 * Which removals go to the host (round 89). Deleted on purpose → sent. Gone without anyone deleting
 * them: one or two (a cancelled draft, a preview) → sent; more at once, or the whole Library emptied
 * → HELD (kept on the host and brought back). Pure — tested.
 */
export function removals(gone, meantSet, synced = () => true, beforeCount = 0) {
  const send = [];
  const odd = [];
  for (const id of gone) {
    if (!synced(id)) continue;
    if (meantSet.has(id)) send.push(id); else odd.push(id);
  }
  const emptied = beforeCount >= 3 && gone.length === beforeCount;
  if (odd.length <= 2 && !emptied) return { send: [...send, ...odd], hold: [] };
  return { send, hold: odd };
}

let loaded = false;   // the saved Notebook came back (its arrival is not a change)
function onStoreChange() {
  const st = storeRef.getState();
  const arts = st.notebook?.artifacts;
  const folders = st.notebook?.folders;
  const contacts = st.contacts?.contacts;
  if (arts === last.artifacts && folders === last.folders && contacts === last.contacts) return;
  const prev = last;
  last = { artifacts: arts, folders, contacts };
  if (!loaded) { loaded = !st._persist || !!st._persist.rehydrated; if (loaded) markPrivate(arts); if (!loaded || st._persist) return; }
  if (applying || !prev.artifacts) return;
  if (arts !== prev.artifacts) markPrivate((arts || []).filter(a => !(prev.artifacts || []).includes(a)));
  const insts = targets();
  if (!insts.length) return;
  if (contacts !== prev.contacts && prev.contacts) assistantsChanged(insts, prev.contacts, contacts);
  if (arts === prev.artifacts && folders === prev.folders) return;
  const before = new Map((prev.artifacts || []).map(a => [a.id, a]));
  const now = new Map((arts || []).map(a => [a.id, a]));
  for (const [id, a] of now) {
    if (before.get(id) === a || skip(a)) continue;
    for (const x of insts) {
      if (!inScope(x.syncScope, a)) continue;
      schedule(`${x.id}|${id}`, async () => {
        await put(x.id, id, a.type, await bodyOf(x.id, storeRef.getState().notebook.artifacts.find(z => z.id === id) || a));
        if (a.workspaceId && !before.has(id)) pushWorkspace(x.id, a.workspaceId).catch(() => {});
      });
    }
  }
  const gone = [...before.keys()].filter(id => !now.has(id));
  const { send, hold } = removals(gone, meant, (id) => insts.some(x => book.entries[key(x.id, id)]), before.size);
  for (const id of send) { meant.delete(id); for (const x of insts) del(x.id, id); }
  if (hold.length) {
    // Many entries vanished at once and nobody deleted them (an update, a storage hiccup, a bad
    // sign-in): they stay on the host and come back here (round 89 — entries were disappearing).
    console.warn(`[library sync] ${hold.length} entries left this device without being deleted — kept on the host, bringing them back`);
    for (const x of insts) connectionOf(x.id)?.followEntries(0)?.catch?.(() => {});
  }
  const fb = new Map((prev.folders || []).map(f => [f.id, f]));
  const fn = new Map((folders || []).map(f => [f.id, f]));
  const folderIn = (x, id) => !(fn.get(id) || fb.get(id))?.serverId && (!Array.isArray(x.syncScope?.folders) || x.syncScope.folders.includes(id));
  for (const [id, f] of fn) if (fb.get(id) !== f) for (const x of insts) if (folderIn(x, id)) put(x.id, `folder:${id}`, 'folder', { type: 'folder', name: f.name, access: f.access || null, parentId: f.parentId || null });
  for (const id of fb.keys()) if (!fn.has(id)) for (const x of insts) del(x.id, `folder:${id}`);
}

function assistantsChanged(insts, before, now) {
  const b = new Map((before || []).filter(ownAssistant).map(c => [c.id, c]));
  const n = new Map((now || []).filter(ownAssistant).map(c => [c.id, c]));
  for (const [id, c] of n) {
    if (b.get(id) === c) continue;
    for (const x of insts) if (assistantsIn(x.syncScope)) schedule(`${x.id}|${ASST}${id}`, () => assistantOut(x.id, storeRef.getState().contacts.contacts.find(z => z.id === id) || c));
  }
  for (const id of b.keys()) if (!n.has(id)) for (const x of insts) del(x.id, `${ASST}${id}`);
}

// ── IN ──────────────────────────────────────────────────────────────────
async function applyAssistant(inst, e) {
  const id = e.id.slice(ASST.length);
  const has = (storeRef.getState().contacts?.contacts || []).find(c => c.id === id);
  if (e.deletedAt) {
    delete book.entries[key(inst, e.id)];
    saveBook();
    if (has && ownAssistant(has)) remote(() => storeRef.dispatch(removeContact(id)));
    last.contacts = storeRef.getState().contacts?.contacts;
    return;
  }
  const a = { ...(e.body?.assistant || {}), id, type: 'assistant' };
  if (has && !ownAssistant(has)) return;   // an id taken here by someone else's assistant: never overwritten
  if (e.body?.avatarBlob) {
    try { a.avatarUri = await localFile(inst, e.body.avatarBlob); if (a.blueprint) a.blueprint = { ...a.blueprint, avatarUri: a.avatarUri }; } catch { /* colour and icon */ }
  } else if (has?.avatarUri) a.avatarUri = has.avatarUri;
  book.entries[key(inst, e.id)] = { v: e.version, h: hashOf(canon(e.body || {})) };
  saveBook();
  remote(() => storeRef.dispatch(has ? updateContact(a) : addContact(a)));
  last.contacts = storeRef.getState().contacts?.contacts;   // what we just did is not news
}

async function applyEntry(inst, e) {
  if (e.id.startsWith(ASST)) { await applyAssistant(inst, e); return; }
  const st = storeRef.getState().notebook || {};
  if (e.id.startsWith('ws:')) { if (!e.deletedAt) await pullWorkspace(inst, e); return; }
  if (e.id.startsWith('folder:')) {
    const id = e.id.slice(7);
    const has = (st.folders || []).find(f => f.id === id);
    // A folder deleted elsewhere that still holds entries (or folders) here is
    // KEPT and sent back — a stale tombstone (an old link, another phone) must
    // never empty the Notebook's folders (round 33 B2).
    const inUse = has && ((st.artifacts || []).some(a => a.folderId === id) || (st.folders || []).some(f => f.parentId === id));
    if (e.deletedAt && inUse) {
      put(inst, e.id, 'folder', { type: 'folder', name: has.name, access: has.access || null, parentId: has.parentId || null });
      return;
    }
    remote(() => {
      if (e.deletedAt) { if (has) storeRef.dispatch(removeFolder(id)); return; }
      if (!has) storeRef.dispatch(addFolder({ id, name: e.body.name, access: e.body.access, parentId: e.body.parentId || null }));
      else {
        if (has.name !== e.body.name) storeRef.dispatch(renameFolder({ id, name: e.body.name }));
        if ((has.access || null) !== (e.body.access || null)) storeRef.dispatch(setFolderAccess({ id, access: e.body.access }));
        if ((has.parentId || null) !== (e.body.parentId || null)) storeRef.dispatch(moveFolder({ id, parentId: e.body.parentId || null }));
      }
    });
    book.entries[key(inst, e.id)] = { v: e.version, h: hashOf(canon(e.body || {})) };
    saveBook();
    return;
  }
  const has = (st.artifacts || []).find(a => a.id === e.id);
  if (e.deletedAt) {
    delete book.entries[key(inst, e.id)];
    saveBook();
    if (has) remote(() => storeRef.dispatch(removeArtifacts([e.id])));
    return;
  }
  const b = e.body || {};
  const art = { id: e.id, type: b.type || e.type };
  for (const f of FIELDS) if (b[f] !== undefined) art[f] = b[f];
  if (b.conflictOf) art.title = tx('notebook.sync.conflictCopy', '{{title}} (conflict copy)', { title: b.title || '' });
  // Files first, so the entry opens complete.
  try {
    if (typeof b.content === 'string') art.content = b.content;
    else if (b.contentBlob) art.content = await new File(await localFile(inst, b.contentBlob)).text();
    if (b.blob) art.uri = await localFile(inst, b.blob);
    if (b.thumbBlob) art.thumbUri = await localFile(inst, b.thumbBlob);
  } catch (err) { console.warn('[library sync] file', err?.message); }
  // Which file it is on the host (round 83): a picture, video or recording whose local copy is gone
  // (signed out, the app's storage moved, a cleaner) is downloaded again — it could not be opened.
  if (b.blob) art.syncBlob = b.blob;
  if (b.thumbBlob) art.syncThumb = b.thumbBlob;
  book.entries[key(inst, e.id)] = { v: e.version, h: hashOf(canon(b)) };
  saveBook();
  remote(() => {
    const cur = (storeRef.getState().notebook?.artifacts || []).find(a => a.id === e.id);
    if (cur) storeRef.dispatch(patchArtifact(art));
    else storeRef.dispatch(addArtifact({ createdAt: e.createdAt, ...art, syncedFrom: inst }));
  });
  last.artifacts = storeRef.getState().notebook?.artifacts;   // what we just did is not news
  last.folders = storeRef.getState().notebook?.folders;
  // The same game or project imported here before signing in and on another device (round 91: "I
  // added the bevy game before I logged in … now I have two"): the Library's copy stays, the one
  // made here goes — and, as an ordinary removal, from the host too if it was sent meanwhile.
  if (!has) {
    const twins = twinsOf(storeRef.getState().notebook?.artifacts || [], art);
    if (twins.length) storeRef.dispatch(removeArtifacts(twins.map(x => x.id)));
  }
}

/** Entries here that are the same import as `a` (same kind, same archive) but another entry. Pure — tested. */
export function twinsOf(artifacts, a) {
  // A generic name ("project.zip") says nothing: the title must match too.
  if (!a?.archiveName || !['app', 'workspace'].includes(a.type)) return [];
  return artifacts.filter(x => x.id !== a.id && !x.serverId && !x.previewing && x.type === a.type && x.archiveName === a.archiveName
    && (x.title || '') === (a.title || '') && (x.folderId || null) === (a.folderId || null) && !x.publishedFrom && !x.sharedFrom);
}

function onRemote(inst, e) {
  if (e.t === 'hello' && targets().some(x => x.id === inst)) { sendPendingDeletes(inst).catch(() => {}).then(() => repairFiles(inst)).catch(() => {}); return; }
  if (e.t !== 'entry.changed' || !targets().some(x => x.id === inst)) return;
  if (book.del?.[key(inst, e.d.entry.id)] && !e.d.entry.deletedAt) return;   // deleted here; the host hears it when back
  const rec = book.entries[key(inst, e.d.entry.id)];
  // Ours, already known — unless it is not here any more (signed out and in again: round 83, the
  // entries never came back) or its file is gone.
  if (rec && rec.v >= e.d.entry.version && !e.d.entry.deletedAt && presentHere(e.d.entry)) return;
  applyEntry(inst, e.d.entry).catch(err => console.warn('[library sync] in', err?.message));
}

/** Is a known entry complete on this device (it is here, and so is its file)? */
function presentHere(entry) {
  const id = String(entry?.id || '');
  if (id.startsWith('folder:')) return (storeRef.getState().notebook?.folders || []).some(f => f.id === id.slice(7));
  if (id.startsWith('ws:')) return true;
  if (id.startsWith(ASST)) return (storeRef.getState().contacts?.contacts || []).some(c => c.id === id.slice(ASST.length));
  const a = (storeRef.getState().notebook?.artifacts || []).find(x => x.id === id);
  return !!a && !missingFile(a);
}

/** Entries synced with this host (still alive there) that are not in this device's Library. */
export function absentHere(inst, entries = book.entries, artifacts = storeRef?.getState().notebook?.artifacts || []) {
  const here = new Set(artifacts.map(a => a.id));
  const pre = `${inst}|`;
  return Object.keys(entries || {}).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length))
    .filter(id => !id.startsWith('folder:') && !id.startsWith('ws:') && !id.startsWith(ASST) && !here.has(id));
}

/** A synced entry whose picture / video / recording is not on this device. Pure apart from the file check — tested. */
export const missingFile = (a, there = fileThere) => !!a && ((!!a.uri && !there(a.uri)) || (!!a.thumbUri && !there(a.thumbUri)));

/**
 * Entries of a host whose files are gone here → downloaded again (round 83: synced videos and
 * pictures could not be opened). With the file's hash: straight away; an older entry without it: the
 * host's Library is read again from its start (once per run).
 */
const replayed = new Set();
export async function repairFiles(inst) {
  const arts = (storeRef?.getState().notebook?.artifacts || []).filter(a => a.syncedFrom === inst && missingFile(a));
  let replay = false;
  for (const a of arts) {
    if (!a.syncBlob && !a.syncThumb) { replay = true; continue; }
    const patch = { id: a.id };
    try {
      if (a.syncBlob && a.uri && !fileThere(a.uri)) patch.uri = await localFile(inst, a.syncBlob);
      if (a.syncThumb && a.thumbUri && !fileThere(a.thumbUri)) patch.thumbUri = await localFile(inst, a.syncThumb);
    } catch (err) { console.warn('[library sync] repair', err?.message); continue; }
    remote(() => storeRef.dispatch(patchArtifact(patch)));
  }
  // Entries this host has that are not here any more, though nobody deleted them (round 89: another
  // tab or an older copy of the app saved over the newer Library) → read again from the start.
  if (!replay && absentHere(inst).length) replay = true;
  if (replay && !replayed.has(inst)) { replayed.add(inst); await connectionOf(inst)?.followEntries(0); }
  // New fields (round 91): entries that have them go up again, once.
  if ((book.fv?.[inst] || 0) < FIELDS_V) {
    for (const a of (storeRef.getState().notebook?.artifacts || []).filter(x => (x.engine || x.archiveName || x.online) && wanted(inst, x))) {
      try { await put(inst, a.id, a.type, await bodyOf(inst, a)); if (a.workspaceId) await pushWorkspace(inst, a.workspaceId); } catch { /* next time */ }
    }
    book.fv = { ...(book.fv || {}), [inst]: FIELDS_V };
    saveBook();
  }
  last.artifacts = storeRef.getState().notebook?.artifacts;
  return arts.length;
}

// ── on / off ────────────────────────────────────────────────────────────
/**
 * On (with what to sync) / off. Turning on (or widening the scope) sends
 * what is in scope — as a JOB, with progress, in Jobs.
 */
export async function setNotebookSync(inst, on, { scope } = {}) {
  const entry = (storeRef.getState().instances?.list || []).find(x => x.id === inst);
  if (!entry) return { sent: 0 };
  storeRef.dispatch(upsertInstance({ ...entry, notebookSync: !!on, ...(scope !== undefined ? { syncScope: scope } : {}) }));
  const c = connectionOf(inst);
  if (!on) { c?.unfollowEntries(); return { sent: 0 }; }
  if (!c) return { sent: 0 };
  await c.followEntries();
  const nb = storeRef.getState().notebook || {};
  const sc = scope !== undefined ? scope : entry.syncScope || null;
  const folders = (nb.folders || []).filter(f => !f.serverId && (!Array.isArray(sc?.folders) || sc.folders.includes(f.id)));
  const arts = (nb.artifacts || []).filter(a => !skip(a) && inScope(sc, a));
  // Your assistants go up too (round 96) — quietly, they are small.
  if (assistantsIn(sc)) for (const c of (storeRef.getState().contacts?.contacts || []).filter(ownAssistant)) assistantOut(inst, c).catch(() => {});
  // Nothing here to send (a new device, round 92): no job with a progress bar — the host's entries
  // simply come in.
  if (!folders.length && !arts.length) return { sent: 0 };
  // Round 99 ("after I signed in again it said Syncing library for a long time, then failed to
  // fetch"): what the host ALREADY has is read first (entry.since — ids, versions, bodies), and an
  // entry that is the same there is not uploaded again; a file upload cut by the app going to the
  // background (mobile web: "Failed to fetch") waits and goes on instead of failing the whole job.
  const there = await hostIndex(inst).catch(() => null);
  const job = startJob({ kind: 'sync', title: tx('notebook.sync.jobTitle', 'Syncing with {{name}}', { name: entry.name }) });
  let sent = 0;
  let same = 0;
  const total = folders.length + arts.length;
  const tick = () => job.progress((sent + same) / Math.max(1, total));
  try {
    for (const f of folders) {
      const id = `folder:${f.id}`;
      const body = { type: 'folder', name: f.name, access: f.access || null, parentId: f.parentId || null };
      const h = there?.get(id);
      if (h && !h.deletedAt) book.entries[key(inst, id)] = { v: h.version, h: hashOf(canon(h.body || {})) };
      await put(inst, id, 'folder', body);
      sent += 1; tick();
    }
    for (const a of arts) {
      const h = there?.get(a.id);
      if (h && !h.deletedAt) {
        // The host's version is the base (no conflict copy); the same entry there: nothing to send.
        book.entries[key(inst, a.id)] = { v: h.version, h: hashOf(canon(h.body || {})) };
        if (sameAsHost(a, h.body)) { same += 1; tick(); continue; }
      }
      const body = await retrying(() => bodyOf(inst, a));
      await put(inst, a.id, a.type, body);
      if (a.workspaceId) await pushWorkspace(inst, a.workspaceId);
      sent += 1; tick();
    }
    saveBook();
    job.done({ result: { sent, same } });
  } catch (e) { saveBook(); job.fail(e); throw e; }
  return { sent, same };
}

/** Every entry the host has for this account (paged): id → { version, body, deletedAt }. */
async function hostIndex(inst) {
  const c = connectionOf(inst);
  if (!c) return null;
  const out = new Map();
  let after = 0;
  for (let page = 0; page < 200; page++) {
    const r = await c.request('entry.since', { after, limit: 500 });
    for (const e of r.entries || []) out.set(e.id, { version: e.version, body: e.body || {}, deletedAt: e.deletedAt || null });
    if (!r.more || !(r.entries || []).length) break;
    after = r.entries[r.entries.length - 1].changeSeq || r.last;
  }
  return out;
}

/**
 * Is this local entry the same as the host's body — without uploading anything? Its fields, its
 * text (inline: equal; long: the host has it as a file), its file and preview (the host has one).
 * Pure — tested.
 */
export function sameAsHost(a, body) {
  if (!body) return false;
  const norm = (v) => (v === undefined || v === null ? null : JSON.stringify(v));
  for (const f of FIELDS) if (norm(a[f]) !== norm(body[f])) return false;
  if (typeof a.content === 'string') {
    if (a.content.length > TEXT_INLINE) { if (!body.contentBlob) return false; }
    else if (body.content !== a.content) return false;
  }
  if (textInFile(a) && typeof body.content !== 'string' && !body.contentBlob) return false;
  if (a.uri && isLocalFile(a.uri) && !body.blob) return false;
  if (a.thumbUri && isLocalFile(a.thumbUri) && !body.thumbBlob) return false;
  return true;
}

/** A network failure (the page went to the background, the signal dropped): wait and try again. */
export async function retrying(fn, waits = [2000, 4000, 8000, 15000, 30000, 30000, 60000]) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const net = e?.code === 'network' || /failed to fetch|network|load failed|timeout/i.test(String(e?.message || e));
      if (!net || i >= waits.length) throw e;
      await new Promise(r => setTimeout(r, waits[i]));
    }
  }
}

// ── PROJECTS (workspaces) ───────────────────────────────────────────────
const wsTimers = new Map();
const pushing = new Map();   // `${inst}|${ws}` → Promise (one at a time)

/** The files of a workspace that travel: its files and its context cards. */
function workspaceFiles(ws, inst = null) {
  const max = inst ? wsFileMax(inst) : WS_FILE_MAX;
  const files = listWsFiles(ws).filter(f => (f.size || 0) <= max);
  try { for (const f of listDir(ws, '.vexyline/cards').files) files.push({ path: f.path, size: f.size || 0, mtime: 0 }); } catch { /* none */ }
  return files.slice(0, WS_MAX_FILES);
}
// The largest project file that syncs: the host's plan says (round 38 W4; 25 MB before it is known).
const WS_FILE_MAX = 25 * 1024 * 1024;
const wsFileMax = (inst) => maxSyncBytes(inst) || WS_FILE_MAX;
const WS_MAX_FILES = 2000;

/** Upload a workspace's changed files and put its file list (`ws:<id>`). */
export function pushWorkspace(inst, ws) {
  const k = `${inst}|${ws}`;
  const run = (pushing.get(k) || Promise.resolve()).then(async () => {
    const files = [];
    for (const f of workspaceFiles(ws, inst)) {
      const file = new File(workspaceDir(ws), f.path);
      if (!file.exists) continue;
      const blob = await uploadFile(inst, file.uri, mimeOfPath(f.path), { stamp: `${f.size}:${file.modificationTime || f.mtime || 0}` });
      files.push({ path: f.path, blob });
    }
    files.sort((a, b) => cmp(a.path, b.path));
    const art = (storeRef.getState().notebook?.artifacts || []).find(a => a.workspaceId === ws);
    await put(inst, `ws:${ws}`, 'workspace-files', { type: 'workspace-files', workspaceId: ws, name: art?.title || ws, files });
  });
  pushing.set(k, run.catch(() => {}));
  return run;
}

/** Another device's project files → this workspace (only files that differ). */
async function pullWorkspace(inst, e) {
  const b = e.body || {};
  const ws = b.workspaceId || e.id.slice(3);
  const prev = book.entries[key(inst, e.id)]?.files || {};
  const seen = {};
  for (const f of b.files || []) {
    seen[f.path] = f.blob?.hash;
    if (prev[f.path] === f.blob?.hash) continue;
    try {
      const uri = await localFile(inst, f.blob);
      writeBase64(ws, f.path, await new File(uri).base64());
    } catch (err) { console.warn('[sync] project file', f.path, err?.message); }
  }
  // Removed there → removed here (only files this sync brought).
  for (const p of Object.keys(prev)) if (!(p in seen)) { try { deleteWsFile(ws, p); } catch { /* gone */ } }
  book.entries[key(inst, e.id)] = { v: e.version, h: hashOf(canon(b)), files: seen };
  saveBook();
}

const MIME_EXT = { js: 'text/javascript', jsx: 'text/javascript', ts: 'text/plain', json: 'application/json', md: 'text/markdown', html: 'text/html', css: 'text/css', py: 'text/x-python', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', wasm: 'application/wasm' };   // a game's wasm may be as large as the plan's app limit
const mimeOfPath = (p) => MIME_EXT[(String(p).split('.').pop() || '').toLowerCase()] || 'application/octet-stream';

function onWorkspaceWrite(ws) {
  const st = storeRef?.getState();
  const art = (st?.notebook?.artifacts || []).find(a => a.workspaceId === ws);
  if (!art || skip(art)) return;
  for (const x of targets()) {
    if (!inScope(x.syncScope, art)) continue;
    const k = `${x.id}|${ws}`;
    clearTimeout(wsTimers.get(k));
    wsTimers.set(k, setTimeout(() => { wsTimers.delete(k); pushWorkspace(x.id, ws).catch(e => console.warn('[sync] project', e?.message)); }, 2500));
  }
}

export function configureNotebookSync(store) {
  storeRef = store;
  loadBook();
  last = { artifacts: store.getState().notebook?.artifacts || null, folders: store.getState().notebook?.folders || null, contacts: store.getState().contacts?.contacts || null };
  store.subscribe?.(onStoreChange);
  onServerEvent(onRemote);
  onWorkspaceChange((ws) => onWorkspaceWrite(ws));
}

/** Tests. */
export const _book = () => book;
