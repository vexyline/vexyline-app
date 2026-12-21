/**
 * The one SQLite connection. Opens it, migrates it, hands it out.
 *
 * Schema lives in ./migrations.js and nowhere else. Access goes through
 * ./queue.js and nowhere else — do not call getDB() from a feature module to
 * run statements directly; it bypasses the serialisation rule described there.
 * getDB() is exported for queue.js and for boot code that only awaits
 * readiness.
 *
 * FILE NAME. The pre-release database was `app.db` with a v6 ladder that
 * disagreed with the runtime column patches. The squashed baseline lives in a
 * new file so a development install starts clean; the old file is deleted
 * after the new one is up. Renaming the file again is NOT a migration
 * strategy once the app has users — from then on, append to the ladder.
 */
import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';
import { watchSaved } from './savedState';

const DB_NAME = 'vexyline.db';
const LEGACY_NAMES = ['app.db'];

let _db = null;
let _ready = null;
export let dbReady = false;

async function dropLegacyFiles() {
  for (const name of LEGACY_NAMES) {
    try { await SQLite.deleteDatabaseAsync(name); } catch { /* not there, or never was */ }
  }
}

/**
 * On the web the database file can be held for a moment by the page that is going away (a reload),
 * or for good by another tab with the app open: the browser then refuses a second handle
 * (NoModificationAllowedError). Wait and try again for a few seconds before giving up. Pure-ish —
 * `open` and `sleep` are passed in for the test.
 */
export async function openWithRetry(open, { tries = 8, sleep = (ms) => new Promise(r => setTimeout(r, ms)) } = {}) {
  for (let i = 0; ; i++) {
    try { return await open(); } catch (e) {
      const busy = /NoModificationAllowed|Access Handles cannot be created|another open Access Handle|Invalid VFS state/i.test(`${e?.name} ${e?.message}`);
      if (!busy || i >= tries - 1) {
        if (busy) throw Object.assign(new Error('Vexyline is open in another tab or window. Close it there, then reload this one.'), { code: 'db_busy', cause: e });
        throw e;
      }
      await sleep(Math.min(250 * 2 ** i, 2000));
    }
  }
}

/**
 * Whether this tab may open the database at all (round 73, web): App.js sets it to the tab lock's
 * answer before anything opens it, so no code path opens it in a tab that does not have the app.
 */
let gate = Promise.resolve(true);
export function gateDB(p) { gate = p; }

/** Close the database (round 73: a tab hands the app to another one). */
export async function closeDB() {
  const db = _db;
  _db = null; _ready = null; dbReady = false;
  if (db) await db.closeAsync();
}

export function initDB() {
  if (_ready) return _ready;
  _ready = (async () => {
    if (!(await gate)) throw Object.assign(new Error('open in another tab'), { code: 'other_tab' });
    const db = await openWithRetry(() => SQLite.openDatabaseAsync(DB_NAME));
    // WAL + NORMAL: fast, safe commits. temp_store in memory, an 8 MB page
    // cache (the default is ~2 MB) and memory-mapped reads: queries on the
    // message, index and map tables read far less from disk.
    await db.execAsync(`PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
      PRAGMA temp_store = MEMORY; PRAGMA cache_size = -8000; PRAGMA mmap_size = 67108864;`);
    await runMigrations(db);
    _db = db;
    dbReady = true;
    dropLegacyFiles();   // fire and forget; never blocks startup
    watchSaved();        // round 187: the web's database could not be written back — the person hears it
    // Keep the query planner's statistics current as tables grow (cheap; it
    // only analyses what changed a lot). After startup, off the critical path.
    setTimeout(() => { db.execAsync('PRAGMA optimize;').catch(() => {}); }, 15000);
    return db;
  })().catch((e) => {
    // Don't cache the failure: otherwise every later getDB() rejects until restart.
    _ready = null;
    throw e;
  });
  return _ready;
}

export async function getDB() {
  return _db || initDB();
}
