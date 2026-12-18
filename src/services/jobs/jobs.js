/**
 * A job is work with visible progress that can run while the user is
 * elsewhere, and can be cancelled from the Notebook.
 *
 * KINDS (features/jobs/jobKind.js): tts, import, image, chat, assistant, …
 * Assistant replies are jobs too: a reply keeps generating after you leave
 * the room, shows in the Notebook's dock, and stops from there. A turn is a
 * lightweight job — one row in `jobs`, no steps — so the audit trail stays
 * the snapshot, not the job.
 *
 * The durable record is in SQLite and the live view is in redux. Progress and
 * detail reach redux at most every 200ms (a streaming reply updates per
 * token) and reach disk only at step boundaries and at the end.
 *
 * `result` is small JSON about the output (an assistant design, a document's
 * page count). It is persisted, so a finished job can be opened after the
 * live row has gone from the dock.
 */
import { generateLocalId } from '../../utils/guestId';
import { saveJob, saveStep } from '../../db/jobs';
import { upsertJob, removeJob } from '../../store/slices/jobsSlice';

const PROGRESS_MS = 200;
const LINGER_MS = 6000;   // a finished job shows a check in the dock for this long
const live = new Map();
const finished = new Map();   // id -> settled { status, result, error } (recent)
const waiters = new Map();    // id -> Set<resolve>
const finishListeners = new Set();
let dispatch = () => {};
export const bindJobs = (d) => { dispatch = d; };
/** The app's dispatch, for services that create artifacts from a job. */
export const appDispatch = (action) => dispatch(action);
const now = () => new Date().toISOString();

const view = (j) => ({
  id: j.id, kind: j.kind, status: j.status, title: j.title,
  progress: j.progress, stepKind: j.stepKind ?? null, stepLabel: j.stepLabel ?? null,
  detail: j.detail ?? null,
  artifactId: j.artifactId ?? null, roomId: j.roomId ?? null, assistantId: j.assistantId ?? null,
  messageId: j.messageId ?? null,
  createdAt: j.createdAt, finishedAt: j.finishedAt ?? null, error: j.error ?? null,
  result: j.status === 'running' ? null : (j.result ?? null),
});

/** Called with the job view whenever any job settles. Returns an unsubscribe. */
export function onJobFinished(cb) {
  finishListeners.add(cb);
  return () => finishListeners.delete(cb);
}

export function startJob({ kind, title, roomId, messageId, assistantId, artifactId, params, persist = true }) {
  const controller = new AbortController();
  const job = {
    id: generateLocalId(), kind, title, roomId, messageId, assistantId, artifactId, params,
    status: 'running', progress: null, detail: null, createdAt: now(), startedAt: now(),
  };
  let seq = 0;
  let last = 0;
  let timer = null;

  const publish = () => { last = Date.now(); dispatch(upsertJob(view(job))); };
  const publishSoon = () => {
    const wait = PROGRESS_MS - (Date.now() - last);
    if (wait <= 0) publish();
    else if (!timer) {
      timer = setTimeout(() => { timer = null; if (job.status === 'running') publish(); }, wait);
    }
  };

  const finish = (status, patch = {}) => {
    if (job.status !== 'running') return false;       // exactly once
    clearTimeout(timer);
    Object.assign(job, patch, { status, finishedAt: now() });
    live.delete(job.id);
    publish();
    if (persist) saveJob(job).catch(e => console.warn('[jobs] save', e));
    const settled = { status, result: job.result ?? null, error: job.error ?? null, artifactId: job.artifactId ?? null };
    finished.set(job.id, settled);
    if (finished.size > 50) finished.delete(finished.keys().next().value);
    waiters.get(job.id)?.forEach(r => r(settled));
    waiters.delete(job.id);
    const v = view(job);
    finishListeners.forEach((cb) => { try { cb(v); } catch { /* listener bug */ } });
    setTimeout(() => dispatch(removeJob(job.id)), LINGER_MS);
    return true;
  };

  const handle = {
    id: job.id,
    controller,
    signal: controller.signal,
    get status() { return job.status; },

    progress(p) {
      if (job.status !== 'running' || typeof p !== 'number') return;
      job.progress = p;
      publishSoon();
    },

    /** A short live status line ("214 words", "Page 3 of 12"). Throttled. */
    detail(text) {
      if (job.status !== 'running') return;
      job.detail = text;
      publishSoon();
    },

    /** Attach facts without finishing (e.g. the artifact once it exists). */
    patch(fields) {
      if (job.status !== 'running') return;
      Object.assign(job, fields);
      publishSoon();
    },

    /** Runs fn as a recorded step. fn gets { jobId, stepId, signal, note(detail) }. */
    async step({ kind: stepKind, label, engine }, fn) {
      const s = {
        id: generateLocalId(), jobId: job.id, seq: seq++, kind: stepKind, label, engine,
        status: 'running', detail: null, startedAt: now(),
      };
      Object.assign(job, { stepKind, stepLabel: label });
      publish();
      if (persist) saveStep(s).catch(() => {});
      const ctx = {
        jobId: job.id, stepId: s.id, signal: controller.signal,
        note: (d) => { s.detail = { ...s.detail, ...d }; },
      };
      try {
        const value = await fn(ctx);
        s.status = 'done';
        return value;
      } catch (e) {
        s.status = controller.signal.aborted ? 'cancelled' : 'error';
        ctx.note({ error: String(e?.message || e) });
        throw e;
      } finally {
        s.finishedAt = now();
        if (persist) saveStep(s).catch(() => {});
      }
    },

    done({ artifactId, result } = {}) {
      return finish('done', {
        artifactId: artifactId ?? job.artifactId, result, progress: 1, stepKind: null, stepLabel: null,
      });
    },
    fail(e) { return finish('error', { error: String(e?.message || e) }); },
    cancel() { controller.abort(); return finish('cancelled'); },
  };

  live.set(job.id, handle);
  publish();
  if (persist) saveJob(job).catch(() => {});
  return handle;
}

export const cancelJob = (id) => live.get(id)?.cancel();
export const isJobRunning = (id) => live.has(id);
export const liveJobHandle = (id) => live.get(id) || null;

/**
 * Resolves once the job settles: { status, result, error, artifactId }.
 * Resolves immediately for a job that finished recently in this session; for
 * older ones read db/jobs getJob instead.
 */
export function whenFinished(id) {
  if (finished.has(id)) return Promise.resolve(finished.get(id));
  if (!live.has(id)) return Promise.resolve(null);
  return new Promise((resolve) => {
    if (!waiters.has(id)) waiters.set(id, new Set());
    waiters.get(id).add(resolve);
  });
}
