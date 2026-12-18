/**
 * A SHARED LINK, OPENED (round 87). A link to any entry — a document, a picture, a 3D model, a
 * workspace, a published app — opens the entry's own page in the web app: /shared/<token>
 * (`?h=<host>` when it is not the Cloud). Anyone may open it, no account needed (a visitor becomes
 * a guest). The entry comes from the host that shared it (GET /v1/shared/<token>) and is put here
 * as a PREVIEW (`previewing: true` — not in your Library, never synced, gone when you leave);
 * "Add to my Library" keeps it.
 *
 *   sharedHost(h)                 the host to ask: `h` when it is a web address, else the Cloud
 *   sharedEntry(json, host, token) → { entry, files }   pure — tested
 *   openShared(host, token)       → the preview entry's id
 */
import { CLOUD_URL } from '../server/cloud';
import { store } from '../../store';
import { addArtifact, patchArtifact } from '../../store/slices/notebookSlice';
import { FIELDS } from '../server/notebookSync';
import { writeBase64 } from '../workspace/storage';
import { uriBase64 } from '../../utils/uriBase64';
import { accessToken } from '../server/instances';

/** Your session on the host that shared it, when you have one there (round 90: links for chosen people). */
async function authFor(host) {
  const inst = (store.getState().instances?.list || []).find(i => String(i.url || '').replace(/\/+$/, '') === host);
  if (!inst) return null;
  try { const t = await accessToken(inst.id); return t ? { Authorization: `Bearer ${t}` } : null; } catch { return null; }
}
/** A file of a link for chosen people: fetched signed in, kept as data (no address works without it). */
async function authedDataUri(url, auth, mime = 'application/octet-stream') {
  const r = await fetch(url, { headers: auth || {} });
  if (!r.ok) return null;
  const b = new Uint8Array(await r.arrayBuffer());
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return `data:${r.headers.get('content-type') || mime};base64,${btoa(bin)}`;
}

const TOKEN = /^[A-Za-z0-9]{6,64}$/;
export const validToken = (t) => TOKEN.test(String(t || ''));

export function sharedHost(h) {
  const s = String(h || '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(s) ? s : CLOUD_URL;
}

export const sharedBlobUrl = (host, token, hash) => `${host}/v1/shared/${token}/blob/${hash}`;

// Where it sits in the sharer's Library is theirs, not the visitor's.
const NOT_COPIED = new Set(['folderId', 'access', 'workspaceId', 'projectId']);

/** The answer of GET /v1/shared/<token> → the preview entry and the files its workspace needs. */
export function sharedEntry(json, host, token) {
  const b = json?.entry || {};
  const x = json?.extra || {};
  const entry = {
    id: `shared_${token}`, type: b.type || 'note', title: b.title || '', previewing: true, origin: 'shared',
    createdAt: b.createdAt || new Date().toISOString(),
    sharedFrom: { host, token, by: json?.by || null, expiresAt: json?.expiresAt || null, hostName: json?.host?.name || null },
    publishedInfo: { by: json?.by || null, description: b.summary || null, maturity: 0 },
  };
  for (const f of FIELDS) if (!NOT_COPIED.has(f) && b[f] !== undefined && b[f] !== null) entry[f] = b[f];
  if (typeof b.content === 'string') entry.content = b.content;
  if (b.engine) entry.engine = b.engine;
  if (b.blob?.hash) entry.uri = sharedBlobUrl(host, token, b.blob.hash);
  if (b.thumbBlob?.hash) entry.thumbUri = sharedBlobUrl(host, token, b.thumbBlob.hash);
  // A 3D scene that places other entries: put together when it was shared.
  if (b.type === 'model3d' && x.scene && typeof x.scene === 'object') {
    let body = {};
    try { body = JSON.parse(entry.content || '{}') || {}; } catch { body = {}; }
    entry.content = JSON.stringify({ ...body, scene: x.scene });
  }
  const files = (Array.isArray(b.files) && b.files.length ? b.files : Array.isArray(x.files) ? x.files : [])
    .filter(f => f && typeof f.path === 'string' && f.hash && !f.path.split('/').includes('..'));
  if (files.length) entry.workspaceId = `ws_shared_${token}`;
  return { entry, files, contentBlob: b.contentBlob?.hash || null };
}

export async function fetchShared(host, token, auth = null) {
  if (!validToken(token)) throw Object.assign(new Error('gone'), { gone: true });
  const r = await fetch(`${host}/v1/shared/${token}`, { headers: { accept: 'application/json', ...(auth || {}) } });
  if (r.status === 404) throw Object.assign(new Error('gone'), { gone: true });
  if (r.status === 403) {
    const key = (await r.json().catch(() => null))?.error?.key || 'server.share.signIn';
    throw Object.assign(new Error('people'), { people: key === 'server.share.notForYou' ? 'notForYou' : 'signIn' });
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Fetch, put the files where the entry's viewer looks, add the preview. → its id */
export async function openShared(host, token, onProgress = () => {}) {
  const auth = await authFor(host);
  const json = await fetchShared(host, token, auth);
  // Round 90: your own entry (you opened your own link) — it opens, no copy.
  const mine = keptOrOwn(store.getState().notebook?.artifacts || [], json?.entryId, token);
  if (mine) return mine;
  const { entry, files, contentBlob } = sharedEntry(json, host, token);
  if (contentBlob) {
    const r = await fetch(sharedBlobUrl(host, token, contentBlob), { headers: auth || {} });
    if (r.ok) entry.content = await r.text();
  }
  // For chosen people: its picture / recording only answers signed in — brought here as data.
  if (json?.restricted && auth) {
    if (entry.uri) entry.uri = (await authedDataUri(entry.uri, auth, entry.mime)) || entry.uri;
    if (entry.thumbUri) entry.thumbUri = (await authedDataUri(entry.thumbUri, auth, 'image/jpeg')) || entry.thumbUri;
  }
  // Round 95: the entry opens at once; its files come in behind it (its own loading screen shows
  // how far — it said "Getting its files… 10/28" over a black screen), a few at a time.
  if (files.length) entry.filesPending = { done: 0, of: files.length };
  const have = (store.getState().notebook?.artifacts || []).some(a => a.id === entry.id);
  store.dispatch(have ? patchArtifact(entry) : addArtifact(entry));
  if (files.length) {
    const one = async (f) => {
      const b64 = json?.restricted && auth
        ? ((await authedDataUri(sharedBlobUrl(host, token, f.hash), auth)) || '').split(',')[1] || ''
        : await uriBase64(sharedBlobUrl(host, token, f.hash));
      writeBase64(entry.workspaceId, f.path, b64);
    };
    filesInBackground(files, one, (done, of) => {
      onProgress(done, of);
      store.dispatch(patchArtifact({ id: entry.id, filesPending: done >= of ? null : { done, of } }));
    }).catch(() => store.dispatch(patchArtifact({ id: entry.id, filesPending: { error: true } })));
  }
  return entry.id;
}

/**
 * Every file through `one`, four at a time; `progress(done, of)` after each (at most every few, and
 * always at the end). Throws the first failure after the others ended. Exported for tests.
 */
export async function filesInBackground(files, one, progress, width = 4) {
  let next = 0;
  let done = 0;
  let failed = null;
  let told = 0;
  const worker = async () => {
    while (next < files.length) {
      const f = files[next]; next += 1;
      try { await one(f); } catch (e) { failed = failed || e; }
      done += 1;
      if (done === files.length || done - told >= Math.max(1, Math.ceil(files.length / 25))) { told = done; progress(done, files.length); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(width, files.length) }, worker));
  if (failed) throw failed;
}

/**
 * Round 90: opening a link never makes a second copy. Your own entry (its id is in your Library) →
 * that one; one you already added from this link → that one (it stays yours — reopening it used to
 * turn it back into a preview, and leaving the page then removed it). → id | null. Pure — tested.
 */
export function keptOrOwn(artifacts, entryId, token) {
  const own = entryId && artifacts.find(a => a.id === entryId && !a.previewing && !a.sharedFrom);
  if (own) return own.id;
  const kept = artifacts.find(a => a.id === `shared_${token}` && !a.previewing);
  return kept ? kept.id : null;
}
