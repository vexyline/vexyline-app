/**
 * WEB stand-in for expo-file-system's File / Directory / Paths (round 64; round 65: IndexedDB and
 * real URLs).
 *
 * A browser tab has no app folder, and the app reads small files synchronously (settings, sync
 * state, document text). So:
 *   MEMORY        every file, for synchronous reads.
 *   localStorage  files up to PERSIST_MAX bytes (synchronous at start, ~5 MB per site).
 *   IndexedDB     EVERY file (pictures, recordings, projects — the browser's quota, usually GBs),
 *                 written behind; at start the larger ones come back into memory in the background.
 *   URLs          a file's uri is a real address on this site — https://<site>/__vxfs/document/a.jpg —
 *                 that the service worker (public/vxfs-sw.js) answers from IndexedDB (or, for a file
 *                 written a moment ago, from this page's memory). So <Image>, <video>, <audio> and
 *                 fetch() work on files exactly as on the phone. Without a browser (tests) the uri is
 *                 file:///… as on the phone.
 */
const PREFIX = 'vxfs:';
const DIRS_KEY = 'vxfs-dirs';
const INDEX_KEY = 'vxfs-index';      // path → [size, mtime] of files kept only in IndexedDB
// Round 77: 32 KB (was 256 KB). localStorage is ≈5 MB for the whole site; bigger files filled it,
// and then small ones (sync state) could no longer be saved there — an OLD copy came back on reload.
const PERSIST_MAX = 32 * 1024;
// Round 163: the worker must really be there — the property can exist (or throw when read, in a sandboxed
// frame) while no worker can run; then files are shown through object URLs instead of /__vxfs/ addresses
// nothing would answer.
const HAS_SW = (() => {
  try {
    return typeof navigator !== 'undefined' && !!navigator.serviceWorker && typeof location !== 'undefined'
      && /^https?:$/.test(location.protocol) && (typeof isSecureContext === 'undefined' || isSecureContext === true);
  } catch { return false; }
})();
const ROOT = HAS_SW ? `${location.origin}/__vxfs/` : 'file:///';
// Round 130: the DESKTOP app on Linux and macOS runs from tauri://localhost — no service worker there,
// so a file's uri was file:///… and the window showed nothing (an avatar empty after signing in, a photo
// from another device missing). There a file in memory is shown through an object URL; the file's path
// rides after `#vxfs=` (ignored when the URL loads), so an address kept from an earlier run still names
// the file and becomes a live one again (liveUri, ui/LiveImage).
const BLOB_URLS = !HAS_SW && typeof window !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
const TAG = '#vxfs=';
const objUrls = new Map();   // path → { url, mtime, data }
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', svg: 'image/svg+xml', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', pdf: 'application/pdf' };
function blobUri(path) {
  const f = files.get(path);
  if (!f) return null;
  const had = objUrls.get(path);
  // Round 132: the same bytes, not only the same time — two writes in one millisecond kept the old picture.
  // Round 184: a big file read back from the disk after it left memory is the same file — its address stays.
  if (had && had.mtime === f.mtime && (had.data === f.data || (f.reread && had.size === f.data.length))) return had.url;
  if (had) { try { URL.revokeObjectURL(had.url.split('#')[0]); } catch { /* gone */ } }
  const ext = (path.split('.').pop() || '').toLowerCase();
  const url = `${URL.createObjectURL(new Blob([f.data], { type: MIME[ext] || 'application/octet-stream' }))}${TAG}${encodeURIComponent(path)}`;
  objUrls.set(path, { url, mtime: f.mtime, data: f.data, size: f.data.length });
  return url;
}
/** The path a uri of this store names (a kept object URL included). Pure on the string. */
const tagged = (s) => { const i = s.indexOf(TAG); return i >= 0 ? decodeURIComponent(s.slice(i + TAG.length)) : null; };
const DB_NAME = 'vexyline-files';

const files = new Map();          // path → { data: Uint8Array, mtime }
const dirs = new Set(['/', '/document', '/cache', '/bundle']);
const ls = (() => { try { return globalThis.localStorage || null; } catch { return null; } })();
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = {
  from(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); },
  to(str) { const bin = atob(str); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; },
};

// ── IndexedDB: every file, written behind (the service worker reads the same store) ──
const idb = (() => {
  if (typeof indexedDB === 'undefined') return null;
  let opened = null;
  const open = () => (opened ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('files', mode); const out = fn(t.objectStore('files')); t.oncomplete = () => res(out?.result); t.onerror = () => rej(t.error); }); };
  return {
    put: (path, f) => tx('readwrite', s => s.put({ data: f.data, mtime: f.mtime }, path)).catch(() => {}),
    del: (path) => tx('readwrite', s => s.delete(path)).catch(() => {}),
    get: (path) => tx('readonly', s => s.get(path)).catch(() => null),
    keys: () => tx('readonly', s => s.getAllKeys()).catch(() => []),
  };
})();
// ── Round 181: the DESKTOP app keeps the files on this computer's disk (desktop/src-tauri/src/vxfs.rs) —
// not in IndexedDB, which WebKitGTK gives 1 GiB: past it a write failed unheard, and the file was gone
// after a restart. Same four calls as `idb`; a write that fails there still goes to IndexedDB, and files
// an earlier version kept in IndexedDB move to the disk as they are read back (`hydrated`).
const tauriCore = (() => { try { return globalThis.__TAURI__?.core?.invoke ? globalThis.__TAURI__.core : null; } catch { return null; } })();
let lastSeq = 0;
/** The page's order of changes, rising even across reloads (the native side drops a late older one). */
const nextSeq = () => (lastSeq = Math.max(lastSeq + 1, Date.now() * 1024));
export const nativeFiles = tauriCore ? {
  put: (path, f) => {
    writing.set(path, (writing.get(path) || 0) + 1);
    return tauriCore.invoke('vxfs_put', f.data, { headers: { 'vxfs-path': encodeURIComponent(path), 'vxfs-mtime': String(Math.round(f.mtime || 0)), 'vxfs-seq': String(nextSeq()) } })
      .catch(() => idb?.put(path, f))
      .finally(() => { const n = (writing.get(path) || 1) - 1; if (n > 0) writing.set(path, n); else writing.delete(path); });
  },
  del: (path) => tauriCore.invoke('vxfs_del', { path, seq: nextSeq() }).catch(() => {}),
  get: async (path) => {
    const buf = await tauriCore.invoke('vxfs_get', { path }).catch(() => null);
    return buf ? { data: new Uint8Array(buf), mtime: index[path]?.[1] || 0 } : null;
  },
  list: () => tauriCore.invoke('vxfs_list').catch(() => []),
} : null;
const store = nativeFiles || idb;
// Round 183: in the desktop app a file this big stays on the disk at start and comes into memory when it
// is first used (loaded(): pictures, recordings, videos do) — with no 1 GiB ceiling any more, a Library of
// videos was otherwise all read into memory at every start.
export const LAZY_MIN = 4 * 1024 * 1024;
// Round 184: and once read, at most this much of them stays in memory — the least recently used leave
// again (they are on the disk; one being written only after its write is done).
export const LAZY_KEEP = 256 * 1024 * 1024;
const lazyUse = new Map();     // path → in memory, big, on the disk: least recently used first
const writing = new Map();     // path → writes to the disk not finished yet
/** A big file used now: it moves to the end of the queue; the oldest leave memory past `keep` bytes. */
export function useLazy(path, keep = LAZY_KEEP) {
  if (!nativeFiles) return;
  const f = files.get(path);
  if (f && f.data.length >= LAZY_MIN) { lazyUse.delete(path); lazyUse.set(path, true); }
  let total = 0;
  for (const p of lazyUse.keys()) total += files.get(p)?.data.length || 0;
  for (const p of [...lazyUse.keys()]) {
    if (total <= keep) break;
    if (p === path || writing.get(p)) continue;
    total -= files.get(p)?.data.length || 0;
    lazyUse.delete(p);
    if (index[p]) files.delete(p);        // listed: read back from the disk when used again
  }
}

let index = {};
try { index = JSON.parse(ls?.getItem(INDEX_KEY) || '{}'); } catch { index = {}; }
let indexTimer = null;
const saveIndex = () => { clearTimeout(indexTimer); indexTimer = setTimeout(() => { try { ls?.setItem(INDEX_KEY, JSON.stringify(index)); } catch { /* full */ } }, 200); };

// Load what was kept.
if (ls) {
  try { for (const d of JSON.parse(ls.getItem(DIRS_KEY) || '[]')) dirs.add(d); } catch { /* fresh */ }
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (!k || !k.startsWith(PREFIX)) continue;
    try { const v = JSON.parse(ls.getItem(k)); files.set(k.slice(PREFIX.length), { data: b64.to(v.d), mtime: v.m }); } catch { /* skip */ }
  }
  // Kept only in IndexedDB since (a save to localStorage failed, or the file grew): that copy is the
  // current one — a copy still in localStorage is older (round 77).
  for (const path of Object.keys(index)) files.delete(path);
  // Files over the (smaller) limit leave localStorage: IndexedDB has every file already.
  for (const [path, f] of [...files]) {
    if (f.data.length <= PERSIST_MAX) continue;
    index[path] = [f.data.length, f.mtime];
    try { ls.removeItem(PREFIX + path); } catch { /* */ }
  }
  try { ls.setItem(INDEX_KEY, JSON.stringify(index)); } catch { /* */ }
}
const saveDirs = () => { try { ls?.setItem(DIRS_KEY, JSON.stringify([...dirs])); } catch { /* full */ } };
function persist(path) {
  const f = files.get(path);
  if (!f) lazyUse.delete(path);
  if (store) { if (f) store.put(path, f); else { store.del(path); if (nativeFiles) idb?.del(path); } }
  if (f && nativeFiles && f.data.length >= LAZY_MIN) useLazy(path);   // a big file written here joins the queue
  if (f && f.data.length > PERSIST_MAX) index[path] = [f.data.length, f.mtime]; else delete index[path];
  if (store) saveIndex();
  if (!ls) return;
  try {
    if (!f || f.data.length > PERSIST_MAX) ls.removeItem(PREFIX + path);
    else ls.setItem(PREFIX + path, JSON.stringify({ d: b64.from(f.data), m: f.mtime }));
  } catch {
    // localStorage is full (round 77): the copy there is now OLD — remove it and read this file from
    // IndexedDB at the next start (before, the old copy came back after a reload).
    try { ls.removeItem(PREFIX + path); } catch { /* */ }
    if (f && store) { index[path] = [f.data.length, f.mtime]; saveIndex(); }
  }
}

/**
 * Make room in localStorage (round 77): every file kept there moves to IndexedDB only (it is there
 * already — every file is). Called when something that MUST be saved (a sign-in token) does not fit:
 * a token that could not be saved was the old one at the next refresh, and the host then signed
 * the device out everywhere.
 */
export function freeLocalStorage() {
  if (!ls || !store) return 0;
  let n = 0;
  for (let i = ls.length - 1; i >= 0; i--) {
    const k = ls.key(i);
    if (!k || !k.startsWith(PREFIX)) continue;
    const path = k.slice(PREFIX.length);
    const f = files.get(path);
    index[path] = [f?.data.length || 0, f?.mtime || 0];
    if (f) store.put(path, f);
    try { ls.removeItem(k); n += 1; } catch { /* */ }
  }
  try { ls.setItem(INDEX_KEY, JSON.stringify(index)); } catch { /* */ }
  return n;
}
try { globalThis.__vxFreeLocalStorage = freeLocalStorage; } catch { /* */ }

/** The larger files back from IndexedDB into memory (in the background at start; await it to be sure). */
export const hydrated = (async () => {
  if (!store) return;
  // The desktop app: what the disk has (path, size, time) — its own list, so a file the index lost is found.
  const onDisk = nativeFiles ? new Map((await nativeFiles.list()).map(([p, size, ms]) => [p, [size, ms]])) : null;
  let dropped = false;   // an entry neither store has: the saved index forgets it too
  // Round 182: the Library's long texts first (the saved state waits for them — store/notebookFiles.js),
  // then the rest six at a time instead of one after another.
  const order = Object.keys(index).sort((x, y) => (y.startsWith('/document/notebook/') ? 1 : 0) - (x.startsWith('/document/notebook/') ? 1 : 0));
  const one = async (path) => {
    if (files.has(path)) return;
    if (onDisk?.has(path) && onDisk.get(path)[0] >= LAZY_MIN) { index[path] = [onDisk.get(path)[0], index[path]?.[1] || onDisk.get(path)[1]]; return; }
    let v = onDisk?.has(path) ? await nativeFiles.get(path) : null;
    if (v && onDisk.get(path)[1]) v.mtime = index[path]?.[1] || onDisk.get(path)[1];
    if (!v?.data && idb) {
      v = await idb.get(path);
      // Kept in IndexedDB by an earlier version: onto the disk, then out of IndexedDB's 1 GiB.
      if (v?.data && nativeFiles && !files.has(path)) { const f = { data: v.data instanceof Uint8Array ? v.data : new Uint8Array(v.data), mtime: v.mtime }; await nativeFiles.put(path, f); idb.del(path); }
    }
    if (files.has(path)) return;          // written meanwhile: the newer copy stays
    if (v?.data && nativeFiles && v.data.byteLength >= LAZY_MIN) return;   // moved to the disk: read when used
    if (v?.data) files.set(path, { data: v.data instanceof Uint8Array ? v.data : new Uint8Array(v.data), mtime: v.mtime }); else { delete index[path]; dropped = true; }
  };
  for (let i = 0; i < order.length; i += 6) await Promise.all(order.slice(i, i + 6).map(one));
  // A file the store has that neither list knows (the index could not be saved — round 77).
  let added = dropped;
  const known = onDisk ? [...onDisk.keys(), ...(idb ? await idb.keys() : [])] : await idb.keys();
  for (const path of known) {
    if (typeof path !== 'string' || files.has(path) || index[path]) continue;
    index[path] = [0, 0]; added = true;
  }
  if (added) saveIndex();
})();

// The service worker asks for a file it does not find in IndexedDB yet (written a moment ago).
if (HAS_SW) {
  try {
    navigator.serviceWorker.register('/vxfs-sw.js').catch(() => {});
    // Round 194: this site has a worker — a page that loads without it (a hard reload) is loaded once more
    // by index.html. Until then (a first visit, a reload that did not get it) the worker is asked to take
    // this page now, so the files asked for from then on are answered.
    const mark = () => { try { if (navigator.serviceWorker.controller) localStorage.setItem('vx.sw', '1'); } catch { /* */ } };
    mark();
    navigator.serviceWorker.addEventListener('controllerchange', mark);
    if (!navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: 'vx-claim' })).catch(() => {});
    }
    // Round 142: the worker also keeps the app's own files so it opens without a connection — once the
    // app has drawn, it is told what this first visit loaded before it was there.
    navigator.serviceWorker.ready.then((reg) => setTimeout(() => {
      try {
        const paths = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && !u.search).map((u) => u.pathname);
        reg.active?.postMessage({ type: 'vx-keep', paths: [...new Set(paths)] });
      } catch { /* kept on their next use instead */ }
    }, 8000)).catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data?.type !== 'vxfs-get' || !e.ports?.[0]) return;
      const f = files.get(e.data.path);
      e.ports[0].postMessage(f ? { data: f.data } : { data: null });
    });
  } catch { /* no service worker: files work, their URLs do not */ }
}

function toPath(parts) {
  const segs = [];
  for (const p of parts) {
    if (p == null) continue;
    const raw = typeof p === 'string' ? p : (p.uri || '');
    const s = tagged(raw) || raw;
    const clean = s.replace(ROOT, '/').replace(/^file:\/\//, '').replace(/^\/+/, '/');
    if (clean.startsWith('/')) segs.length = 0;
    for (const x of clean.split('/')) { if (!x || x === '.') continue; if (x === '..') segs.pop(); else segs.push(x); }
  }
  return `/${segs.join('/')}`;
}
const parentOf = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
const ensureDirs = (p) => { let cur = ''; for (const x of p.split('/').filter(Boolean)) { cur += `/${x}`; dirs.add(cur); } saveDirs(); };
/** base64 text → its bytes (whitespace and other stray characters left out). */
export function base64Bytes(b64) {
  const bin = atob(String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const bytesOf = (v) => (typeof v === 'string' ? enc.encode(v) : v instanceof Uint8Array ? v : new Uint8Array(v || []));

class FileHandle {
  constructor(file) { this.file = file; this.offset = 0; }
  get size() { return files.get(this.file.path)?.data.length ?? 0; }
  readBytes(n) { const d = files.get(this.file.path)?.data || new Uint8Array(); const out = d.slice(this.offset, this.offset + n); this.offset += out.length; return out; }
  writeBytes(bytes) {
    const cur = files.get(this.file.path)?.data || new Uint8Array();
    const add = bytesOf(bytes);
    const next = new Uint8Array(Math.max(cur.length, this.offset + add.length));
    next.set(cur); next.set(add, this.offset);
    this.offset += add.length;
    files.set(this.file.path, { data: next, mtime: Date.now() });
  }
  close() { persist(this.file.path); }
}

/** A data: URL's bytes (what the browser's photo picker and image tools hand back). */
function dataUrlBytes(u) {
  const i = u.indexOf(',');
  if (i < 0) return null;
  const head = u.slice(5, i);
  const body = u.slice(i + 1);
  return /;base64/i.test(head) ? b64.to(body) : enc.encode(decodeURIComponent(body));
}

export class File {
  constructor(...parts) {
    // A picked photo on the web is a data: or blob: address, not a path (round 77: copying it into
    // the app's files failed, so avatars kept a huge data: URL — or nothing was saved).
    const only = parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : null;
    if (only && /^(data|blob):/i.test(only) && !only.includes(TAG)) { this.src = only; this.path = `/cache/picked/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`; return; }
    this.path = toPath(parts);
  }
  get uri() { return this.src || (BLOB_URLS && blobUri(this.path)) || ROOT + this.path.slice(1); }
  /** An address the page can show now: null when the file must come back from IndexedDB first (loaded()). */
  liveUri() { if (this.src || !BLOB_URLS) return this.uri; return blobUri(this.path); }
  get name() { return this.path.split('/').pop(); }
  get extension() { const n = this.name; const i = n.lastIndexOf('.'); return i > 0 ? n.slice(i) : ''; }
  get exists() { return !!this.src || files.has(this.path) || !!index[this.path]; }
  get size() { return files.get(this.path)?.data.length ?? index[this.path]?.[0] ?? 0; }
  get modificationTime() { return files.get(this.path)?.mtime ?? null; }
  get parentDirectory() { return new Directory(parentOf(this.path)); }
  get type() { return ''; }
  info() { const f = files.get(this.path); return { exists: this.exists, uri: this.uri, size: this.size, modificationTime: f?.mtime ?? index[this.path]?.[1] ?? null }; }
  create(opts = {}) {
    if (files.has(this.path) && !opts.overwrite) { if (opts.idempotent) return; throw new Error(`File already exists: ${this.uri}`); }
    ensureDirs(parentOf(this.path));
    files.set(this.path, { data: new Uint8Array(), mtime: Date.now() });
    persist(this.path);
  }
  // Round 147: `{ encoding: 'base64' }` is honoured as on phones — it was stored as its text, so a
  // QR code's or a link picture's PNG made here was base64 letters, not a picture.
  write(content, opts) {
    ensureDirs(parentOf(this.path));
    const data = opts?.encoding === 'base64' && typeof content === 'string' ? base64Bytes(content) : bytesOf(content);
    files.set(this.path, { data, mtime: Date.now() }); persist(this.path);
  }
  textSync() { const f = files.get(this.path); if (!f) throw new Error(`File does not exist: ${this.uri}`); return dec.decode(f.data); }
  async text() { await this.loaded(); return this.textSync(); }
  /** A file kept only in IndexedDB comes back into memory. */
  async loaded() {
    if (!files.has(this.path) && index[this.path] && store) {
      const v = (await store.get(this.path)) || (nativeFiles && idb ? await idb.get(this.path) : null);
      if (v?.data && !files.has(this.path)) files.set(this.path, { data: new Uint8Array(v.data), mtime: v.mtime || index[this.path]?.[1] || 0, reread: true });
    }
    useLazy(this.path);
  }
  bytesSync() {
    if (this.src?.startsWith('data:')) return dataUrlBytes(this.src) || new Uint8Array();
    const f = files.get(this.path); if (!f) throw new Error(`File does not exist: ${this.uri}`); return f.data.slice();
  }
  async bytes() {
    if (this.src?.startsWith('blob:')) return new Uint8Array(await (await fetch(this.src)).arrayBuffer());
    await this.loaded(); return this.bytesSync();
  }
  base64Sync() { return b64.from(this.bytesSync()); }
  async base64() { await this.loaded(); return this.base64Sync(); }
  delete() {
    const o = objUrls.get(this.path);
    if (o) { try { URL.revokeObjectURL(o.url.split('#')[0]); } catch { /* gone */ } objUrls.delete(this.path); }
    files.delete(this.path); delete index[this.path]; persist(this.path);
  }
  copy(dest) {
    const to = dest instanceof Directory ? new File(dest, this.name) : new File(dest);
    if (this.src?.startsWith('data:')) { to.write(dataUrlBytes(this.src) || new Uint8Array()); return; }
    if (this.src?.startsWith('blob:')) {
      // Read behind: the file appears a moment later (its uri is right at once).
      to.write(new Uint8Array());
      fetch(this.src).then(r => r.arrayBuffer()).then(b => to.write(new Uint8Array(b))).catch(() => {});
      return;
    }
    to.write(this.bytesSync());
  }
  move(dest) { const to = dest instanceof Directory ? new File(dest, this.name) : new File(dest); to.write(this.bytesSync()); this.delete(); this.path = to.path; }
  open() { if (!files.has(this.path)) this.create(); return new FileHandle(this); }
  readableStream() { const d = this.bytesSync(); return new ReadableStream({ start(c) { c.enqueue(d); c.close(); } }); }
}

export class Directory {
  constructor(...parts) { this.path = toPath(parts); }
  get uri() { return `${ROOT}${this.path.slice(1)}${this.path === '/' ? '' : '/'}`; }
  get name() { return this.path.split('/').pop(); }
  get exists() { return dirs.has(this.path); }
  get parentDirectory() { return new Directory(parentOf(this.path)); }
  // Round 183: files kept only on the disk or in IndexedDB count too (their size is in the index).
  get size() { let n = 0; for (const [p, f] of files) if (p.startsWith(`${this.path}/`)) n += f.data.length; for (const [p, v] of Object.entries(index)) if (!files.has(p) && p.startsWith(`${this.path}/`)) n += v?.[0] || 0; return n; }
  info() { return { exists: this.exists, uri: this.uri, size: this.size }; }
  create(opts = {}) { if (dirs.has(this.path) && !opts.idempotent && !opts.intermediates) return; ensureDirs(this.path); }
  delete() {
    for (const p of new Set([...files.keys(), ...Object.keys(index)])) if (p.startsWith(`${this.path}/`)) { files.delete(p); delete index[p]; persist(p); }
    for (const d of [...dirs]) if (d === this.path || d.startsWith(`${this.path}/`)) dirs.delete(d);
    saveDirs();
  }
  list() {
    const out = new Map();
    const pre = this.path === '/' ? '/' : `${this.path}/`;
    for (const d of dirs) if (d.startsWith(pre) && d !== this.path && !d.slice(pre.length).includes('/')) out.set(d, new Directory(d));
    for (const p of new Set([...files.keys(), ...Object.keys(index)])) if (p.startsWith(pre) && !p.slice(pre.length).includes('/')) out.set(p, new File(p));
    return [...out.values()];
  }
  createFile(name) { const f = new File(this, name); f.create(); return f; }
  createDirectory(name) { const d = new Directory(this, name); d.create(); return d; }
  copy(dest) { for (const p of [...files.keys()]) if (p.startsWith(`${this.path}/`)) new File(dest, this.name, p.slice(this.path.length + 1)).write(files.get(p).data); }
  move(dest) { this.copy(dest); this.delete(); this.path = new Directory(dest, this.name).path; }
}

export const Paths = {
  get document() { return new Directory('/document'); },
  get cache() { return new Directory('/cache'); },
  get bundle() { return new Directory('/bundle'); },
  get availableDiskSpace() { return 0; },
  get totalDiskSpace() { return 0; },
  join: (...parts) => toPath(parts),
  dirname: (p) => parentOf(toPath([p])),
  basename: (p) => toPath([p]).split('/').pop(),
  extname: (p) => { const n = toPath([p]).split('/').pop(); const i = n.lastIndexOf('.'); return i > 0 ? n.slice(i) : ''; },
  info: (uri) => { const p = toPath([uri]); return { exists: files.has(p) || dirs.has(p), isDirectory: dirs.has(p) }; },
};

export default { File, Directory, Paths };
