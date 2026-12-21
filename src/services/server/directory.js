/**
 * FINDING THINGS ON YOUR HOSTS (round 43 U5/P2/P3) — the open servers, the
 * published apps, and a link to read an entry on the web. Every search says
 * the highest maturity you allow (Settings → Security → Show mature content).
 *
 *   findServers(instanceId, q, maxMaturity)   open servers (#handle, name, what for)
 *   findApps(instanceId, q, maxMaturity)      published apps
 *   addPublishedApp(instanceId, id, folderId) a copy in your Library (its files too)
 *   publishApp / unpublishApp / publishedState  from an app's settings
 *   shareLink / revokeLink / linksOf          "Share a link" (any entry — round 87)
 */
import { connectionOf, statusOf } from './instances';
import { store } from '../../store';
import { addArtifact, patchArtifact, removeArtifacts } from '../../store/slices/notebookSlice';
import { materialize } from './projectFiles';
import { generateLocalId } from '../../utils/guestId';
import { CLOUD_URL } from './cloud';
import { t as tx } from '../../i18n';

/**
 * Round 115 — "Publicly published apps should be possible to see them in search even without
 * account": without a host of your own, Vexyline Cloud's directory over plain HTTP (nothing for adults
 * only). Its apps carry `instanceId: PUBLIC`; their files come from the same public address.
 */
export const PUBLIC = 'public';
export const isPublic = (instanceId) => instanceId === PUBLIC || String(instanceId || '').startsWith(`${PUBLIC}:`);
export async function findPublicApps(q, { fetchImpl = globalThis.fetch, url = CLOUD_URL } = {}) {
  const r = await fetchImpl(`${url}/v1/public/apps?q=${encodeURIComponent(q || '')}`);
  if (!r.ok) return [];
  const j = await r.json().catch(() => null);
  return (j?.apps || []).map(a => ({ ...a, instanceId: PUBLIC, hostName: 'Vexyline Cloud' }));
}
async function publicApp(id, { fetchImpl = globalThis.fetch, url = CLOUD_URL } = {}) {
  const r = await fetchImpl(`${url}/v1/public/apps/${encodeURIComponent(id)}`);
  if (!r.ok) return null;
  return (await r.json().catch(() => null))?.app || null;
}
/** A public app's file address (no account). Pure — tested. */
export const publicBlobUrl = (appId, hash, url = CLOUD_URL) => `${url}/v1/public/apps/${encodeURIComponent(appId)}/blob/${hash}`;

const conn = (id) => {
  const c = connectionOf(id);
  if (!c) throw new Error(tx('errors.hostOffline', 'This host is not connected right now.'));
  return c;
};

export const findServers = async (instanceId, q, maxMaturity = 0) => (await conn(instanceId).request('servers.directory', { q, maxMaturity, limit: 20 }))?.servers || [];
export const findApps = async (instanceId, q, maxMaturity = 0) => (await conn(instanceId).request('app.directory', { q, maxMaturity, limit: 20 }))?.apps || [];

/**
 * A published app OPENED from search (round 44 R7): it is put here as a
 * PREVIEW (`previewing: true` — not in your Library, not seen by assistants) so
 * its own app screen shows it; "Add to my Library" keeps it, leaving drops it.
 * → the preview entry's id.
 */
export async function previewPublishedApp(instanceId, id, entryId = null) {
  const pid = `pub_${String(id).replace(/[^\w-]/g, '_')}`;
  const all = store.getState().notebook?.artifacts || [];
  // Round 90: never a copy — your own app opens itself; one you added already opens that one.
  const own = appHere(all, { instanceId, id, entryId });
  if (own) return own;
  const have = all.find(a => a.id === pid);
  if (have) return pid;
  await addPublishedApp(instanceId, id, null, { preview: true, entryId: pid });
  return pid;
}
/** Keep a preview: it becomes yours, in `folderId`. */
export function keepPreview(entryId, folderId = null) {
  store.dispatch(patchArtifact({ id: entryId, previewing: false, folderId: folderId || null, createdAt: new Date().toISOString() }));
}
/** Leave a preview: it goes (unless it was kept). */
export function dropPreview(entryId) {
  const a = (store.getState().notebook?.artifacts || []).find(x => x.id === entryId);
  if (a?.previewing) store.dispatch(removeArtifacts([entryId]));
}

/**
 * A published app already in this Library (round 90): yours (its entry), or one added from the
 * directory before (any id). → id | null. Pure — tested.
 */
export function appHere(artifacts, { instanceId, id, entryId = null }) {
  const own = entryId && artifacts.find(a => a.id === entryId && !a.previewing && a.type === 'app');
  if (own) return own.id;
  const added = artifacts.find(a => !a.previewing && a.publishedFrom?.id === id && (!a.publishedFrom.instanceId || a.publishedFrom.instanceId === instanceId));
  return added ? added.id : null;
}

/** A published app → a copy in your Library (in `folderId`); one you have already is not added again. → its id. */
export async function addPublishedApp(instanceId, id, folderId = null, { preview = false, entryId = null } = {}) {
  if (!preview) { const have = appHere(store.getState().notebook?.artifacts || [], { instanceId, id }); if (have) return have; }
  const app = isPublic(instanceId) ? await publicApp(id) : (await conn(instanceId).request('app.get', { id }))?.app;
  if (!app?.body) throw new Error(tx('errors.appUnpublished', 'That app is not published any more.'));
  const b = app.body;
  const entry = {
    id: entryId || generateLocalId(), type: 'app', title: b.title || app.title || 'App', folderId: folderId || null,
    ...(preview ? { previewing: true, publishedInfo: { by: app.by || null, description: app.description || null, maturity: app.maturity || 0 } } : {}),
    createdAt: new Date().toISOString(), origin: 'published', publishedFrom: { instanceId, id },
    ...(b.appIcon ? { appIcon: b.appIcon } : {}), ...(b.appSettings ? { appSettings: b.appSettings } : {}),
    ...(typeof b.content === 'string' ? { content: b.content } : {}),
    ...(b.engine ? { engine: b.engine } : {}),
  };
  if (Array.isArray(b.files) && b.files.length) {
    const ws = `ws_${generateLocalId()}`;
    // A public app's files: from its public address (`public:<app>` tells the download which).
    const source = isPublic(instanceId) ? `${PUBLIC}:${id}` : instanceId;
    entry.workspaceId = ws;
    // Round 173 — "from search … I clicked on bevy app and it shown spinner … for too long before actually
    // hitting the page … it should open the page of artifact app right away and start downloading anything
    // if needed only after we hit play … show progress": a preview opens at once; its files (a game's
    // WebAssembly can be tens of MB) come when Play is pressed, behind the app's own loading screen.
    if (preview) entry.filesAwaiting = { source, files: b.files };
    else await materialize(source, ws, b.files);
  }
  store.dispatch(addArtifact(entry));
  return entry.id;
}

/**
 * Play on an app whose files have not come yet (round 173): they come now, how far shown on the app's
 * loading screen (filesPending), and the app starts when they are all here. A failure keeps what came;
 * the next Play fetches the rest. → true when all are here.
 */
const fetching = new Map();
export function fetchAwaitingFiles(entryId) {
  if (fetching.has(entryId)) return fetching.get(entryId);
  const a = (store.getState().notebook?.artifacts || []).find(x => x.id === entryId);
  const want = a?.filesAwaiting;
  if (!want || !a.workspaceId) return Promise.resolve(true);
  const of = want.files.length;
  store.dispatch(patchArtifact({ id: entryId, filesPending: { done: 0, of } }));
  const p = materialize(want.source, a.workspaceId, want.files, {
    onProgress: (done, n, path) => store.dispatch(patchArtifact({ id: entryId, filesPending: { done: of - n + done, of, path } })),
  }).then(() => {
    store.dispatch(patchArtifact({ id: entryId, filesPending: null, filesAwaiting: null }));
    return true;
  }, () => {
    store.dispatch(patchArtifact({ id: entryId, filesPending: { error: true } }));
    return false;
  }).finally(() => fetching.delete(entryId));
  fetching.set(entryId, p);
  return p;
}

/** Where an entry lives for the host: yours (synced) or a server's. */
const scope = (a) => (a.serverId ? { server: a.serverId } : {});
export const publishApp = async (instanceId, a, description = null) => (await conn(instanceId).request('app.publish', { entry: a.id, ...scope(a), ...(description ? { description } : {}), ...(a.appIcon ? { appIcon: a.appIcon } : {}) }))?.app || null;
export const unpublishApp = async (instanceId, a) => conn(instanceId).request('app.unpublish', { entry: a.id, ...scope(a) });
export const publishedState = async (instanceId, a) => (await conn(instanceId).request('app.published', { entry: a.id, ...scope(a) }))?.app || null;

/** days: how long the link lasts (0 = until turned off — a host's plan may not allow it; round 52). */
export const shareLink = async (instanceId, a, days = 0, extra = null, people = null) => (await conn(instanceId).request('share.create', { entry: a.id, ...scope(a), days: Math.max(0, Math.round(Number(days) || 0)), ...(extra ? { extra } : {}), ...(Array.isArray(people) ? { people } : {}) }))?.link || null;
export const revokeLink = async (instanceId, token) => conn(instanceId).request('share.revoke', { token });
export const linksOf = async (instanceId, a) => (await conn(instanceId).request('share.list', { entry: a.id }))?.links || [];

/**
 * The hosts that may publish a link to an entry (round 52): a server's entry → only its
 * server's host (picked for you); yours → every host that keeps your Library — you choose.
 */
export function linkHostsOf(a, state = store.getState(), online = (id) => statusOf(id)?.status === 'online') {
  if (!a) return [];
  if (a.serverId) { const id = hostOfEntry(a, state); return id ? [id] : []; }
  // Round 54: every host you are paired with — the ones connected NOW first (those keeping your
  // Library before the others). "Not connected" came from picking a Library host that was away
  // while the one actually connected was never offered.
  const list = (state.instances?.list || []).filter(x => x.id && !x.signedOut);
  const rank = (x) => (online(x.id) ? 0 : 2) + (x.notebookSync ? 0 : 1);
  return list.slice().sort((x, y) => rank(x) - rank(y)).map(x => x.id);
}

/**
 * The ways a link can last on a host (round 52), from its plan's limits (plan.get / hello):
 * [{ days, ok }] — 0 is "until turned off". No limits known yet: every choice, the host decides.
 */
export const LINK_DAYS = [1, 7, 30, 90, 365, 0];
export function linkDurations(limits) {
  const max = Number(limits?.shareMaxDays) || 0;
  const forever = limits ? limits.shareForever !== false : true;
  return LINK_DAYS.map(days => ({ days, ok: days === 0 ? forever : (max === 0 || days <= max) }));
}

/**
 * The host that keeps an entry (round 43 P2/P3): a server's entry → its
 * server's host; yours → the first host that syncs your Library. Pure on the
 * state. → instanceId | null
 */
export function hostOfEntry(a, state = store.getState()) {
  if (!a) return null;
  if (a.serverId) return (state.contacts?.servers || []).find(x => x.id === a.serverId)?.instanceId || null;
  return (state.instances?.list || []).find(x => x.notebookSync)?.id || null;
}
