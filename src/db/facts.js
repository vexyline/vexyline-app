/**
 * L2: structured facts (framework v2, Parts II and IV).
 *
 * MERGE, in one place (mergeFact):
 *   - same key+scope+owner: higher confidence wins;
 *   - equal confidence, same value: the newer timestamp wins and
 *     confirmations += 1 (that is what promotes a draft to confirmed);
 *   - equal confidence, DIFFERENT value: the newer value is stored and the
 *     row is marked `disputed` (both sides are visible in the history of the
 *     conversation; the fact itself keeps the latest reading);
 *   - lower confidence than what is stored: ignored, but it still counts as a
 *     confirmation when the value matches.
 *
 * LIFECYCLE: draft (conf ≤ 0.4) → confirmed (conf ≥ 0.8 and ≥ 1
 * confirmation) → stale (expires_after days with no new confirmation).
 * `durability`: durable survives, session lasts this app run, transient is
 * dropped by the next sweep. Reads never return stale or transient-expired
 * rows; sweepFacts() marks and deletes them.
 *
 * NOTE: Part IV of the spec was truncated after "Stale (t > expires_after,
 * нет новых подтвержд…", so the thresholds above are this module's reading of
 * it. They are all in this header on purpose — change them here.
 */
import { queued, transaction } from './queue';
import { generateLocalId } from '../utils/guestId';
import { SESSION_ID } from '../services/session';
import { encodeValue, inferFactType } from '../services/context/claudish';

const DRAFT_MAX = 0.4;
const CONFIRMED_MIN = 0.8;
const json = (v) => (v == null ? null : JSON.stringify(v));
const parse = (v) => { if (!v) return null; try { return JSON.parse(v); } catch { return null; } };

export const stateFor = (confidence, confirmations) => {
  if (confidence >= CONFIRMED_MIN && confirmations >= 1) return 'confirmed';
  if (confidence <= DRAFT_MAX) return 'draft';
  return 'candidate';
};

const owner = (f) => ({
  scope: f.scope || 'global',
  assistantId: f.scope === 'assistant' ? (f.assistantId || null) : null,
  roomId: f.scope === 'room' ? (f.roomId || null) : null,
  userId: f.userId || null,
});

const hydrate = (r) => r && ({
  id: r.id,
  key: r.key,
  value: r.value,
  type: r.type,
  unit: r.unit,
  confidence: r.confidence,
  state: r.state,
  confirmations: r.confirmations,
  durability: r.durability,
  expires_after: r.expires_after,
  tags: parse(r.tags) || [],
  source: parse(r.source) || {},
  scope: r.scope,
  assistantId: r.assistant_id,
  roomId: r.room_id,
  userId: r.user_id,
  timestamp: r.updated_at,
  createdAt: r.created_at,
});

/** Insert or merge one fact. → { action: 'inserted'|'confirmed'|'updated'|'disputed'|'ignored', fact } */
export async function mergeFact(incoming) {
  const o = owner(incoming);
  const now = incoming.timestamp || new Date().toISOString();
  // Stored Claudish-encoded (a list is "a,b,c", not JSON), with its type, so
  // a read gives back the same value the writer meant.
  const value = encodeValue(incoming.value);
  const type = incoming.type || inferFactType(incoming.value);
  const conf = Math.max(0, Math.min(1, incoming.confidence ?? 0.5));

  return transaction(async (db) => {
    const row = await db.getFirstAsync(
      `SELECT * FROM context_facts
       WHERE key = ? AND scope = ? AND COALESCE(assistant_id,'') = ? AND COALESCE(room_id,'') = ? AND COALESCE(user_id,'') = ?`,
      [incoming.key, o.scope, o.assistantId || '', o.roomId || '', o.userId || '']);

    if (!row) {
      const id = `fact_${generateLocalId()}`;
      const state = stateFor(conf, 1);
      await db.runAsync(
        `INSERT INTO context_facts
           (id, key, scope, assistant_id, room_id, user_id, value, type, unit, confidence,
            state, confirmations, durability, expires_after, tags, source, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?)`,
        [id, incoming.key, o.scope, o.assistantId, o.roomId, o.userId, value,
          type, incoming.unit || null, conf, state,
          incoming.durability || 'durable', incoming.expires_after ?? null,
          json(incoming.tags || []), json({ session_id: SESSION_ID, ...(incoming.source || {}) }), now, now]);
      return { action: 'inserted', fact: { ...incoming, id, state, confirmations: 1 } };
    }

    const same = row.value === value;
    const higher = conf > row.confidence + 1e-9;
    const lower = conf < row.confidence - 1e-9;

    if (lower && !same) return { action: 'ignored', fact: hydrate(row) };

    const confirmations = row.confirmations + (same ? 1 : 0);
    const nextConf = higher ? conf : row.confidence;
    const disputed = !same && !higher;
    const state = disputed ? 'disputed' : stateFor(nextConf, confirmations);
    await db.runAsync(
      `UPDATE context_facts
       SET value = ?, confidence = ?, confirmations = ?, state = ?, type = COALESCE(?, type),
           unit = COALESCE(?, unit), tags = COALESCE(?, tags), source = ?, updated_at = ?
       WHERE id = ?`,
      [same ? row.value : value, nextConf, confirmations, state,
        type, incoming.unit || null,
        incoming.tags?.length ? json(incoming.tags) : null,
        json({ session_id: SESSION_ID, ...(incoming.source || {}) }), now, row.id]);
    return {
      action: same ? 'confirmed' : disputed ? 'disputed' : 'updated',
      fact: { ...hydrate(row), value: same ? row.value : value, confidence: nextConf, confirmations, state },
    };
  });
}

export const mergeFacts = async (list) => {
  const out = [];
  for (const f of list) out.push(await mergeFact(f));
  return out;
};

/**
 * What an assistant may read: global facts, its own, and this room's.
 * Strongest first; stale and drafts excluded unless asked for.
 */
export function readFacts({ assistantId = null, roomId = null, userId = null, limit = 40, minConfidence = 0.5, includeDrafts = false } = {}) {
  return queued(async (db) => {
    const rows = await db.getAllAsync(
      `SELECT * FROM context_facts
       WHERE state != 'stale'
         AND confidence >= ?
         AND (? OR state != 'draft')
         AND (scope = 'global'
              OR (scope = 'assistant' AND assistant_id = ?)
              OR (scope = 'room' AND room_id = ?))
         AND (user_id IS NULL OR user_id = ?)
       ORDER BY confidence DESC, updated_at DESC
       LIMIT ?`,
      [minConfidence, includeDrafts ? 1 : 0, assistantId, roomId, userId, limit]);
    return rows.map(hydrate);
  });
}

export const factCount = () => queued(async db =>
  (await db.getFirstAsync("SELECT COUNT(*) n FROM context_facts WHERE state != 'stale'"))?.n || 0);

/** Marks expired facts stale and drops transient ones. Runs at boot. */
export function sweepFacts() {
  const now = Date.now();
  return queued(async (db) => {
    await db.runAsync("DELETE FROM context_facts WHERE durability = 'transient'");
    const rows = await db.getAllAsync(
      "SELECT id, updated_at, expires_after FROM context_facts WHERE expires_after IS NOT NULL AND state != 'stale'");
    const stale = rows.filter(r => now - new Date(r.updated_at).getTime() > r.expires_after * 86400000);
    for (const r of stale) await db.runAsync("UPDATE context_facts SET state = 'stale' WHERE id = ?", [r.id]);
    return { stale: stale.length };
  }, { label: 'facts-sweep', background: true });
}

export function deleteFact(id) {
  return queued(db => db.runAsync('DELETE FROM context_facts WHERE id = ?', [id]));
}

// ── Research cache (survives a dropped connection / failed turn) ────────────

const KEY_MAX = 400;
const cacheKey = (roomId, name, args) => `${roomId || 'any'}:${name}:${JSON.stringify(args || {})}`.slice(0, KEY_MAX);
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export function cachedToolResult(roomId, name, args) {
  return queued(async (db) => {
    const row = await db.getFirstAsync('SELECT content, created_at FROM tool_cache WHERE id = ?', [cacheKey(roomId, name, args)]);
    if (!row) return null;
    if (Date.now() - new Date(row.created_at).getTime() > CACHE_TTL_MS) return null;
    return row.content;
  });
}

export function cacheToolResult(roomId, name, args, content) {
  if (!content || content.length > 200000) return Promise.resolve();
  return queued(db => db.runAsync(
    `INSERT INTO tool_cache (id, room_id, name, args, content, created_at) VALUES (?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET content = excluded.content, created_at = excluded.created_at`,
    [cacheKey(roomId, name, args), roomId, name, JSON.stringify(args || {}), content, new Date().toISOString()]));
}

export const sweepToolCache = () => queued(db => db.runAsync(
  'DELETE FROM tool_cache WHERE created_at < ?', [new Date(Date.now() - CACHE_TTL_MS).toISOString()]), { label: 'cache-sweep', background: true });
