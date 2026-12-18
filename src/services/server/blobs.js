/**
 * FILES on a Vexyline server (server/.../blobs.rs): photos, videos,
 * recordings, documents — uploaded once, named by their SHA-256 (computed by
 * the server), downloaded on demand and kept.
 *
 *   uploadFile(instanceId, uri, mime)   → { hash, size, mime }  (cached per file: never twice)
 *   localFile(instanceId, blob, name?)   → a local file uri for { hash, mime } (downloaded once)
 *
 * The cache (`blob-cache.json`): file uri → blob, and hash → local uri, so a
 * photo sent from this phone is never uploaded again and never downloaded back.
 * Uploads stream from disk (no file in memory); `setBlobTransport` swaps the
 * transport (tests).
 */
import { File, Directory, Paths } from 'expo-file-system';
import { accessToken, instanceUrl } from './instances';
import { ServerError } from './protocol';
import { CLOUD_URL } from './cloud';

let cache = null;   // { byUri: { uri: blob }, byHash: { hash: uri } }
const cacheFile = () => new File(Paths.document, 'blob-cache.json');
function load() {
  if (cache) return cache;
  try { const f = cacheFile(); cache = f.exists ? JSON.parse(f.textSync()) : null; } catch { cache = null; }
  cache = { byUri: {}, byHash: {}, ...(cache || {}) };
  return cache;
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { const f = cacheFile(); if (!f.exists) f.create(); f.write(JSON.stringify(cache)); } catch { /* next time */ } }, 300);
}

const legacyTransport = {
  async upload(url, uri, headers) {
    const L = require('expo-file-system/legacy');   // eslint-disable-line global-require
    const r = await L.uploadAsync(url, uri, { httpMethod: 'POST', uploadType: L.FileSystemUploadType.BINARY_CONTENT, headers });
    return { status: r.status, body: r.body };
  },
  async download(url, destUri, headers) {
    const L = require('expo-file-system/legacy');   // eslint-disable-line global-require
    const r = await L.downloadAsync(url, destUri, { headers });
    return { status: r.status };
  },
};
let transport = legacyTransport;
export function setBlobTransport(t) { transport = t || legacyTransport; }

/** POST a local file as the body to a host path (round 64: a project's newer .zip) → the JSON answer. */
export async function postFile(instanceId, path, uri, mime = 'application/octet-stream') {
  const token = await accessToken(instanceId);
  const r = await transport.upload(`${instanceUrl(instanceId)}${path}`, uri, { Authorization: `Bearer ${token}`, 'Content-Type': mime });
  let body = null;
  try { body = JSON.parse(r.body || 'null'); } catch { body = null; }
  if (r.status < 200 || r.status >= 300) throw ServerError.from(body?.code ? body : { code: 'internal', message: `HTTP ${r.status}` }, r.status);
  return body;
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'application/pdf': 'pdf', 'text/plain': 'txt' };
export const extFor = (mime) => EXT[mime] || (String(mime || '').split('/')[1] || 'bin').replace(/[^\w]/g, '').slice(0, 6) || 'bin';

/**
 * `stamp`: for a file that CHANGES at the same uri (a workspace file) — its
 * size + modification time; the cache is then per version, not per uri.
 */
export async function uploadFile(instanceId, uri, mime = 'application/octet-stream', { stamp = null } = {}) {
  const c = load();
  // Per HOST (round 51): a file uploaded to one host was taken as uploaded to every host — another
  // host then refused the message or the assistant naming it ("refers to a file that was not uploaded").
  const ck = `${instanceId}|${stamp ? `${uri}#${stamp}` : uri}`;
  if (c.byUri[ck]) return c.byUri[ck];
  const token = await accessToken(instanceId);
  const r = await transport.upload(`${instanceUrl(instanceId)}/v1/blobs?mime=${encodeURIComponent(mime)}`, uri, { Authorization: `Bearer ${token}`, 'Content-Type': mime });
  let body = null;
  try { body = JSON.parse(r.body || 'null'); } catch { body = null; }
  if (r.status !== 201 || !body?.hash) throw ServerError.from(body?.code ? body : { code: 'internal', message: `HTTP ${r.status}` }, r.status);
  const blob = { hash: body.hash, size: body.size, mime: body.mime };
  c.byUri[ck] = blob;
  if (!stamp) c.byHash[blob.hash] = uri;   // we HAVE it: never download it back (a changing file is not a keeper)
  save();
  return blob;
}

/**
 * Keep a file we uploaded as THE local copy of its blob (round 41 S4): a
 * picked photo lives in the picker's cache, which the system empties — the
 * server's avatar pointed there and was gone after a restart. Copied into the
 * app's documents (where downloads go) and remembered by its hash.
 */
export function keepFile(uri, blob) {
  if (!uri || !blob?.hash) return uri;
  try {
    const dir = new Directory(Paths.document, 'synced');
    if (!dir.exists) dir.create();
    const dest = new File(dir, `${blob.hash}.${extFor(blob.mime)}`);
    if (!dest.exists) new File(uri).copy(dest);
    const c = load();
    c.byHash[blob.hash] = dest.uri;
    save();
    return dest.uri;
  } catch { return uri; }
}

/** Download a blob straight to `destUri` (a project file) — round 41 S2. */
export async function downloadTo(instanceId, blob, destUri) {
  // Round 115: a file of an app from Vexyline Cloud's public directory — no account, its own address.
  if (String(instanceId).startsWith('public:')) {
    const r = await transport.download(`${CLOUD_URL}/v1/public/apps/${encodeURIComponent(String(instanceId).slice(7))}/blob/${blob.hash}`, destUri, {});
    if (r.status !== 200) throw new ServerError(r.status === 404 ? 'not_found' : 'network', `HTTP ${r.status}`, r.status);
    return destUri;
  }
  const token = await accessToken(instanceId);
  const r = await transport.download(`${instanceUrl(instanceId)}/v1/blobs/${blob.hash}`, destUri, { Authorization: `Bearer ${token}` });
  if (r.status !== 200) throw new ServerError(r.status === 404 ? 'not_found' : 'network', `HTTP ${r.status}`, r.status);
  return destUri;
}

/** Forget what was uploaded to a host (it says it has not got it): the next upload sends it again. */
export function forgetUploads(instanceId) {
  const c = load();
  for (const k of Object.keys(c.byUri)) if (k.startsWith(`${instanceId}|`)) delete c.byUri[k];
  save();
}

/** A local copy of a blob (downloaded the first time). */
/**
 * Is this address the copy named by its hash (synced/<hash>.<ext>)? Such a file never holds anything else.
 * Pure — tested. Round 132: any other address (a file we uploaded from) can be overwritten later — a
 * picture shown by hash came out as ANOTHER picture ("it displays my old avatar .webp … as avatar of
 * this another user").
 */
export function isHashCopy(uri, hash) {
  if (!uri || !hash) return false;
  let u = String(uri);
  const i = u.indexOf('#vxfs=');
  if (i >= 0) { try { u = decodeURIComponent(u.slice(i + 6)); } catch { u = u.slice(i + 6); } }
  const name = u.split('?')[0].split('/').pop() || '';
  return /(^|\/)synced\//.test(u) && name.slice(0, name.lastIndexOf('.') > 0 ? name.lastIndexOf('.') : name.length) === hash;
}

export async function localFile(instanceId, blob) {
  if (!blob?.hash) return null;
  const c = load();
  const known = c.byHash[blob.hash];
  // Round 130: as it is NOW (on the desktop app an address kept from an earlier run is made live again).
  // Round 132: only the copy named by its hash — another file may have been overwritten since.
  if (known && isHashCopy(known, blob.hash)) { const f = new File(known); if (f.exists) return f.uri; }
  const dir = new Directory(Paths.document, 'synced');
  if (!dir.exists) dir.create();
  const dest = new File(dir, `${blob.hash}.${extFor(blob.mime)}`);
  if (!dest.exists) {
    const token = await accessToken(instanceId);
    const r = await transport.download(`${instanceUrl(instanceId)}/v1/blobs/${blob.hash}`, dest.uri, { Authorization: `Bearer ${token}` });
    if (r.status !== 200) { try { dest.delete(); } catch { /* */ } throw new ServerError(r.status === 404 ? 'not_found' : 'network', `HTTP ${r.status}`, r.status); }
  }
  c.byHash[blob.hash] = dest.uri;
  save();
  return dest.uri;
}

/** Tests. */
export const _cache = () => load();
