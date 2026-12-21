// Vexyline (round 117, scripts/patch-deps.js copies this into expo-sqlite/web/wa-sqlite/): the
// database for a webview whose browser file system has no synchronous access handles — the desktop
// app on Linux (WebKitGTK: "NotSupportedError: Backend does not support this operation"). SQLite works
// on the file in memory (MemoryVFS); each database file is read from the origin-private file system
// at start, and after every commit (xSync) the changed parts are written back in ONE writable stream —
// the browser applies it when it is closed, so the file on disk is always a whole commit, never half
// of one. Journals stay in memory (a crash before the write keeps the previous commit).
//
// Round 133: and a browser with no origin-private file system at all (older Safari and Firefox, GNOME
// Web, some private windows: "navigator.storage.getDirectory" undefined — the app said "Couldn't open the
// local database" and stopped). There the database is kept in IndexedDB instead: its chunks in one
// object store, each commit written in ONE transaction (all of it or none of it).
import { MemoryVFS } from './MemoryVFS.js';
import * as VFS from './VFS.js';

const DIR = '.vexy-db';
const CHUNK = 65536;
const key = (pathname) => encodeURIComponent(pathname);

/** The origin-private file system (OPFS): one file per database, written with one writable stream. */
class OpfsStore {
  static ok() { return typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function'; }
  async open() {
    const root = await navigator.storage.getDirectory();
    this.dir = await root.getDirectoryHandle(DIR, { create: true });
  }
  async *files() {
    for await (const [name, handle] of this.dir.entries()) {
      if (handle.kind !== 'file') continue;
      yield [decodeURIComponent(name), await (await handle.getFile()).arrayBuffer()];
    }
  }
  async write(pathname, chunks, size, sizeChanged) {
    const handle = await this.dir.getFileHandle(key(pathname), { create: true });
    const w = await handle.createWritable({ keepExistingData: true });
    try {
      for (const c of [...chunks.keys()].sort((a, b) => a - b)) await w.write({ type: 'write', position: c * CHUNK, data: chunks.get(c) });
      if (sizeChanged) await w.truncate(size);
      await w.close();
    } catch (e) {
      try { await w.abort(); } catch { /* gone */ }
      throw e;
    }
  }
  remove(pathname) { return this.dir.removeEntry(key(pathname)); }
}

/** A chunk's record key — the index zero-padded, so keys sort as the chunks do (a range is a run of chunks). */
export const chunkKey = (pathname, c) => `${pathname}\u0000${String(c).padStart(9, '0')}`;

/** IndexedDB (round 133): records { k: "<path>\u0000<chunk>", b } and { k: "<path>", size }. */
class IdbStore {
  static ok() { return typeof indexedDB !== 'undefined'; }
  open() {
    return new Promise((resolve, reject) => {
      const rq = indexedDB.open(DIR, 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore('chunks', { keyPath: 'k' }); };
      rq.onsuccess = () => { this.db = rq.result; resolve(); };
      rq.onerror = () => reject(rq.error);
    });
  }
  all() {
    return new Promise((resolve, reject) => {
      const rq = this.db.transaction('chunks', 'readonly').objectStore('chunks').getAll();
      rq.onsuccess = () => resolve(rq.result || []);
      rq.onerror = () => reject(rq.error);
    });
  }
  async *files() {
    const rows = await this.all();
    const sizes = new Map(rows.filter(r => !r.k.includes('\u0000')).map(r => [r.k, r.size]));
    for (const [pathname, size] of sizes) {
      const data = new Uint8Array(size);
      for (const r of rows) {
        if (!r.k.startsWith(`${pathname}\u0000`)) continue;
        const at = Number(r.k.slice(pathname.length + 1)) * CHUNK;
        if (at < size) data.set(new Uint8Array(r.b).subarray(0, Math.min(r.b.byteLength, size - at)), at);
      }
      yield [pathname, data.buffer];
    }
  }
  write(pathname, chunks, size) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('chunks', 'readwrite');
      const st = tx.objectStore('chunks');
      for (const [c, bytes] of chunks) st.put({ k: chunkKey(pathname, c), b: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
      // Chunks past the end (the file got shorter) go in the same transaction.
      st.delete(IDBKeyRange.bound(chunkKey(pathname, Math.ceil(size / CHUNK)), `${pathname}\u0000\uffff`));
      st.put({ k: pathname, size });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('aborted'));
    });
  }
  remove(pathname) {
    return new Promise((resolve) => {
      const tx = this.db.transaction('chunks', 'readwrite');
      const st = tx.objectStore('chunks');
      st.delete(pathname);
      st.delete(IDBKeyRange.bound(`${pathname}\u0000`, `${pathname}\u0000\uffff`));
      tx.oncomplete = () => resolve(); tx.onerror = () => resolve();
    });
  }
}

/**
 * A commit for the desktop app (round 187, desktop/src-tauri/src/vxdb.rs): u64 size, u32 count, then per
 * changed chunk u64 offset, u32 length, its bytes — little-endian. → an ArrayBuffer (sent, not copied).
 */
export function packCommit(chunks, size) {
  const list = [...chunks.keys()].sort((a, b) => a - b).map(c => [c, chunks.get(c)]);
  const buf = new ArrayBuffer(12 + list.reduce((n, [, b]) => n + 12 + b.byteLength, 0));
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  view.setBigUint64(0, BigInt(size), true);
  view.setUint32(8, list.length, true);
  let at = 12;
  for (const [c, b] of list) {
    view.setBigUint64(at, BigInt(c * CHUNK), true);
    view.setUint32(at + 8, b.byteLength, true);
    bytes.set(b, at + 12);
    at += 12 + b.byteLength;
  }
  return buf;
}

/** A whole file as chunks (a database moving to the disk in one commit). */
export const wholeChunks = (data) => {
  const out = new Map();
  for (let c = 0; c * CHUNK < data.byteLength; c++) out.set(c, new Uint8Array(data, c * CHUNK, Math.min(CHUNK, data.byteLength - c * CHUNK)));
  return out;
};

/** Round 187: kept in the webview's storage once the database is on the disk (never a database). */
const MOVED = '/.vexy-moved-to-disk';

/** A path as a file name the desktop app accepts (letters, digits, `%._-`). */
export const nativeName = (pathname) => encodeURIComponent(pathname).replace(/[!'()*~]/g, ch => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * Round 187 — the DESKTOP app keeps the database on this computer's disk, as it keeps the files since
 * round 181: the webview's own storage holds 1 GiB for the whole app. This worker cannot call the app;
 * the page gave it a MessagePort (scripts/vendor/nativeDbBridge.js) and passes each request on.
 */
export class NativeStore {
  static port = null;   // the page's port, when it sent one (worker.ts, patched by scripts/patch-deps.js)
  static ok() { return !!NativeStore.port; }
  constructor(port = NativeStore.port) {
    this.port = port;
    this.next = 1;
    this.waiting = new Map();
    port.onmessage = ({ data }) => {
      const w = this.waiting.get(data?.id);
      if (!w) return;
      this.waiting.delete(data.id);
      if (data.error != null) w.reject(new Error(data.error)); else w.resolve(data.value);
    };
  }
  ask(op, args = {}, transfer = []) {
    return new Promise((resolve, reject) => {
      const id = this.next++;
      this.waiting.set(id, { resolve, reject });
      this.port.postMessage({ id, op, ...args }, transfer);
    });
  }
  async open() { this.names = await this.ask('list'); }
  async *files() {
    for (const [name] of this.names || []) {
      let pathname = null;
      try { pathname = decodeURIComponent(name); } catch { continue; }
      yield [pathname, await this.ask('read', { name })];
    }
  }
  write(pathname, chunks, size) {
    const body = packCommit(chunks, size);
    return this.ask('write', { name: nativeName(pathname), body }, [body]);
  }
  remove(pathname) { return this.ask('del', { name: nativeName(pathname) }); }
}

/** Where the database is kept here (round 133): the file system when the browser has one, else IndexedDB. */
export const storeKind = () => (OpfsStore.ok() ? 'opfs' : IdbStore.ok() ? 'idb' : null);

/**
 * Round 187: the page hears when a commit could not be written (the disk or the browser's storage is
 * full, the app's folder can't be written): what was done since stays only in memory until a write
 * works again. Every page of the app listens on this channel (src/db/savedState.js).
 */
let status = null;   // made at the first thing to say (an open channel would keep a test's process alive)
const tell = (m) => {
  try {
    if (!status && typeof BroadcastChannel === 'function') { status = new BroadcastChannel('vexy-db-status'); status.unref?.(); }
    status?.postMessage(m);
  } catch { /* no page listening */ }
};

export class PersistedMemoryVFS extends MemoryVFS {
  dir = null;
  dirty = new Map();     // pathname → Set of CHUNK indexes changed since the last write
  sizes = new Map();     // pathname → size written last
  writing = Promise.resolve();
  pending = new Set();   // pathnames with a write waiting in `writing`
  queued = new Map();    // pathname → { chunks: Map(index → bytes of a commit), size }

  static async create(name, module) {
    const vfs = new PersistedMemoryVFS(name, module);
    await vfs.isReady();
    await vfs.load();
    return vfs;
  }

  async load() {
    const kind = storeKind();
    if (NativeStore.ok()) {
      try { return await this.loadNative(kind); } catch (e) {
        // Once the database has moved to the disk, the webview's storage is empty: opening that would
        // show an empty app, and what was done in it would be lost at the next start. Said instead.
        if (await this.movedAlready(kind)) throw new Error(`The database is on this computer's disk and the app could not read it (${e?.message || e})`);
        // Not moved yet (a desktop app older than this page, or the move failed): the webview, as before.
        console.warn('[sqlite] the database stays in the webview this time', e);
      }
    }
    if (!kind) throw new Error('This browser keeps no files for sites (no file system, no IndexedDB)');
    this.store = kind === 'opfs' ? new OpfsStore() : new IdbStore();
    await this.store.open();
    for await (const [pathname, data] of this.store.files()) if (pathname !== MOVED) this.keep(pathname, data);
  }

  async movedAlready(kind) {
    try {
      const old = kind === 'opfs' ? new OpfsStore() : kind === 'idb' ? new IdbStore() : null;
      if (!old) return false;
      await old.open();
      for await (const [pathname] of old.files()) if (pathname === MOVED) return true;
    } catch { /* the webview's storage does not say */ }
    return false;
  }

  keep(pathname, data) {
    this.mapNameToFile.set(pathname, { pathname, flags: VFS.SQLITE_OPEN_MAIN_DB, size: data.byteLength, data, persisted: true });
    this.sizes.set(pathname, data.byteLength);
  }

  /**
   * Round 187, the desktop app: the database from the app's own folder. On the first start after the
   * update it is still in the webview's storage: each file is written to the disk whole (one commit,
   * synced by the app) and only then removed from the webview, so a stop in between finds it in one
   * place or the other. If a move fails half-way, what was written is removed again and this start
   * reads the webview (the next one tries again). A file in both places (a removal that failed): the
   * disk's copy counts, the webview's goes.
   */
  async loadNative(kind) {
    const native = new NativeStore();
    let timer = null;
    await Promise.race([native.open(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('the app did not answer')), 20000); })])
      .finally(() => clearTimeout(timer));
    const files = new Map();
    for await (const [pathname, data] of native.files()) files.set(pathname, data);
    let old = null;
    if (kind) { try { old = kind === 'opfs' ? new OpfsStore() : new IdbStore(); await old.open(); } catch { old = null; } }
    const inWebview = [];
    const wrote = [];
    if (old) {
      try {
        for await (const [pathname, data] of old.files()) {
          if (pathname === MOVED) continue;
          if (!files.has(pathname)) {
            await native.write(pathname, wholeChunks(data), data.byteLength);
            wrote.push(pathname);
            files.set(pathname, data);
          }
          inWebview.push(pathname);
        }
      } catch (e) {
        for (const p of wrote) await native.remove(p).catch(() => {});
        throw e;
      }
    }
    this.store = native;
    for (const [pathname, data] of files) this.keep(pathname, data);
    for (const p of inWebview) await old.remove(p).catch(() => {});
    // A mark in the webview's storage: from now on the database is on the disk (see load()).
    if (old) await old.write(MOVED, new Map([[0, Uint8Array.of(1)]]), 1, true).catch(() => {});
  }

  jOpen(filename, fileId, flags, pOutFlags) {
    const rc = super.jOpen(filename, fileId, flags, pOutFlags);
    const file = this.mapIdToFile.get(fileId);
    if (rc === VFS.SQLITE_OK && file && (flags & VFS.SQLITE_OPEN_MAIN_DB)) file.persisted = true;
    return rc;
  }

  jWrite(fileId, pData, iOffset) {
    const rc = super.jWrite(fileId, pData, iOffset);
    const file = this.mapIdToFile.get(fileId);
    if (file?.persisted) {
      const set = this.dirty.get(file.pathname) || new Set();
      for (let c = Math.floor(iOffset / CHUNK); c <= Math.floor((iOffset + pData.byteLength - 1) / CHUNK); c++) set.add(c);
      this.dirty.set(file.pathname, set);
    }
    return rc;
  }

  jTruncate(fileId, iSize) {
    const rc = super.jTruncate(fileId, iSize);
    const file = this.mapIdToFile.get(fileId);
    if (file?.persisted && !this.dirty.has(file.pathname)) this.dirty.set(file.pathname, new Set());
    return rc;
  }

  jSync(fileId, flags) {
    const file = this.mapIdToFile.get(fileId);
    if (file?.persisted) this.save(file);
    return VFS.SQLITE_OK;
  }

  jDelete(name, syncDir) {
    const pathname = new URL(name, 'file://').pathname;
    const file = this.mapNameToFile.get(pathname);
    const rc = super.jDelete(name, syncDir);
    if (file?.persisted) {
      this.dirty.delete(pathname); this.sizes.delete(pathname);
      this.writing = this.writing.then(() => this.store.remove(pathname)).catch(() => {});
    }
    return rc;
  }

  /**
   * The commit just made: its changed chunks COPIED NOW (xSync is the end of a commit — a moment later
   * the next transaction may already be changing pages), then written back in order. Commits made
   * while a write is going on are merged into the next one (the newest bytes win), so the file on
   * disk always moves from one whole commit to a later one.
   */
  save(file) {
    const chunks = this.dirty.get(file.pathname);
    if (!chunks) return;
    this.dirty.delete(file.pathname);
    const q = this.queued.get(file.pathname) || { chunks: new Map(), size: 0 };
    for (const c of chunks) {
      const at = c * CHUNK;
      if (at >= file.size) { q.chunks.delete(c); continue; }
      q.chunks.set(c, new Uint8Array(file.data, at, Math.min(CHUNK, file.size - at)).slice());
    }
    for (const c of [...q.chunks.keys()]) if (c * CHUNK >= file.size) q.chunks.delete(c);
    q.size = file.size;
    this.queued.set(file.pathname, q);
    if (this.pending.has(file.pathname)) return;
    this.pending.add(file.pathname);
    this.writing = this.writing.then(() => this.flush(file.pathname));
  }

  async flush(pathname) {
    this.pending.delete(pathname);
    const q = this.queued.get(pathname);
    this.queued.delete(pathname);
    if (!q) return;
    try {
      await this.store.write(pathname, q.chunks, q.size, this.sizes.get(pathname) !== q.size);
      this.sizes.set(pathname, q.size);
      if (this.unsaved) { this.unsaved = false; tell({ saved: true }); }
    } catch (e) {
      // Not written: these chunks go with the next commit (unless a newer copy is already waiting).
      const next = this.queued.get(pathname) || { chunks: new Map(), size: q.size };
      for (const [c, b] of q.chunks) if (!next.chunks.has(c)) next.chunks.set(c, b);
      this.queued.set(pathname, next);
      console.warn('[sqlite] could not write the database back', e);
      // Round 187: the person hears it (once, until a write works again) — before, only the console did.
      if (!this.unsaved) { this.unsaved = true; tell({ saved: false, full: /quota|space|full|ENOSPC|os error 28/i.test(`${e?.name} ${e?.message}`), error: String(e?.message || e).slice(0, 200) }); }
    }
  }
}
