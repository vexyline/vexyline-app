import { queued } from './queue';

const json = (v) => (v == null ? null : JSON.stringify(v));
const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

export const saveJob = (j) => queued(db => db.runAsync(
  `INSERT OR REPLACE INTO jobs (id, kind, status, title, room_id, message_id, assistant_id,
     artifact_id, progress, params, result, error, created_at, started_at, finished_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  [j.id, j.kind, j.status, j.title ?? null, j.roomId ?? null, j.messageId ?? null,
   j.assistantId ?? null, j.artifactId ?? null, j.progress ?? null, json(j.params),
   json(j.result), j.error ?? null, j.createdAt, j.startedAt ?? null, j.finishedAt ?? null]));

export const saveStep = (s) => queued(db => db.runAsync(
  `INSERT OR REPLACE INTO job_steps
     (id, job_id, seq, kind, label, status, engine, detail, started_at, finished_at)
   VALUES (?,?,?,?,?,?,?,?,?,?)`,
  [s.id, s.jobId, s.seq, s.kind, s.label ?? null, s.status, json(s.engine),
   json(s.detail), s.startedAt, s.finishedAt ?? null]));

const hydrateJob = (r) => r && ({
  id: r.id, kind: r.kind, status: r.status, title: r.title,
  roomId: r.room_id, messageId: r.message_id, assistantId: r.assistant_id,
  artifactId: r.artifact_id, progress: r.progress,
  params: parse(r.params), result: parse(r.result), error: r.error,
  createdAt: r.created_at, startedAt: r.started_at, finishedAt: r.finished_at,
});

export const getJob = (id) => queued(async db =>
  hydrateJob(await db.getFirstAsync('SELECT * FROM jobs WHERE id = ?', [id])));

export const jobForArtifact = (artifactId) => queued(async db => hydrateJob(await db.getFirstAsync(
  'SELECT * FROM jobs WHERE artifact_id = ? ORDER BY created_at DESC LIMIT 1', [artifactId])));

export const recentJobs = (limit = 60) => queued(async db =>
  (await db.getAllAsync('SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?', [limit])).map(hydrateJob));

export const stepsForJob = (jobId) => queued(async db =>
  (await db.getAllAsync('SELECT * FROM job_steps WHERE job_id = ? ORDER BY seq', [jobId])).map(r => ({
    id: r.id, jobId: r.job_id, seq: r.seq, kind: r.kind, label: r.label, status: r.status,
    engine: parse(r.engine), detail: parse(r.detail),
    startedAt: r.started_at, finishedAt: r.finished_at,
  })));

/** A running job's promise dies with the process. Call once at launch. */
export const markInterrupted = () => queued(db => db.runAsync(
  `UPDATE jobs SET status = 'interrupted', finished_at = ? WHERE status IN ('queued','running')`,
  [new Date().toISOString()]));
