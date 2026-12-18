import { queued, transaction } from './queue';

const json = (v) => (v == null ? null : JSON.stringify(v));
const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const now = () => new Date().toISOString();

const hydrate = (r) => r && ({
  id: r.id, kind: r.kind || 'project', projectId: r.project_id, workspaceId: r.workspace_id, objective: r.objective,
  roomId: r.room_id, assistantId: r.assistant_id, sourceMessageId: r.source_message_id,
  status: r.status, currentStep: r.current_step, completed: parse(r.completed) || [],
  pending: parse(r.pending) || [], nextAction: r.next_action, facts: parse(r.facts) || [],
  decisions: parse(r.decisions) || [], lastError: r.last_error, updatedAt: r.updated_at,
  intent: r.intent || null, requests: parse(r.requests) || [], constraints: parse(r.constraints) || [],
  interrupted: parse(r.interrupted), meta: parse(r.meta) || {},
});

export const saveContinuation = (state) => queued(db => db.runAsync(
  `INSERT INTO continuation_state
     (id, project_id, workspace_id, objective, status, current_step, completed, pending, next_action, facts, decisions, last_error, updated_at, room_id, assistant_id, source_message_id, kind,
      intent, requests, constraints, interrupted, meta)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(id) DO UPDATE SET project_id=excluded.project_id, workspace_id=excluded.workspace_id,
     objective=excluded.objective, status=excluded.status, current_step=excluded.current_step,
     completed=excluded.completed, pending=excluded.pending, next_action=excluded.next_action,
     facts=excluded.facts, decisions=excluded.decisions, last_error=excluded.last_error, updated_at=excluded.updated_at,
     room_id=excluded.room_id, assistant_id=excluded.assistant_id, source_message_id=excluded.source_message_id,
     kind=excluded.kind, intent=excluded.intent, requests=excluded.requests, constraints=excluded.constraints,
     interrupted=excluded.interrupted, meta=excluded.meta`,
  [state.id, state.projectId || null, state.workspaceId || null, state.objective || null, state.status || 'paused',
    state.currentStep ?? null, json(state.completed || []), json(state.pending || []), state.nextAction || null,
    json(state.facts || []), json(state.decisions || []), state.lastError || null, now(),
    state.roomId || null, state.assistantId || null, state.sourceMessageId || null, state.kind || 'project',
    state.intent || null, json(state.requests || []), json(state.constraints || []), json(state.interrupted || null), json(state.meta || {})]), { label: 'continuation' });

export const getContinuation = (id) => queued(async db => hydrate(await db.getFirstAsync(
  'SELECT * FROM continuation_state WHERE id = ?', [id])));

export const chatContinuationId = (roomId, assistantId, sourceMessageId = null) =>
  `chat:${roomId}:${assistantId}${sourceMessageId ? `:${sourceMessageId}` : ''}`;
export const getChatContinuation = (roomId, assistantId) => roomId && assistantId
  ? queued(async db => hydrate(await db.getFirstAsync(
    `SELECT * FROM continuation_state WHERE room_id = ? AND assistant_id = ?
     ORDER BY updated_at DESC, rowid DESC, rowid DESC LIMIT 1`, [roomId, assistantId])))
  : Promise.resolve(null);

/** Preserve the active objective and scope while one tool records progress. */
export const patchContinuation = (id, patch) => transaction(async (db) => {
  const current = hydrate(await db.getFirstAsync('SELECT * FROM continuation_state WHERE id = ?', [id]));
  if (!current) return null;
  const next = { ...current, ...patch, id };
  await db.runAsync(
    `UPDATE continuation_state SET project_id=?, workspace_id=?, objective=?, status=?, current_step=?,
     completed=?, pending=?, next_action=?, facts=?, decisions=?, last_error=?, updated_at=?, kind=?,
     intent=?, requests=?, constraints=?, interrupted=?, meta=? WHERE id=?`,
    [next.projectId || null, next.workspaceId || null, next.objective || null, next.status,
      next.currentStep ?? null, json(next.completed || []), json(next.pending || []), next.nextAction || null,
      json(next.facts || []), json(next.decisions || []), next.lastError || null, now(), next.kind || 'project',
      next.intent || null, json(next.requests || []), json(next.constraints || []), json(next.interrupted || null),
      json(next.meta || {}), id]);
  return next;
});
export const listContinuations = ({ projectId = null, workspaceId = null, roomId = null, assistantId = null, limit = 20 } = {}) => queued(async db => {
  const clauses = []; const args = [];
  if (projectId) { clauses.push('project_id = ?'); args.push(projectId); }
  if (workspaceId) { clauses.push('workspace_id = ?'); args.push(workspaceId); }
  if (roomId) { clauses.push('room_id = ?'); args.push(roomId); }
  if (assistantId) { clauses.push('assistant_id = ?'); args.push(assistantId); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await db.getAllAsync(`SELECT * FROM continuation_state ${where} ORDER BY updated_at DESC, rowid DESC LIMIT ?`, [...args, Math.max(1, Math.min(100, limit))]);
  return rows.map(hydrate);
});

export const saveInvestigationFinding = ({ continuationId, text, artifactId = null, source = null }) => transaction(async db => {
  const next = await db.getFirstAsync(
    'SELECT COALESCE(MAX(seq), -1) + 1 AS seq FROM investigation_findings WHERE continuation_id = ?', [continuationId]);
  const seq = next.seq;
  await db.runAsync(
    'INSERT INTO investigation_findings (continuation_id, seq, text, artifact_id, source, created_at) VALUES (?,?,?,?,?,?)',
    [continuationId, seq, String(text).slice(0, 400), artifactId, source ? String(source).slice(0, 300) : null, now()]);
  return seq;
});

export const listInvestigationFindings = (continuationId, { from = 0, limit = 8 } = {}) => queued(async db => {
  const start = Math.max(0, Number(from) || 0);
  const size = Math.max(1, Math.min(10, Number(limit) || 8));
  const total = (await db.getFirstAsync(
    'SELECT COUNT(*) AS n FROM investigation_findings WHERE continuation_id = ?', [continuationId]))?.n || 0;
  const rows = await db.getAllAsync(
    `SELECT seq, text, artifact_id, source, created_at FROM investigation_findings
     WHERE continuation_id = ? AND seq >= ? ORDER BY seq LIMIT ?`, [continuationId, start, size]);
  return { total, findings: rows.map(r => ({ seq: r.seq, text: r.text, artifactId: r.artifact_id,
    source: r.source, createdAt: r.created_at })), next: start + size < total ? start + size : null };
});

const sourceRow = r => r && ({
  sourceId: r.source_id, sourceKind: r.source_kind, artifactId: r.artifact_id,
  workspaceId: r.workspace_id, path: r.path, title: r.title,
  nextLine: r.next_line, nextChar: r.next_char, totalLines: r.total_lines,
  revision: r.revision, updatedAt: r.updated_at,
});

export const saveContinuationSource = (continuationId, cursor) => queued(db => db.runAsync(
  `INSERT INTO continuation_sources
   (continuation_id, source_id, source_kind, artifact_id, workspace_id, path, title,
    next_line, next_char, total_lines, revision, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(continuation_id, source_id) DO UPDATE SET
     source_kind=excluded.source_kind, artifact_id=excluded.artifact_id,
     workspace_id=excluded.workspace_id, path=excluded.path, title=excluded.title,
     next_line=excluded.next_line, next_char=excluded.next_char, total_lines=excluded.total_lines,
     revision=excluded.revision, updated_at=excluded.updated_at`,
  [continuationId, cursor.sourceId, cursor.sourceKind, cursor.artifactId || null,
    cursor.workspaceId || null, cursor.path || null, cursor.title || null,
    cursor.nextLine, cursor.nextChar || 0, cursor.totalLines, cursor.revision || null, now()]),
{ label: 'continuation-source' });

export const getContinuationSource = (continuationId, sourceId) => queued(async db => sourceRow(await db.getFirstAsync(
  'SELECT * FROM continuation_sources WHERE continuation_id = ? AND source_id = ?', [continuationId, sourceId])));

export const listContinuationSources = (continuationId, { from = 0, limit = 10 } = {}) => queued(async db => {
  const start = Math.max(0, Number(from) || 0);
  const size = Math.max(1, Math.min(20, Number(limit) || 10));
  const total = (await db.getFirstAsync(
    'SELECT COUNT(*) AS n FROM continuation_sources WHERE continuation_id = ?', [continuationId]))?.n || 0;
  const rows = await db.getAllAsync(
    `SELECT * FROM continuation_sources WHERE continuation_id = ?
     ORDER BY updated_at DESC, rowid DESC, source_id LIMIT ? OFFSET ?`, [continuationId, size, start]);
  return { total, sources: rows.map(sourceRow), next: start + size < total ? start + size : null };
});

/**
 * Apply `fn(current) → patch` inside one transaction: a step recorded by the
 * agent loop can't overwrite one a tool recorded a moment earlier.
 */
export const updateContinuation = (id, fn) => transaction(async (db) => {
  const current = hydrate(await db.getFirstAsync('SELECT * FROM continuation_state WHERE id = ?', [id]));
  if (!current) return null;
  const next = { ...current, ...(fn(current) || {}), id };
  await db.runAsync(
    `UPDATE continuation_state SET project_id=?, workspace_id=?, objective=?, status=?, current_step=?,
     completed=?, pending=?, next_action=?, facts=?, decisions=?, last_error=?, updated_at=?, kind=?,
     intent=?, requests=?, constraints=?, interrupted=?, meta=? WHERE id=?`,
    [next.projectId || null, next.workspaceId || null, next.objective || null, next.status,
      next.currentStep ?? null, json(next.completed || []), json(next.pending || []), next.nextAction || null,
      json(next.facts || []), json(next.decisions || []), next.lastError || null, now(), next.kind || 'project',
      next.intent || null, json(next.requests || []), json(next.constraints || []), json(next.interrupted || null),
      json(next.meta || {}), id]);
  return next;
});

// ── Stable references (task_refs, migration v21) ──────────────────────────────

const REF_CHARS = 24000;
const refRow = r => r && ({
  id: r.id, continuationId: r.continuation_id, seq: r.seq, kind: r.kind, tool: r.tool, label: r.label,
  pointer: parse(r.pointer) || {}, content: r.content, chars: r.chars, ok: !!r.ok, createdAt: r.created_at,
});

/** A message, tool result, file or finding of a task, kept under a stable id. */
export const addTaskRef = ({ id, continuationId, kind, tool = null, label = null, pointer = null, content = null, ok = true }) => transaction(async (db) => {
  const next = await db.getFirstAsync('SELECT COALESCE(MAX(seq), -1) + 1 AS seq FROM task_refs WHERE continuation_id = ?', [continuationId]);
  const text = content == null ? null : String(content);
  await db.runAsync(
    `INSERT OR REPLACE INTO task_refs (id, continuation_id, seq, kind, tool, label, pointer, content, chars, ok, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [id, continuationId, next.seq, kind, tool, label ? String(label).slice(0, 200) : null, json(pointer),
      text == null ? null : text.slice(0, REF_CHARS), text == null ? 0 : text.length, ok ? 1 : 0, now()]);
  return id;
}, { label: 'continuation' });

export const getTaskRef = (id) => queued(async db => refRow(await db.getFirstAsync('SELECT * FROM task_refs WHERE id = ?', [id])));

export const listTaskRefs = (continuationId, { from = 0, limit = 10, kind = null } = {}) => queued(async (db) => {
  const rows = await db.getAllAsync(
    `SELECT id, continuation_id, seq, kind, tool, label, pointer, NULL AS content, chars, ok, created_at FROM task_refs
     WHERE continuation_id = ? AND seq >= ? ${kind ? 'AND kind = ?' : ''} ORDER BY seq LIMIT ?`,
    [continuationId, Math.max(0, Number(from) || 0), ...(kind ? [kind] : []), Math.max(1, Math.min(30, Number(limit) || 10))]);
  return rows.map(refRow);
});
