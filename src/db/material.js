/**
 * Room material: what models READ and FOUND in a room — pages, Wikipedia
 * articles, search results, and findings they noted — saved the moment it
 * is read, so a stopped or failed reply loses nothing, and the next model in
 * the room (any assistant, any provider) can pick it up.
 *
 * ECONOMY: a turn is told only the LIST (a line per item: kind, title, gist,
 * age). Full text comes back only through open_material, on request.
 *
 * EXPIRY — by what the thing is, and how it's used:
 *   finding  30 days   what a model concluded: the valuable part
 *   wiki     14 days   reference, changes slowly
 *   page      7 days   (2 days for news-like pages: /news/, dated paths)
 *   search    1 day    results go stale fast
 * Every use extends it (from now, by the base life, up to 3× the base from
 * creation); an item cited in an answer is pinned (3× life). Per room at most
 * MAX_PER_ROOM items: past that the least useful go first (not pinned, fewest
 * uses, oldest use).
 */
import { queued, transaction } from './queue';

const DAY = 24 * 3600 * 1000;
// 'entry': a Notebook entry's text as read in this room (the entry itself
// stays in the Notebook; this is so a later turn has what was read).
const BASE = { finding: 30 * DAY, wiki: 14 * DAY, page: 7 * DAY, entry: 7 * DAY, search: DAY };
const MAX_PER_ROOM = 60;
const BG = { label: 'material', background: true };

const newsy = (url) => /\/(news|noticias|novosti|live|breaking)\/|\/20\d\d\/\d{1,2}\/|\/20\d\d-\d\d-\d\d/i.test(String(url || ''));
export const lifeOf = (kind, url) => (kind === 'page' && newsy(url) ? 2 * DAY : BASE[kind] || DAY);

const iso = (ms) => new Date(ms).toISOString();
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const row = (r) => r && ({
  id: r.id, roomId: r.room_id, kind: r.kind, url: r.url, title: r.title, gist: r.gist, body: r.body,
  meta: r.meta ? (() => { try { return JSON.parse(r.meta); } catch { return null; } })() : null,
  assistantId: r.assistant_id, uses: r.uses, pinned: !!r.pinned,
  createdAt: r.created_at, lastUsedAt: r.last_used_at, expiresAt: r.expires_at,
});

/**
 * Save (or refresh) one item. The same page/query/finding in the same room is
 * one row: saving it again counts a use and extends its life.
 */
export function saveMaterial({ roomId, kind, url = null, title = null, gist = null, body = null, meta = null, assistantId = null, now = Date.now() }) {
  if (!roomId || !kind) return Promise.resolve(null);
  const key = url || hash(`${title || ''}|${gist || ''}|${(body || '').slice(0, 200)}`);
  const life = lifeOf(kind, url);
  return transaction(async (db) => {
    const cur = await db.getFirstAsync('SELECT * FROM room_material WHERE room_id = ? AND kind = ? AND key = ?', [roomId, kind, key]);
    if (cur) {
      const cap = Date.parse(cur.created_at) + life * (cur.pinned ? 3 : 3);
      const expires = Math.min(cap, Math.max(Date.parse(cur.expires_at), now + life));
      await db.runAsync(
        `UPDATE room_material SET uses = uses + 1, last_used_at = ?, expires_at = ?,
           title = COALESCE(?, title), gist = COALESCE(?, gist), body = COALESCE(?, body), meta = COALESCE(?, meta)
         WHERE id = ?`,
        [iso(now), iso(expires), title, gist, body ? String(body).slice(0, 60000) : null, meta ? JSON.stringify(meta) : null, cur.id]);
      return cur.id;
    }
    const id = `m${hash(`${roomId}|${kind}|${key}`)}`;
    await db.runAsync(
      `INSERT OR REPLACE INTO room_material (id, room_id, kind, key, url, title, gist, body, meta, assistant_id, uses, pinned, created_at, last_used_at, expires_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,1,0,?,?,?)`,
      [id, roomId, kind, key, url, title, gist ? String(gist).slice(0, 300) : null, body ? String(body).slice(0, 60000) : null,
        meta ? JSON.stringify(meta) : null, assistantId, iso(now), iso(now), iso(now + life)]);
    // Keep the room within its cap: drop the least useful.
    const n = (await db.getFirstAsync('SELECT COUNT(*) n FROM room_material WHERE room_id = ?', [roomId]))?.n || 0;
    if (n > MAX_PER_ROOM) {
      await db.runAsync(
        `DELETE FROM room_material WHERE id IN (
           SELECT id FROM room_material WHERE room_id = ? AND pinned = 0
           ORDER BY uses ASC, last_used_at ASC LIMIT ?)`, [roomId, n - MAX_PER_ROOM]);
    }
    return id;
  }, BG);
}

/** The room's live material, findings first, then most recently used. No bodies. */
export const listMaterial = (roomId, { limit = 12, now = Date.now() } = {}) => queued(async db => (await db.getAllAsync(
  `SELECT id, room_id, kind, url, title, gist, NULL AS body, meta, assistant_id, uses, pinned, created_at, last_used_at, expires_at
   FROM room_material WHERE room_id = ? AND expires_at > ?
   ORDER BY (kind = 'finding') DESC, pinned DESC, last_used_at DESC LIMIT ?`, [roomId, iso(now), limit])).map(row));

/** One item WITH its body (open_material) — counts as a use. */
export async function openMaterial(id, { now = Date.now() } = {}) {
  const r = await queued(async db => row(await db.getFirstAsync('SELECT * FROM room_material WHERE id = ? AND expires_at > ?', [id, iso(now)])));
  if (r) {
    const life = lifeOf(r.kind, r.url);
    const cap = Date.parse(r.createdAt) + life * 3;
    queued(db => db.runAsync('UPDATE room_material SET uses = uses + 1, last_used_at = ?, expires_at = ? WHERE id = ?',
      [iso(now), iso(Math.min(cap, Math.max(Date.parse(r.expiresAt), now + life))), id]), BG).catch(() => {});
  }
  return r;
}

/** Items whose URL an answer cited: pinned (they proved useful). */
export const pinMaterial = (roomId, urls = []) => (urls.length ? queued(db => db.runAsync(
  `UPDATE room_material SET pinned = 1, expires_at = MAX(expires_at, ?) WHERE room_id = ? AND url IN (${urls.map(() => '?').join(',')})`,
  [iso(Date.now() + 14 * DAY), roomId, ...urls]), BG) : Promise.resolve());

export const clearMaterial = (roomId) => queued(db => db.runAsync('DELETE FROM room_material WHERE room_id = ?', [roomId]));

/** Drop what has expired (app start, with the other sweeps). */
export const sweepMaterial = (now = Date.now()) => queued(db => db.runAsync('DELETE FROM room_material WHERE expires_at <= ?', [iso(now)]), BG);

export const materialCount = (roomId) => queued(async db => (await db.getFirstAsync(
  'SELECT COUNT(*) n FROM room_material WHERE room_id = ? AND expires_at > ?', [roomId, iso(Date.now())]))?.n || 0);
