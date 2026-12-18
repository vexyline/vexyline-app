import { queued } from './queue';
import { generateLocalId } from '../utils/guestId';

/**
 * What went into an assistant message, and what it cost.
 *
 * POINTERS, NOT COPIES. A snapshot stores message ids, chunk ids and the ids
 * of the memory entries that were injected — never their text. Resolving them
 * at read time is the whole point: if the user deletes a source, the panel
 * says "deleted" instead of quietly showing a copy of something they removed.
 * The system prompt is the one exception: it is assembled per turn and exists
 * nowhere else, so it is stored verbatim.
 *
 * Written on every assistant turn, including failures — an error snapshot is
 * how the user finds out that the hosted provider refused and the on-device
 * model answered instead.
 *
 * FALLBACKS. When the assigned connection fails and another one answers,
 * the snapshot is a success (error NULL) and `attempts` lists what failed
 * first. A turn where nothing answered has error set and connection_id NULL.
 *
 * Schema: db/migrations.js. Access: db/queue.js (the shared queue), so a
 * delete can never race the write it is meant to undo.
 */

const json = (v) => (v == null ? null : JSON.stringify(v));
const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

export function saveSnapshot(snap) {
  return queued(db => db.runAsync(
    `INSERT OR REPLACE INTO context_snapshots
     (id, message_id, room_id, assistant_id, created_at, connection_id, provider,
      model, strategy, system_prompt, pointers, budget, usage, latency_ms, error,
      job_id, step_id, rules_version, attempts)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      snap.id, snap.messageId ?? null, snap.roomId ?? null, snap.assistantId ?? null,
      snap.createdAt || new Date().toISOString(), snap.connectionId ?? null,
      snap.provider ?? null, snap.model ?? null, snap.strategy ?? null,
      snap.systemPrompt ?? null, json(snap.pointers), json(snap.budget),
      json(snap.usage), snap.latencyMs ?? null, snap.error ?? null,
      snap.jobId ?? null, snap.stepId ?? null, snap.rulesVersion ?? null,
      snap.attempts?.length ? json(snap.attempts) : null,
    ],
  ));
}

const hydrate = (r) => r && ({
  id: r.id,
  messageId: r.message_id,
  roomId: r.room_id,
  assistantId: r.assistant_id,
  createdAt: r.created_at,
  connectionId: r.connection_id,
  provider: r.provider,
  model: r.model,
  strategy: r.strategy,
  systemPrompt: r.system_prompt,
  pointers: parse(r.pointers),
  budget: parse(r.budget),
  usage: parse(r.usage),
  latencyMs: r.latency_ms,
  error: r.error,
  jobId: r.job_id,
  stepId: r.step_id,
  rulesVersion: r.rules_version ?? null,
  attempts: parse(r.attempts) || [],
});

export function snapshotForMessage(messageId) {
  return queued(async (db) => hydrate(await db.getFirstAsync(
    `SELECT * FROM context_snapshots
     WHERE message_id = ? ORDER BY created_at DESC LIMIT 1`, [messageId])));
}

/**
 * Resolve a snapshot's pointers against what still exists. Anything missing
 * comes back as { missing: true } rather than being dropped, so the panel can
 * show that context was there and is now gone.
 */
export function resolvePointers(pointers) {
  const p = pointers || {};
  const msgIds = [...(p.verbatimMessageIds || []), ...(p.summarizedMessageIds || [])];
  const memIds = p.memoryIds || [];
  const chunkIds = p.chunkIds || [];
  const marks = (a) => a.map(() => '?').join(',');
  const summarized = new Set(p.summarizedMessageIds || []);

  return queued(async (db) => {
    const [msgs, mem, chunks] = await Promise.all([
      msgIds.length ? db.getAllAsync(
        `SELECT id, display_name, role, original_text FROM messages WHERE id IN (${marks(msgIds)})`, msgIds) : [],
      memIds.length ? db.getAllAsync(
        `SELECT id, text, track FROM assistant_memory WHERE id IN (${marks(memIds)})`, memIds) : [],
      chunkIds.length ? db.getAllAsync(
        `SELECT c.id, NULL AS page, c.heading, c.document_id, COALESCE(d.title, c.title) AS title,
                substr(c.text, 1, 400) AS preview
         FROM rag_chunks c LEFT JOIN rag_documents d ON d.id = c.document_id
         WHERE c.id IN (${marks(chunkIds)})`, chunkIds) : [],
    ]);
    const m = new Map(msgs.map(r => [r.id, r]));
    const me = new Map(mem.map(r => [r.id, r]));
    const ch = new Map(chunks.map(r => [r.id, r]));
    return {
      messages: msgIds.map(id => (m.has(id)
        ? {
            id,
            displayName: m.get(id).display_name,
            role: m.get(id).role,
            text: m.get(id).original_text,
            summarized: summarized.has(id),
          }
        : { id, missing: true, summarized: summarized.has(id) })),
      memory: memIds.map(id => me.get(id) || { id, missing: true }),
      chunks: chunkIds.map(id => (ch.has(id)
        ? {
            id,
            page: ch.get(id).page,
            documentId: ch.get(id).document_id,
            title: ch.get(id).title,
            heading: ch.get(id).heading,
            preview: ch.get(id).preview,
          }
        : { id, missing: true })),
    };
  });
}

/**
 * Per-room usage, grouped the way RoomInfoSheet shows it: one line per model
 * that actually answered in this conversation.
 */
export function roomStats(roomId) {
  return queued(async (db) => {
    const rows = await db.getAllAsync(
      `SELECT provider, model, assistant_id,
              COUNT(*) AS turns,
              SUM(COALESCE(json_extract(usage, '$.promptTokens'), 0))     AS tokens_in,
              SUM(COALESCE(json_extract(usage, '$.completionTokens'), 0)) AS tokens_out,
              SUM(COALESCE(json_extract(usage, '$.estimated'), 0))        AS estimated,
              AVG(latency_ms) AS latency,
              MAX(created_at) AS last_at
       FROM context_snapshots WHERE room_id = ?
       GROUP BY provider, model, assistant_id
       ORDER BY turns DESC`, [roomId]);
    return rows.map(r => ({
      provider: r.provider,
      model: r.model,
      assistantId: r.assistant_id,
      turns: r.turns,
      tokensIn: r.tokens_in || 0,
      tokensOut: r.tokens_out || 0,
      estimated: !!r.estimated,
      latencyMs: Math.round(r.latency || 0),
      lastAt: r.last_at,
    }));
  });
}

// ── Assistant memory ────────────────────────────────────────────────────────
/**
 * Short, durable, user-visible facts an assistant keeps about the user, in
 * the categories (`track`) its blueprint declares, per user.
 */
export function listMemory(assistantId, { userId } = {}) {
  return queued(db => db.getAllAsync(
    `SELECT id, text, track, user_id, source_message_id, pinned, created_at, updated_at
     FROM assistant_memory
     WHERE assistant_id = ? ${userId ? 'AND (user_id IS NULL OR user_id = ?)' : ''}
     ORDER BY created_at DESC`,
    userId ? [assistantId, userId] : [assistantId]));
}

/**
 * `sourceMessageId` is the reply after which the note was written. It is what
 * lets a conversation show "Noted" under the right message, and the notes
 * screen jump back to where a note came from. Resolves with the new id.
 */
export async function addMemory({ assistantId, userId = null, track = null, text, sourceMessageId = null }) {
  const now = new Date().toISOString();
  const id = `mem_${generateLocalId()}`;
  await queued(db => db.runAsync(
    `INSERT INTO assistant_memory
       (id, assistant_id, user_id, track, text, source_message_id, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [id, assistantId, userId, track, text, sourceMessageId, now, now]));
  return id;
}

/**
 * An update by the memory writer moves the note's source to the message that
 * changed it; an edit by the user (no sourceMessageId) keeps the old source.
 */
export function updateMemory(id, { text, track, sourceMessageId = null }) {
  return queued(db => db.runAsync(
    `UPDATE assistant_memory
     SET text = COALESCE(?, text), track = COALESCE(?, track),
         source_message_id = COALESCE(?, source_message_id), updated_at = ?
     WHERE id = ?`,
    [text ?? null, track ?? null, sourceMessageId, new Date().toISOString(), id]));
}

/** Notes whose latest source is one of these messages (the "Noted" chips). */
export function memoryForMessages(messageIds = []) {
  if (!messageIds.length) return Promise.resolve([]);
  return queued(db => db.getAllAsync(
    `SELECT id, assistant_id, text, track, source_message_id, created_at, updated_at
     FROM assistant_memory WHERE source_message_id IN (${messageIds.map(() => '?').join(',')})`,
    messageIds));
}

/** One row per assistant that keeps notes: count and last change. For the Notebook. */
export function memoryCounts() {
  return queued(db => db.getAllAsync(
    `SELECT assistant_id, COUNT(*) AS n, MAX(updated_at) AS last_at
     FROM assistant_memory GROUP BY assistant_id ORDER BY last_at DESC`));
}

export function deleteMemory(id) {
  return queued(db => db.runAsync('DELETE FROM assistant_memory WHERE id = ?', [id]));
}

export function forgetAssistant(assistantId) {
  return queued(db => db.runAsync(
    'DELETE FROM assistant_memory WHERE assistant_id = ?', [assistantId]));
}

/**
 * Provenance for an artifact: the snapshot of the message it came from.
 * Audio artifacts describe their SOURCE message, which is what the user
 * wants to know.
 */
export function snapshotForArtifact(artifact) {
  if (!artifact?.messageId) return Promise.resolve(null);
  return snapshotForMessage(artifact.messageId);
}

export function snapshotsForJob(jobId) {
  return queued(async (db) => (await db.getAllAsync(
    'SELECT * FROM context_snapshots WHERE job_id = ? ORDER BY created_at', [jobId],
  )).map(hydrate));
}


/**
 * The last replies' STEPS in a room (from their records): what tools ran,
 * with what, and what they found — for the next reply to know what was done
 * (injectors/previousWork). Newest first.
 */
export function recentWork(roomId, { limit = 2 } = {}) {
  return queued(async (db) => {
    const rows = await db.getAllAsync(
      `SELECT message_id, created_at, pointers FROM context_snapshots
       WHERE room_id = ? ORDER BY created_at DESC LIMIT ?`, [roomId, limit]);
    return rows.map((r) => {
      let p = null;
      try { p = JSON.parse(r.pointers || 'null'); } catch { p = null; }
      const steps = (p?.trace || []).filter(t => t.kind === 'tool' && t.name !== 'tool_help' && t.name !== 'need_tools');
      return { messageId: r.message_id, at: r.created_at, steps };
    }).filter(w => w.steps.length);
  });
}
