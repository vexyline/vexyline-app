/**
 * A SERVER'S NOTEBOOK (round 35 S1/S2) — entries and folders that belong to
 * a server, kept on its host.
 *
 * NOT the same as syncing your own Notebook with a host (notebookSync.js):
 * a synced entry stays YOURS (only your devices see it); a server entry
 * belongs to the server — members with VIEW_NOTEBOOK read it, EDIT_NOTEBOOK
 * add and change it, and each shows who added it (`addedBy`).
 *
 * Here, server entries live in the same Notebook slice as your own, marked
 * `serverId` (folders too) — the Notebook in server mode shows exactly
 * those, your own Notebook never does, and your own sync skips them.
 *
 *   pullServerNotebook(server)         snb.since from the last seq (on hello and when opened)
 *   sendToServer(server, ids, folder)  copies of your entries into the server's Notebook
 *   tagForServer(serverId)             a dispatch wrapper: what it adds is the server's
 *   configureServerNotebook(store)     at start: both directions
 *
 * OUT: a server entry or folder changed here (not by a pull) → snb.put 1 s
 * after it settles, naming its version; removed → snb.delete. Refused (no
 * EDIT_NOTEBOOK) → the host's copy is pulled back.
 * IN: snb.changed → applied (files downloaded first, like your own sync).
 *
 * An app or project travels WITH ITS FILES (round 41 S2, services/server/
 * projectFiles): the entry's body has `files` (a manifest of blobs); a change
 * to a file of its project sends the entry again; another phone makes the
 * project match before the entry shows.
 */
import { File, Paths } from 'expo-file-system';
import { addArtifact, patchArtifact, removeArtifacts, addFolder, renameFolder, removeFolder, moveFolder } from '../../store/slices/notebookSlice';
import { connectionOf, onServerEvent } from './instances';
import { localFile } from './blobs';
import { bodyOf, FIELDS, takeMeant } from './notebookSync';
import { canon, hashOf } from './roomSync';
import { can } from './serverSync';
import { generateLocalId } from '../../utils/guestId';
import { manifestOf, materialize, markSent, isBusy, isPartial, lastManifest, droppedSince } from './projectFiles';
import { onWorkspaceChange } from '../workspace/journal';
import { workspaceDir, copyWorkspace } from '../workspace/storage';
import { t as tx } from '../../i18n';

const SETTLE_MS = 1000;
let storeRef = null;
let book = { entries: {}, seq: {} };   // entries[`${server}|${id}`] = { v, h }; seq[server] = last seen
let applying = false;
let last = { artifacts: null, folders: null };
const timers = new Map();

const bookFile = () => new File(Paths.document, 'server-notebook.json');
function loadBook() {
  try { const f = bookFile(); if (f.exists) book = { entries: {}, seq: {}, ...JSON.parse(f.textSync()) }; } catch { book = { entries: {}, seq: {} }; }
}
let saveTimer = null;
function saveBook() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { const f = bookFile(); if (!f.exists) f.create(); f.write(JSON.stringify(book)); } catch { /* next time */ } }, 300);
}
const key = (sid, id) => `${sid}|${id}`;
const serverOf = (sid) => (storeRef?.getState().contacts?.servers || []).find(s => s.id === sid) || null;
const remote = (fn) => { applying = true; try { fn(); } finally { applying = false; } };
const snap = () => { last = { artifacts: storeRef.getState().notebook?.artifacts, folders: storeRef.getState().notebook?.folders }; };

/** A dispatch that makes what it adds (entries, folders) the server's. */
export function tagForServer(dispatch, serverId) {
  if (!serverId) return dispatch;
  return (action) => {
    if ((action?.type === addArtifact.type || action?.type === addFolder.type) && action.payload && !action.payload.serverId) {
      return dispatch({ ...action, payload: { ...action.payload, serverId } });
    }
    return dispatch(action);
  };
}

// ── OUT ─────────────────────────────────────────────────────────────────
/** The entry as it is now, with its project's files when it has a project. */
async function sendEntry(server, id) {
  const cur = (storeRef.getState().notebook?.artifacts || []).find(z => z.id === id);
  if (!cur) return;
  const body = await bodyOf(server.instanceId, cur);
  if (cur.workspaceId) {
    // Round 155: never what this device only partly has — downloading now, or a download that stopped.
    if (isBusy(cur.workspaceId) || isPartial(cur.workspaceId)) return;
    try {
      const had = await lastManifest(cur.workspaceId);
      body.files = await manifestOf(server.instanceId, cur.workspaceId);
      // Files gone since the last manifest were deleted here, by the person: said, so the host lets them go.
      if (droppedSince(had, body.files).length) body.filesDropped = true;
      markSent(cur.workspaceId, body.files);
    } catch (e) { console.warn('[server library] files', e?.message); return; }   // next change tries again
  }
  await put(server, cur.id, cur.type, body);
}

/** A file of a project changed: the server entries on that project go again. */
function onProjectChange(ws) {
  if (!storeRef || applying || isBusy(ws)) return;   // its own download writing files is not a change
  for (const a of storeRef.getState().notebook?.artifacts || []) {
    if (!a.serverId || a.workspaceId !== ws || a.writing) continue;
    const server = serverOf(a.serverId);
    if (server && can(server, 'EDIT_NOTEBOOK')) schedule(key(server.id, a.id), () => sendEntry(server, a.id));
  }
}

async function put(server, id, type, body) {
  const c = connectionOf(server.instanceId);
  if (!c) return;
  const h = hashOf(canon(body));
  const rec = book.entries[key(server.id, id)];
  if (rec && rec.h === h) return;
  try {
    const r = await c.request('snb.put', { server: server.id, id, type, baseVersion: rec?.v || 0, body });
    book.entries[key(server.id, id)] = { v: r.entry.version, h: r.conflict ? hashOf(canon(r.entry.body)) : h };
    saveBook();
    if (r.conflict) { await applyEntry(server, r.entry); await applyEntry(server, r.conflict); }
  } catch (e) {
    if (e?.code === 'forbidden') pullServerNotebook(server, { from: 0 }).catch(() => {});   // put back what the host has
    else if (e?.code !== 'network') console.warn('[server library] out', e?.message);
  }
}
async function del(server, id) {
  const c = connectionOf(server.instanceId);
  if (!c || !book.entries[key(server.id, id)]) return;
  delete book.entries[key(server.id, id)];
  saveBook();
  c.request('snb.delete', { server: server.id, id }).catch((e) => { if (e?.code === 'forbidden') pullServerNotebook(server, { from: 0 }).catch(() => {}); });
}
function schedule(k, fn) {
  clearTimeout(timers.get(k));
  timers.set(k, setTimeout(() => { timers.delete(k); fn(); }, SETTLE_MS));
}
const folderBody = (f) => ({ type: 'folder', name: f.name, access: f.access || null, parentId: f.parentId || null });

let lastServers = null;
/** Left or removed from a server: its Notebook leaves this phone too. */
function dropGoneServers(st) {
  const list = st.contacts?.servers;
  if (list === lastServers) return;
  const before = lastServers;
  lastServers = list;
  if (!before) return;
  const now = new Set((list || []).map(x => x.id));
  const gone = before.filter(x => !now.has(x.id)).map(x => x.id);
  if (!gone.length) return;
  const g = new Set(gone);
  const ids = (st.notebook?.artifacts || []).filter(a => g.has(a.serverId)).map(a => a.id);
  const fids = (st.notebook?.folders || []).filter(f => g.has(f.serverId)).map(f => f.id);
  remote(() => {
    if (ids.length) storeRef.dispatch(removeArtifacts(ids));
    for (const id of fids) storeRef.dispatch(removeFolder(id));
  });
  for (const sid of gone) {
    delete book.seq[sid];
    for (const k of Object.keys(book.entries)) if (k.startsWith(`${sid}|`)) delete book.entries[k];
  }
  saveBook();
  snap();
}

function onStoreChange() {
  const st = storeRef.getState();
  dropGoneServers(st);
  const arts = st.notebook?.artifacts;
  const folders = st.notebook?.folders;
  if (arts === last.artifacts && folders === last.folders) return;
  const prev = last;
  last = { artifacts: arts, folders };
  if (applying || !prev.artifacts) return;
  const before = new Map((prev.artifacts || []).filter(a => a.serverId).map(a => [a.id, a]));
  for (const a of arts || []) {
    if (!a.serverId || a.writing || before.get(a.id) === a) continue;
    const server = serverOf(a.serverId);
    if (!server || !can(server, 'EDIT_NOTEBOOK')) continue;
    schedule(key(server.id, a.id), () => sendEntry(server, a.id));
  }
  // A server's Library is EVERYONE's (round 93: "opening the server Library still didn't display any
  // artifacts … the workspace is not there"): an entry leaves the host only when someone deleted it
  // on purpose here. Anything else that left this device (signing out, a cleared or reloaded state)
  // stays on the host and comes back.
  const now = new Set((arts || []).map(a => a.id));
  const held = new Set();
  for (const [id, a] of before) {
    if (now.has(id)) continue;
    const sv = serverOf(a.serverId);
    if (!sv) continue;
    if (takeMeant(id)) del(sv, id); else held.add(sv);
  }
  const fb = new Map((prev.folders || []).filter(f => f.serverId).map(f => [f.id, f]));
  const fn = new Map((folders || []).filter(f => f.serverId).map(f => [f.id, f]));
  for (const [id, f] of fn) if (fb.get(id) !== f) { const sv = serverOf(f.serverId); if (sv && can(sv, 'EDIT_NOTEBOOK')) put(sv, `folder:${id}`, 'folder', folderBody(f)); }
  const goneFolders = [...fb.keys()].filter(id => !fn.has(id));
  for (const id of goneFolders) {
    const sv = serverOf(fb.get(id).serverId);
    if (!sv) continue;
    // A folder deleted with the Library's own action (one or two at a time); many at once: held.
    if (takeMeant(`folder:${id}`) || goneFolders.length <= 2) del(sv, `folder:${id}`); else held.add(sv);
  }
  for (const sv of held) {
    console.warn('[server library] entries left this device without being deleted — kept on the host, bringing them back');
    setTimeout(() => pullServerNotebook(sv, { from: 0 }).catch(() => {}), 1500);
  }
}

// ── IN ──────────────────────────────────────────────────────────────────
async function applyEntry(server, e) {
  const st = storeRef.getState().notebook || {};
  const sid = server.id;
  if (e.id.startsWith('folder:')) {
    const id = e.id.slice(7);
    const has = (st.folders || []).find(f => f.id === id);
    remote(() => {
      if (e.deletedAt) { if (has) storeRef.dispatch(removeFolder(id)); return; }
      if (!has) storeRef.dispatch(addFolder({ id, name: e.body.name, access: e.body.access, parentId: e.body.parentId || null, serverId: sid }));
      else {
        if (has.name !== e.body.name) storeRef.dispatch(renameFolder({ id, name: e.body.name }));
        if ((has.parentId || null) !== (e.body.parentId || null)) storeRef.dispatch(moveFolder({ id, parentId: e.body.parentId || null }));
      }
    });
    if (e.deletedAt) delete book.entries[key(sid, e.id)];
    else book.entries[key(sid, e.id)] = { v: e.version, h: hashOf(canon(e.body || {})) };
    saveBook();
    snap();
    return;
  }
  const has = (st.artifacts || []).find(a => a.id === e.id);
  if (e.deletedAt) {
    delete book.entries[key(sid, e.id)];
    saveBook();
    if (has) remote(() => storeRef.dispatch(removeArtifacts([e.id])));
    snap();
    return;
  }
  const b = e.body || {};
  const art = { id: e.id, type: b.type || e.type, serverId: sid, addedBy: e.addedBy || null, updatedBy: e.updatedBy || null };
  for (const f of FIELDS) if (b[f] !== undefined) art[f] = b[f];
  // Its project's files (round 41 S2), so the app opens complete. Round 92 ("a server's Library is
  // empty on first open, then the project appears after re-entering"): a NEW entry shows at once —
  // without its project until the files are here — instead of after every file came down.
  if (Array.isArray(b.files) && b.workspaceId) {
    let here = false;
    try { here = workspaceDir(b.workspaceId).exists; } catch { here = false; }
    if (!here && !has) {
      const early = { ...art, ...(typeof b.content === 'string' ? { content: b.content } : {}) };
      delete early.workspaceId;
      remote(() => storeRef.dispatch(addArtifact({ createdAt: e.createdAt, ...early })));
      snap();
    }
    try { await materialize(server.instanceId, b.workspaceId, b.files); }
    catch (err) { console.warn('[server library] project', err?.message); }
  } else if (b.workspaceId) {
    let here = false;
    try { here = workspaceDir(b.workspaceId).exists; } catch { here = false; }
    if (!here) delete art.workspaceId;
  }
  if (b.conflictOf) art.title = tx('notebook.sync.conflictCopy', '{{title}} (conflict copy)', { title: b.title || '' });
  try {
    if (typeof b.content === 'string') art.content = b.content;
    else if (b.contentBlob) art.content = await new File(await localFile(server.instanceId, b.contentBlob)).text();
    if (b.blob) art.uri = await localFile(server.instanceId, b.blob);
    if (b.thumbBlob) art.thumbUri = await localFile(server.instanceId, b.thumbBlob);
  } catch (err) { console.warn('[server library] file', err?.message); }
  book.entries[key(sid, e.id)] = { v: e.version, h: hashOf(canon(b)) };
  saveBook();
  remote(() => {
    const cur = (storeRef.getState().notebook?.artifacts || []).find(a => a.id === e.id);
    if (cur) storeRef.dispatch(patchArtifact(art));
    else storeRef.dispatch(addArtifact({ createdAt: e.createdAt, ...art }));
  });
  snap();
}

const pulling = new Map();
/** Everything after the last seen change (from: 0 → all again). */
export function pullServerNotebook(server, { from = null } = {}) {
  if (!server?.instanceId || !can(server, 'VIEW_NOTEBOOK')) return Promise.resolve(0);
  if (pulling.has(server.id)) return pulling.get(server.id);
  const run = (async () => {
    const c = connectionOf(server.instanceId);
    if (!c) return 0;
    // Nothing of this server here (signed out and in, a cleared Library) while the book says "seen":
    // all of it again (round 92: the server's Library stayed empty).
    const st = storeRef.getState().notebook || {};
    const any = (st.artifacts || []).some(a => a.serverId === server.id) || (st.folders || []).some(f => f.serverId === server.id);
    let after = from ?? (any ? (book.seq[server.id] || 0) : 0);
    let n = 0;
    for (let i = 0; i < 50; i += 1) {
      const r = await c.request('snb.since', { server: server.id, after });
      for (const e of r.entries || []) { await applyEntry(server, e); n += 1; }
      after = r.last || after;
      book.seq[server.id] = after;
      saveBook();
      if (!r.more) break;
    }
    return n;
  })().finally(() => pulling.delete(server.id));
  pulling.set(server.id, run);
  return run;
}

/**
 * Copies of your own entries (and nothing of a project's files) into the
 * server's Notebook, in `folderId` (a server folder) or at its top.
 * → { sent, skipped }
 */
export function sendToServer(server, ids, folderId = null) {
  if (!can(server, 'EDIT_NOTEBOOK')) return { sent: 0, skipped: ids.length, refused: true };
  const all = storeRef.getState().notebook?.artifacts || [];
  let sent = 0;
  let skipped = 0;
  const copies = {};   // personal id → the server's copy (round 38 M2: a message can point at it)
  for (const id of ids) {
    const a = all.find(x => x.id === id);
    if (!a || a.serverId) { skipped += 1; continue; }
    const copy = { ...a, id: generateLocalId(), serverId: server.id, folderId: folderId || null, copiedFrom: a.id, createdAt: new Date().toISOString() };
    // An app / project: its OWN copy of the files (round 41 S2) — the server's
    // and yours change separately; the copy's files go up with it.
    if (a.workspaceId) {
      const ws = `ws_${generateLocalId()}`;
      try { copyWorkspace(a.workspaceId, ws); copy.workspaceId = ws; }
      catch { skipped += 1; continue; }
    }
    delete copy.access;
    storeRef.dispatch(addArtifact(copy));
    copies[id] = copy.id;
    sent += 1;
  }
  return { sent, skipped, copies };
}

/**
 * The other way (round 43 L1): a copy of a server's entry in YOUR Library, in
 * `folderId` (one of your folders) or at its top. A project gets its own copy
 * of the files. Needs SAVE_TO_LIBRARY. → the copy's id, or null.
 */
export function saveToMyLibrary(server, id, folderId = null) {
  if (!server || !can(server, 'SAVE_TO_LIBRARY')) return null;
  const a = (storeRef.getState().notebook?.artifacts || []).find(x => x.id === id);
  if (!a || a.serverId !== server.id) return null;
  const copy = { ...a, id: generateLocalId(), folderId: folderId || null, copiedFrom: a.id, createdAt: new Date().toISOString() };
  delete copy.serverId; delete copy.access; delete copy.addedBy; delete copy.changedBy; delete copy.sync;
  if (a.workspaceId) {
    const ws = `ws_${generateLocalId()}`;
    try { copyWorkspace(a.workspaceId, ws); copy.workspaceId = ws; } catch { return null; }
  }
  storeRef.dispatch(addArtifact(copy));
  return copy.id;
}

function onRemote(inst, e) {
  if (e.t === 'hello') {
    for (const sv of storeRef.getState().contacts?.servers || []) if (sv.instanceId === inst) setTimeout(() => pullServerNotebook(sv).catch(() => {}), 400);
    return;
  }
  if (e.t !== 'snb.changed') return;
  const server = serverOf(e.d?.server);
  const entry = e.d?.entry;
  if (!server || !entry) return;
  const rec = book.entries[key(server.id, entry.id)];
  if (rec && rec.v >= entry.version && !entry.deletedAt) return;
  applyEntry(server, entry).then(() => {
    if ((e.seq || 0) > (book.seq[server.id] || 0)) { book.seq[server.id] = e.seq; saveBook(); }
  }).catch(err => console.warn('[server library] in', err?.message));
}

export function configureServerNotebook(store) {
  onWorkspaceChange(onProjectChange);
  storeRef = store;
  loadBook();
  last = { artifacts: store.getState().notebook?.artifacts || null, folders: store.getState().notebook?.folders || null };
  lastServers = store.getState().contacts?.servers || null;
  store.subscribe?.(onStoreChange);
  onServerEvent(onRemote);
}

export const _book = () => book;

