/**
 * The storage redux-persist writes the app's state into — AsyncStorage with
 * three guards, because ONE row holds rooms, the Notebook list, settings…
 *
 *   1. A row that cannot be READ (Android: "Row too big to fit into
 *      CursorWindow", a corrupted row after a crash) used to come back as
 *      "nothing saved": the app started EMPTY and its next save overwrote the
 *      real data (round 30 B1 — rooms and Notebook empty after a crash, while
 *      the database still had everything). Now: the last good copy
 *      (`<key>.bak`) is read instead, and while neither can be read, saving
 *      that key is PAUSED — the stored data is never replaced by an empty
 *      start.
 *   2. A save larger than MAX_BYTES is refused (the previous one stays):
 *      Android can store a row it cannot read back.
 *   3. A good copy is kept (`<key>.bak`), at most every BACKUP_MS.
 *
 * What happened is in `storageHealth()` (Settings → Diagnostics shows it).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { makeWebKV } from './webKV';

/** In a browser (round 77): IndexedDB, not localStorage (≈5 MB for the whole site — it filled up). */
const IN_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined' && typeof indexedDB !== 'undefined';

export const MAX_BYTES = IN_BROWSER ? 64_000_000 : 1_800_000;          // Android's CursorWindow is 2 MB
const BACKUP_MS = 10 * 60 * 1000;

const health = { readFailed: [], usedBackup: [], paused: [], refused: [], lastSize: {}, lastBackupAt: {}, unavailable: false };
const paused = new Set();
const listeners = new Set();
const changed = () => listeners.forEach(l => { try { l(health); } catch { /* */ } });

export const storageHealth = () => health;
export function onStorageHealth(l) { listeners.add(l); return () => listeners.delete(l); }

/** UTF-8 size without allocating (AsyncStorage stores UTF-8). */
export function utf8Bytes(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xD800 && c <= 0xDBFF) ? (i++, 4) : 3;
  }
  return n;
}

const parses = (v) => { try { JSON.parse(v); return true; } catch { return false; } };

/**
 * How long a start waits for the saved state (round 133). WebKit (the Linux desktop app, Safari) can hold
 * a read for ~30 s while the page before it still has a write open; redux-persist's own 5-second limit
 * then started the app EMPTY and saved that over everything (signed out, rooms gone). Its limit is off
 * (store/index.js `timeout: 0`); this one waits long enough, and if it still runs out, the app starts
 * without overwriting what is stored (paused, like an unreadable copy).
 */
export const READ_WAIT_MS = 60_000;
const slowRead = (p, ms) => (ms > 0 ? Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('slow'), { slow: true })), ms))]) : p);

export function makeSafeStorage(base = IN_BROWSER ? makeWebKV() : AsyncStorage, { now = () => Date.now(), max = MAX_BYTES, wait = READ_WAIT_MS } = {}) {
  return {
    /** The web page is going away (round 77): the next save is also written synchronously. */
    unloading: () => base.unloading?.(),
    resumed: () => base.resumed?.(),
    async getItem(key) {
      let v = null;
      let failed = false;
      try { v = await slowRead(base.getItem(key), wait); } catch (e) {
        // Round 99: the browser keeps NO storage for this window (a private window): nothing was
        // saved here, so there is nothing to protect — start fresh, say it calmly, no pause.
        if (e?.unavailable) { if (!health.unavailable) { health.unavailable = true; changed(); } return null; }
        failed = true; health.readFailed.push({ key, error: e?.slow ? 'not read in time' : String(e?.message || e).slice(0, 200) });
        // Not read in time: what is stored is still there — never overwritten by a fresh start.
        if (e?.slow) { paused.add(key); health.paused.push(key); changed(); return null; }
      }
      if (v != null && !parses(v)) { failed = true; health.readFailed.push({ key, error: 'not JSON (cut short?)' }); v = null; }
      if (!failed) return v;
      // The last good copy.
      try {
        const b = await base.getItem(`${key}.bak`);
        if (b != null && parses(b)) { health.usedBackup.push(key); changed(); return b; }
      } catch { /* none readable */ }
      // Nothing readable: start, but do not overwrite what is stored.
      paused.add(key); health.paused.push(key); changed();
      return null;
    },
    async setItem(key, value) {
      if (paused.has(key)) return;
      const size = utf8Bytes(value);
      health.lastSize[key] = size;
      if (size > max) {
        if (!health.refused.some(r => r.key === key)) { health.refused.push({ key, size }); changed(); }
        console.warn(`[storage] not saving ${key}: ${Math.round(size / 1024)} KB is more than Android can read back`);
        return;
      }
      try { await base.setItem(key, value); } catch (e) { if (e?.unavailable) return; throw e; }
      const last = health.lastBackupAt[key] || 0;
      if (now() - last > BACKUP_MS) {
        health.lastBackupAt[key] = now();
        base.setItem(`${key}.bak`, value).catch(() => {});
      }
    },
    removeItem: (key) => base.removeItem(key),
  };
}

export const safeStorage = makeSafeStorage();

/**
 * How the saved state is written (round 190). redux-persist writes each part (auth, ui, rooms…) on its own,
 * and a part that JSON could not write — a loop, a BigInt, a page element that got into the state — was
 * left OUT of the saved state without a word: at the next start that part came back empty (signed out,
 * settings gone). Now it is written without what cannot be written (a loop is cut where it repeats, a
 * BigInt becomes text, functions and page elements are left out), and Diagnostics says which part it was.
 */
export function safeSerialize(x) {
  try { return JSON.stringify(x); } catch (e) {
    const ancestors = [];
    const out = JSON.stringify(x, function keep(key, value) {
      if (typeof value === 'bigint') return String(value);
      if (typeof value === 'function' || typeof value === 'symbol') return undefined;
      if (typeof value !== 'object' || value === null) return value;
      if (typeof Node !== 'undefined' && value instanceof Node) return undefined;
      while (ancestors.length && ancestors[ancestors.length - 1] !== this) ancestors.pop();
      if (ancestors.includes(value)) return undefined;
      ancestors.push(value);
      return value;
    });
    if (!health.serializeFixed) health.serializeFixed = [];
    const what = String(e?.message || e).slice(0, 160);
    if (!health.serializeFixed.includes(what)) { health.serializeFixed.push(what); console.warn('[storage] a part of the state could not be written as it was:', what); changed(); }
    return out;
  }
}
