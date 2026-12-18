import { DatabaseSync } from 'node:sqlite';
const dbs = new Map();
export const log = [];
const norm = (a) => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a).map(v => (v === undefined ? null : v));
const plain = (r) => (r ? { ...r } : null);
export async function openDatabaseAsync(name) {
  const raw = new DatabaseSync(':memory:');
  const tick = () => new Promise(r => setImmediate(r));   // real async boundaries, like the bridge
  const db = {
    raw,
    async execAsync(sql) { await tick(); raw.exec(sql); },
    async runAsync(sql, ...a) { await tick(); log.push(sql.trim().split(/\s+/).slice(0,3).join(' ')); const r = raw.prepare(sql).run(...norm(a)); return { changes: r.changes, lastInsertRowId: r.lastInsertRowid }; },
    async getFirstAsync(sql, ...a) { await tick(); return plain(raw.prepare(sql).get(...norm(a))); },
    async getAllAsync(sql, ...a) { await tick(); return raw.prepare(sql).all(...norm(a)).map(plain); },
    async withTransactionAsync(fn) {
      await db.execAsync('BEGIN');
      try { await fn(); await db.execAsync('COMMIT'); } catch (e) { await db.execAsync('ROLLBACK'); throw e; }
    },
  };
  dbs.set(name, db);
  return db;
}
export async function deleteDatabaseAsync(name) { if (!dbs.has(name)) throw new Error('nope'); }
