/**
 * THE WEB APP'S SAVED STATE IN INDEXEDDB (round 77).
 *
 * On the web AsyncStorage is localStorage: about 5 MB for the whole site, shared with the small
 * files the web file system keeps there. A busy account filled it, and from then on every save
 * failed quietly: after a reload the rooms list, which host room is which local room, and how far
 * each room was read all came back OLD. Rooms then opened empty (their messages were in the
 * database under the room's earlier id) and new messages went to rooms nobody looked at.
 *
 * IndexedDB holds as much as the browser allows the site (usually gigabytes). The same three
 * calls as AsyncStorage; a key still in localStorage from an earlier version is read once, moved
 * here and removed there (that frees localStorage for good).
 */
const DB = 'vexyline-state';
const STORE = 'kv';

export function makeWebKV({ indexedDB: idbApi = globalThis.indexedDB, localStorage: ls = (() => { try { return globalThis.localStorage || null; } catch { return null; } })() } = {}) {
  let opened = null;
  const open = () => (opened ||= new Promise((res, rej) => {
    const r = idbApi.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    // Round 99: a browser that gives no IndexedDB (a private window in some browsers) — marked, so
    // the app says "this window forgets on reload" instead of "saved state could not be read".
    r.onerror = () => { opened = null; rej(Object.assign(new Error(String(r.error?.message || r.error || 'indexedDB unavailable')), { unavailable: true })); };
  }));
  const tx = async (mode, fn) => {
    let db;
    try { db = await open(); } catch (e) { throw e.unavailable ? e : Object.assign(e, { unavailable: true }); }
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => res(req?.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  };
  let unloading = false;
  return {
    /**
     * The page is going away: IndexedDB writes finish later than that, so the save made now ALSO goes
     * to localStorage, synchronously (when it fits). The next start takes it from there.
     */
    unloading() { unloading = true; },
    /** Back from the browser's page cache: saves go to IndexedDB only again. */
    resumed() { unloading = false; },
    async getItem(key) {
      // A copy in localStorage is the NEWER one: it was left by a page that went away (or by an
      // earlier version) — every save that reaches IndexedDB removes it.
      let old = null;
      try { old = ls?.getItem(key) ?? null; } catch { old = null; }
      if (old != null) {
        // Round 133: used at once; moved into IndexedDB in the background (WebKit can hold that write
        // ~30 s while the page before still finishes its own) and only then removed from localStorage.
        tx('readwrite', s => s.put(old, key)).then(() => {
          try { if (ls.getItem(key) === old) ls.removeItem(key); } catch { /* */ }
        }).catch(() => {});
        return old;
      }
      const v = await tx('readonly', s => s.get(key));
      return v ?? null;
    },
    async setItem(key, value) {
      if (unloading) { try { ls?.setItem(key, value); } catch { /* full: IndexedDB may still make it */ } }
      await tx('readwrite', s => s.put(value, key));
      if (unloading) return;   // keep the synchronous copy: this write may be cut short
      // A copy left in localStorage would only take space (and look newer at the next start).
      try { if (ls?.getItem(key) != null) ls.removeItem(key); } catch { /* */ }
    },
    async removeItem(key) {
      await tx('readwrite', s => s.delete(key));
      try { ls?.removeItem(key); } catch { /* */ }
    },
  };
}
