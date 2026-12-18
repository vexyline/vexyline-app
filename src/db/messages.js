// db/messages.js
import { queued, transaction } from './queue';

export const PAGE = 40;

const parseJSON = (v) => { if (!v) return null; try { return JSON.parse(v); } catch { return null; } };

// Every statement goes through the shared queue (db/queue.js): a read never
// sees the disk from before a write issued first (messageStore fires writes
// without awaiting them), and nothing lands inside another call's transaction.

// The store may hold a message by its client id until the server echo arrives.
// This resolves either kind of id to the stored row's id.
const ROW_ID = '(SELECT id FROM messages WHERE id = ? OR client_id = ? LIMIT 1)';
const rowIdArgs = id => [id, id, id];   // for COALESCE(ROW_ID, ?)

const escapeLike = s => s.replace(/[\\%_]/g, c => `\\${c}`);

const parseAudio = (raw) => {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }   // one bad row mustn't fail the page
};

/** The message fields kept in `meta` (round 57). */
export const META_KEYS = ['assistantId', 'hostInfo', 'hostStyle', 'answeredOn', 'postedFrom', 'selfAnswer', 'continues', 'continuedIn', 'transcript', 'visitor'];
export function metaOf(m) {
  const o = {};
  for (const k of META_KEYS) if (m?.[k] !== undefined && m[k] !== null) o[k] = m[k];
  return Object.keys(o).length ? o : null;
}

const hydrate = (row, translations) => ({
  ...(parseJSON(row.meta) || {}),
  id: row.id,
  clientMessageId: row.client_id,
  roomId: row.room_id,
  userId: row.user_id,
  displayName: row.display_name,
  role: row.role,
  originalText: row.original_text,
  sourceLang: row.source_lang,
  viewLang: row.view_lang,
  audio: parseAudio(row.audio),
  createdAt: row.created_at,
  editedAt: row.edited_at,
  seq: row.seq,
  artifactId: row.artifact_id ?? null,
  artifactIds: parseJSON(row.artifact_ids),
  status: row.status ?? null,
  notice: row.notice ?? null,
  attachments: parseJSON(row.attachments),
  // Not a column: a forward is an entry card plus its marker text
  // (features/notebook/forward.js), recognised on the way back in.
  forwarded: /^↪ Forwarded/.test(row.original_text || '')
    && (parseJSON(row.attachments) || []).some(a => a?.type === 'artifact'),
  steps: parseJSON(row.steps),
  // Kept for assistants too (round 48): a server's assistant has no contact here to take its colour from.
  avatarColor: row.avatar_color ?? null,
  translations: translations || {},
});

async function attachTranslations(db, rows) {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const marks = ids.map(() => '?').join(',');
  const tr = await db.getAllAsync(
    `SELECT message_id, lang, text, engine FROM translations WHERE message_id IN (${marks})`, ids
  );
  const byId = new Map();
  const engines = new Map();
  for (const t of tr) {
    let m = byId.get(t.message_id);
    if (!m) { m = {}; byId.set(t.message_id, m); }
    m[t.lang] = t.text;
    if (t.engine) { const e = engines.get(t.message_id) || {}; e[t.lang] = t.engine; engines.set(t.message_id, e); }
  }
  return rows.map(r => ({ ...hydrate(r, byId.get(r.id)), translationEngines: engines.get(r.id) || null }));
}

/**
 * Newest first, matching the inverted FlatList. `before` is the oldest loaded
 * message; paging on (seq, id) instead of seq alone never skips a message
 * that shares its seq.
 */
export function listMessages(roomId, { before = null, limit = PAGE } = {}) {
  return queued(async (db) => {
    const rows = before
      ? await db.getAllAsync(
          `SELECT * FROM messages WHERE room_id = ? AND (seq, id) < (?, ?)
           ORDER BY seq DESC, id DESC LIMIT ?`,
          [roomId, before.seq, before.id, limit])
      : await db.getAllAsync(
          'SELECT * FROM messages WHERE room_id = ? ORDER BY seq DESC, id DESC LIMIT ?',
          [roomId, limit]);
    return attachTranslations(db, rows);
  });
}

/**
 * Every message from the newest down to (and including) `messageId`, in one
 * read — opening a room AT an old message (from Jobs, a search hit) used to
 * page down 30 at a time, one read after another. Capped.
 */
export function listMessagesDownTo(roomId, messageId, { cap = 2000 } = {}) {
  return queued(async (db) => {
    const target = await db.getFirstAsync('SELECT seq FROM messages WHERE id = ? AND room_id = ?', [messageId, roomId]);
    if (!target) return null;
    const rows = await db.getAllAsync(
      'SELECT * FROM messages WHERE room_id = ? AND seq >= ? ORDER BY seq DESC, id DESC LIMIT ?',
      [roomId, target.seq, cap]);
    return attachTranslations(db, rows);
  });
}

/**
 * Upsert. INSERT OR REPLACE deleted and re-inserted the row, so a re-delivered
 * or echoed message got a new position, and a server copy without audio wiped
 * the audio generated locally. An existing row keeps its seq, created_at,
 * role and audio.
 */
export function insertMessage(m) {
  const seq = m.seq ?? Date.now();
  return queued(async (db) => {
await db.runAsync(
  `INSERT INTO messages
   (id, client_id, room_id, user_id, display_name, role, original_text,
    source_lang, view_lang, audio, avatar_color, created_at, edited_at, seq, attachments,
    steps, artifact_ids, meta)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET
     client_id     = COALESCE(excluded.client_id, messages.client_id),
     user_id       = COALESCE(excluded.user_id, messages.user_id),
     display_name  = COALESCE(excluded.display_name, messages.display_name),
     original_text = excluded.original_text,
     source_lang   = COALESCE(excluded.source_lang, messages.source_lang),
     view_lang     = COALESCE(excluded.view_lang, messages.view_lang),
     audio         = COALESCE(excluded.audio, messages.audio),
     avatar_color  = COALESCE(excluded.avatar_color, messages.avatar_color),
     edited_at     = COALESCE(excluded.edited_at, messages.edited_at),
     attachments   = COALESCE(excluded.attachments, messages.attachments),
     steps         = COALESCE(excluded.steps, messages.steps),
     artifact_ids  = COALESCE(excluded.artifact_ids, messages.artifact_ids),
     meta          = COALESCE(excluded.meta, messages.meta)`,
  [m.id, m.clientMessageId ?? null, m.roomId, m.userId ?? null, m.displayName ?? null,
   m.role ?? 'user', m.originalText ?? '', m.sourceLang ?? null, m.viewLang ?? null,
   m.audio ? JSON.stringify(m.audio) : null,
   m.avatarColor ?? null,
   m.createdAt ?? new Date().toISOString(), m.editedAt ?? null, seq,
   m.attachments?.length ? JSON.stringify(m.attachments) : null,
   m.steps?.length ? JSON.stringify(m.steps) : null,
   m.artifactIds?.length ? JSON.stringify(m.artifactIds) : null,
   metaOf(m) ? JSON.stringify(metaOf(m)) : null]
);
    return { ...m, seq };
  });
}

/**
 * Server echo of an optimistic message. The local row takes the server id in
 * place, so it keeps its position and its translations.
 */
export function adoptClientMessage(clientId, serverId) {
  return transaction(async (db) => {
    await db.runAsync(
      `UPDATE OR REPLACE translations SET message_id = ?
       WHERE message_id IN (SELECT id FROM messages WHERE client_id = ? AND id <> ?)`,
      [serverId, clientId, serverId]);
    // IGNORE: if the server row already exists, the local copy is deleted below instead.
    await db.runAsync(
      'UPDATE OR IGNORE messages SET id = ? WHERE client_id = ? AND id <> ?',
      [serverId, clientId, serverId]);
    await db.runAsync(
      'DELETE FROM messages WHERE client_id = ? AND id <> ?', [clientId, serverId]);
  });
}

const HAS_TEXT = "TRIM(COALESCE(original_text, '')) <> ''";
// Something to show on a room card (round 58): text, a voice message, photos or entries.
const SHOWABLE = `(${HAS_TEXT} OR attachments IS NOT NULL OR artifact_id IS NOT NULL OR artifact_ids IS NOT NULL)`;
const PREVIEW_COLS = 'id, room_id, original_text, created_at, audio, attachments, artifact_id, artifact_ids';

/** One row per room: its newest message with text. Deterministic even on seq ties. */
export function latestMessagePerRoom() {
  return queued(db => db.getAllAsync(`
    SELECT ${PREVIEW_COLS.split(', ').map(c => `m.${c}`).join(', ')}
    FROM (SELECT DISTINCT room_id FROM messages) r
    JOIN messages m ON m.id = (
      SELECT id FROM messages WHERE room_id = r.room_id AND ${SHOWABLE}
      ORDER BY seq DESC, id DESC LIMIT 1
    )`));
}

/** The message an entry came from, when the entry does not say (a photo sent, a document a reply wrote). → id | null */
export function messageForArtifact(roomId, artifactId) {
  const like = `%"${String(artifactId).replace(/[%_"]/g, '')}"%`;
  return queued(db => db.getFirstAsync(
    `SELECT id FROM messages WHERE room_id = ? AND (artifact_id = ? OR artifact_ids LIKE ? OR attachments LIKE ?)
     ORDER BY seq DESC LIMIT 1`, [roomId, artifactId, like, like]))
    .then(r => r?.id || null).catch(() => null);
}

/**
 * Unread in a room (round 56): messages with text after `since`, not written by me — people's and
 * assistants'. meIds: my user / guest ids.
 */
export function unreadCount(roomId, since, meIds = []) {
  const mine = meIds.filter(Boolean);
  const notMine = mine.length ? `AND NOT (role = 'user' AND user_id IN (${mine.map(() => '?').join(',')}))` : '';
  return queued(db => db.getFirstAsync(
    `SELECT COUNT(*) AS n FROM messages WHERE room_id = ? AND created_at > ? AND ${HAS_TEXT} ${notMine}`,
    [roomId, since || '', ...mine]))
    .then(r => Number(r?.n) || 0).catch(() => 0);
}

/** Which rooms have any message stored here (round 77: a synced room with none is read again). */
export function roomsWithMessages() {
  return queued(async db => new Set((await db.getAllAsync('SELECT DISTINCT room_id FROM messages')).map(r => r.room_id)));
}

export function latestMessage(roomId) {
  return queued(db => db.getFirstAsync(
    `SELECT ${PREVIEW_COLS} FROM messages
     WHERE room_id = ? AND ${SHOWABLE} ORDER BY seq DESC, id DESC LIMIT 1`, [roomId]));
}

const COLS = {
  originalText: 'original_text', sourceLang: 'source_lang', viewLang: 'view_lang',
  editedAt: 'edited_at', displayName: 'display_name', artifactId: 'artifact_id',
  status: 'status', notice: 'notice', attachments: 'attachments',
};

/**
 * Patches to one message WAITING in the queue are merged (round 53): a long reply patched its
 * text, steps and activity many times a second; when SQLite fell behind, each waiting UPDATE
 * held its own copy of the whole growing text and steps — memory grew with every step of a long
 * chain and the queue made the app lag. Now one waiting UPDATE per message carries the newest
 * values; it runs where the first one was queued (reads after it see the newest — never older).
 */
const waitingPatch = new Map();   // id -> merged patch not yet written

export function patchMessage(id, patch) {
  const w = waitingPatch.get(id);
  if (w) { Object.assign(w.patch, patch); return w.done; }
  const entry = { patch: { ...patch }, done: null };
  waitingPatch.set(id, entry);
  entry.done = queued((db) => {
    waitingPatch.delete(id);
    const sets = [], args = [];
    for (const [k, v] of Object.entries(entry.patch)) {
      if (k === 'audio') { sets.push('audio = ?'); args.push(v ? JSON.stringify(v) : null); continue; }
      if (k === 'attachments') { sets.push('attachments = ?'); args.push(v?.length ? JSON.stringify(v) : null); continue; }
      if (k === 'steps') { sets.push('steps = ?'); args.push(v?.length ? JSON.stringify(v) : null); continue; }
      if (k === 'artifactIds') { sets.push('artifact_ids = ?'); args.push(v?.length ? JSON.stringify(v) : null); continue; }
      if (COLS[k]) { sets.push(`${COLS[k]} = ?`); args.push(v); }
    }
    // Round 57: the other facts merge into `meta` (null removes one).
    const meta = {};
    for (const k of META_KEYS) if (k in entry.patch) meta[k] = entry.patch[k] === undefined ? null : entry.patch[k];
    if (Object.keys(meta).length) { sets.push("meta = json_patch(COALESCE(meta, '{}'), ?)"); args.push(JSON.stringify(meta)); }
    if (!sets.length) return Promise.resolve();
    return db.runAsync(`UPDATE messages SET ${sets.join(', ')} WHERE id = ? OR client_id = ?`, [...args, id, id]);
  }, { label: 'patch' });
  return entry.done;
}

export function saveTranslation(messageId, lang, text, engine = null) {
  return queued(db => db.runAsync(
    `INSERT OR REPLACE INTO translations (message_id, lang, text, engine)
     VALUES (COALESCE(${ROW_ID}, ?), ?, ?, ?)`,
    [...rowIdArgs(messageId), lang, text, engine]));
}

export function hasTranslation(messageId, lang) {
  return queued(async (db) => {
    const row = await db.getFirstAsync(
      `SELECT 1 AS ok FROM translations WHERE message_id = COALESCE(${ROW_ID}, ?) AND lang = ?`,
      [...rowIdArgs(messageId), lang]);
    return !!row;
  });
}

export function dropTranslation(messageId, lang) {
  return queued(db => db.runAsync(
    `DELETE FROM translations WHERE message_id = COALESCE(${ROW_ID}, ?) AND lang = ?`,
    [...rowIdArgs(messageId), lang]));
}

export function dropAllTranslations(messageId) {
  return queued(db => db.runAsync(
    `DELETE FROM translations WHERE message_id = COALESCE(${ROW_ID}, ?)`,
    rowIdArgs(messageId)));
}

export function deleteMessages(ids) {
  if (!ids?.length) return Promise.resolve();   // `IN ()` is a syntax error
  const marks = ids.map(() => '?').join(',');
  const both = [...ids, ...ids];
  return transaction(async (db) => {
    await db.runAsync(
      `DELETE FROM translations WHERE message_id IN (${marks})
       OR message_id IN (SELECT id FROM messages WHERE client_id IN (${marks}))`, both);
    await db.runAsync(
      `DELETE FROM messages WHERE id IN (${marks}) OR client_id IN (${marks})`, both);
  });
}

export function clearRoom(roomId) {
  return transaction(async (db) => {
    await db.runAsync(
      'DELETE FROM translations WHERE message_id IN (SELECT id FROM messages WHERE room_id = ?)',
      [roomId]);
    await db.runAsync('DELETE FROM messages WHERE room_id = ?', [roomId]);
  });
}

/** % and _ in the query are literal characters, not wildcards. */
export function searchMessages(query, { roomId = null, limit = 50 } = {}) {
  const like = `%${escapeLike(query)}%`;
  return queued(db => (roomId
    ? db.getAllAsync(
        `SELECT * FROM messages WHERE room_id = ? AND original_text LIKE ? ESCAPE '\\'
         ORDER BY seq DESC LIMIT ?`, [roomId, like, limit])
    : db.getAllAsync(
        `SELECT * FROM messages WHERE original_text LIKE ? ESCAPE '\\'
         ORDER BY seq DESC LIMIT ?`, [like, limit])));
}

/**
 * The recent thread as an assistant turn should see it, newest first, in the
 * shape useLLM keeps in memory. Used to seed that history after a restart.
 *
 * Replies whose turn FAILED are left out (their snapshot has an error and no
 * connection): the model must not read "Could not generate a response" as
 * something it said.
 */
export function recentTurns(roomId, { limit = 60, exclude = [] } = {}) {
  const skip = exclude.filter(Boolean);
  return queued(async (db) => {
    const rows = await db.getAllAsync(
      `SELECT m.id, m.role, m.display_name, m.original_text, m.created_at
       FROM messages m
       WHERE m.room_id = ? AND ${HAS_TEXT.replace('original_text', 'm.original_text')}
         ${skip.length ? `AND m.id NOT IN (${skip.map(() => '?').join(',')})` : ''}
         AND NOT EXISTS (
           SELECT 1 FROM context_snapshots s
           WHERE s.message_id = m.id AND s.error IS NOT NULL AND s.connection_id IS NULL)
       ORDER BY m.seq DESC, m.id DESC LIMIT ?`,
      [roomId, ...skip, limit]);
    return rows.map(r => ({
      id: r.id,
      role: r.role === 'assistant' ? 'assistant' : 'user',
      displayName: r.display_name,
      originalText: r.original_text,
      createdAt: r.created_at,
    }));
  });
}

/** The room a stored message belongs to, or null. For "where did this note come from". */
export function roomOfMessage(messageId) {
  return queued(async db => (await db.getFirstAsync(
    'SELECT room_id FROM messages WHERE id = ?', [messageId]))?.room_id ?? null);
}

/** One stored message by id, hydrated. For opening a note's source reply. */
export function getMessage(messageId) {
  return queued(async (db) => {
    const row = await db.getFirstAsync('SELECT * FROM messages WHERE id = ? OR client_id = ?', [messageId, messageId]);
    if (!row) return null;
    const [m] = await attachTranslations(db, [row]);
    return m;
  });
}

/**
 * Counts for a profile sheet: across `roomIds`, how many messages in total,
 * how many by `userId` (the entity), and the first message's date.
 */
export function messageStats(roomIds = [], userId = null) {
  if (!roomIds.length) return Promise.resolve({ total: 0, byEntity: 0, firstAt: null, lastAt: null });
  const marks = roomIds.map(() => '?').join(',');
  return queued(async (db) => {
    const r = await db.getFirstAsync(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS by_entity,
              MIN(created_at) AS first_at, MAX(created_at) AS last_at
       FROM messages WHERE room_id IN (${marks}) AND ${HAS_TEXT}`,
      [userId, ...roomIds]);
    return { total: r?.total || 0, byEntity: r?.by_entity || 0, firstAt: r?.first_at || null, lastAt: r?.last_at || null };
  });
}

/**
 * A room's shared things (round 84: Room info's Media / Files / Voice / Links tabs, as in Telegram):
 * the newest messages with attachments or a web address, newest first. Grouped by roomMedia.js.
 */
export function mediaRows(roomId, limit = 400) {
  return queued(db => db.getAllAsync(
    `SELECT id, user_id, display_name, created_at, original_text, attachments, artifact_id, artifact_ids FROM messages
     WHERE room_id = ? AND (attachments IS NOT NULL OR artifact_id IS NOT NULL OR artifact_ids IS NOT NULL OR original_text LIKE '%http%')
     ORDER BY seq DESC, id DESC LIMIT ?`, [roomId, limit]))
    .then(rows => rows.map(r => ({ id: r.id, userId: r.user_id, displayName: r.display_name, createdAt: r.created_at, text: r.original_text || '',
      attachments: [...(parseJSON(r.attachments) || []),
        // Entries a reply made (a picture generated, a document written) are shared things too.
        ...(parseJSON(r.artifact_ids) || (r.artifact_id ? [r.artifact_id] : [])).map(id => ({ type: 'artifact', artifactId: id }))] })))
    .catch(() => []);
}
