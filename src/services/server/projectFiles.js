/**
 * A PROJECT'S FILES WITH ITS ENTRY (round 41 S2) — an app or project put in
 * a server's Library used to travel WITHOUT its files ("a project's files are
 * not in a server's Notebook (yet)"): another phone got an app that could not
 * start, and it looked gone. Now the entry carries a manifest of its files:
 *
 *   manifestOf(inst, wsId)        → [{ path, hash, size, mime }] — each file
 *                                   uploaded as a blob once (by its size and
 *                                   time: unchanged files are not sent again)
 *   materialize(inst, wsId, files) the workspace here made to match: missing
 *                                   or changed files downloaded, files that
 *                                   came from an older manifest and are gone
 *                                   from this one removed (never a file made
 *                                   here and not yet sent)
 *   diffManifest(had, files)      pure: { fetch, drop } — tested
 *
 * The host only stores blobs and the entry: no new API. The last manifest
 * applied here is kept in the workspace (.vexyline/server-files.json —
 * listFiles skips .vexyline, so it never travels itself).
 */
import { File, Paths } from 'expo-file-system';
import { uploadFile, downloadTo } from './blobs';
import { listFiles, fileUri, fileUriForWrite, deleteFile, readFile, writeFile } from '../workspace/storage';

export const MAX_FILES = 1200;   // the manifest rides in one frame (256 KB)
export const MAX_FILE_MB = 256;
const STATE = '.vexyline/server-files.json';

const MIME = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', md: 'text/markdown', txt: 'text/plain',
  wasm: 'application/wasm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', glb: 'model/gltf-binary', gltf: 'model/gltf+json', ttf: 'font/ttf', woff2: 'font/woff2' };
export const mimeOf = (path) => MIME[String(path).split('.').pop().toLowerCase()] || 'application/octet-stream';

/** What to fetch and what to drop, from the manifest applied last (`had`: path → hash) to `files`. */
export function diffManifest(had = {}, files = [], localHash = () => null) {
  const want = new Map((files || []).map(f => [f.path, f]));
  const fetch = [];
  for (const f of want.values()) {
    const known = had[f.path];
    if (known !== f.hash || localHash(f.path) === 'missing') fetch.push(f);
  }
  const drop = Object.keys(had).filter(p => !want.has(p));
  return { fetch, drop };
}

/** Upload what changed; → the manifest (sorted by path). */
export async function manifestOf(inst, wsId) {
  const files = listFiles(wsId).filter(f => f.size <= MAX_FILE_MB * 1048576).slice(0, MAX_FILES);
  const out = [];
  for (const f of files) {
    const uri = fileUri(wsId, f.path);
    if (!uri) continue;
    const mime = mimeOf(f.path);
    const blob = await uploadFile(inst, uri, mime, { stamp: `${f.size}:${f.mtime}` });
    out.push({ path: f.path, hash: blob.hash, size: blob.size ?? f.size, mime });
  }
  out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return out;
}

async function readState(wsId) {
  try { return JSON.parse((await readFile(wsId, STATE)) || '{}') || {}; } catch { return {}; }
}

/** Make the workspace here match `files`. → { fetched, dropped } */
export async function materialize(inst, wsId, files = []) {
  const had = await readState(wsId);
  const exists = (p) => (fileUri(wsId, p) ? 'here' : 'missing');
  const { fetch, drop } = diffManifest(had, files, exists);
  const next = { ...had };
  for (const f of fetch) {
    const dest = fileUriForWrite(wsId, f.path);
    // Into a temporary file first: a failed download never leaves half a file.
    const tmp = new File(Paths.cache, `pf-${f.hash}`);
    try { if (tmp.exists) tmp.delete(); } catch { /* */ }
    await downloadTo(inst, f, tmp.uri);
    const target = new File(dest);
    try { if (target.exists) target.delete(); } catch { /* */ }
    tmp.move(target);
    next[f.path] = f.hash;
  }
  for (const p of drop) { try { deleteFile(wsId, p); } catch { /* */ } delete next[p]; }
  writeFile(wsId, STATE, JSON.stringify(next));
  return { fetched: fetch.length, dropped: drop.length };
}

/** After sending: what this phone has IS the manifest (so it is not fetched back). */
export function markSent(wsId, files = []) {
  try { writeFile(wsId, STATE, JSON.stringify(Object.fromEntries(files.map(f => [f.path, f.hash])))); } catch { /* */ }
}
