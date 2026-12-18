/** Host jobs merged with a live `job.event` (round 37 P3) — pure (tested). */
import { cmp } from '../../utils/compare';
export function mergeJob(list, instanceId, job) {
  if (!job?.id) return list;
  const rest = list.filter(x => !(x.id === job.id && x.instanceId === instanceId));
  return [{ ...job, instanceId }, ...rest].sort((a, b) => cmp(b.createdAt, a.createdAt)).slice(0, 30);
}

/**
 * One `job.event` as a line of the live "call" view (round 38 A4) — pure
 * (tested). → { kind: 'step'|'file'|'plan'|'text'|'status', text } | null
 */
export function callLine(d) {
  if (!d) return null;
  if (d.job) {
    const j = d.job;
    const tail = j.status === 'failed' ? j.error : (j.result?.summary || '');
    return { kind: 'status', status: j.status, text: `${j.status}${tail ? ` — ${String(tail).slice(0, 400)}` : ''}` };
  }
  const e = d.e || {};
  const t = e.t || d.t;
  if (t === 'step') return e.label ? { kind: 'step', text: `$ ${e.label}` } : null;
  if (t === 'file') return e.path ? { kind: 'file', text: `${e.kind === 'create' ? '+' : '~'} ${e.path}` } : null;
  if (t === 'plan') {
    const p = Array.isArray(e.plan) ? e.plan : [];
    return p.length ? { kind: 'plan', text: `plan ${p.filter(x => x.done).length}/${p.length}${p.find(x => !x.done) ? ` → ${p.find(x => !x.done).step}` : ''}` } : null;
  }
  if (t === 'text') return e.text ? { kind: 'text', text: String(e.text).trim().slice(0, 600) } : null;
  return null;
}

/** The prompt that continues a blocked task with your answer (pure, tested). */
export function answerPrompt(job, answer) {
  const asked = String(job?.result?.summary || '').trim();
  const before = String(job?.input?.prompt || '').trim();
  return `${before}\n\n— The task stopped to ask: ${asked || '(a question)'}\nThe answer: ${String(answer || '').trim()}\nContinue from the plan.`.trim();
}

/**
 * A host job as a row of the ONE Jobs list (round 43 J1) — pure (tested).
 * Its kind and status in the app's terms; `host` marks it (the host icon),
 * `hostJob` keeps the original (Cancel, the live view).
 */
export function asJobRow(j, stepLabel = null, hostName = null) {
  const blocked = j.status === 'done' && j.result?.status === 'blocked';
  const status = blocked ? 'paused' : j.status === 'failed' ? 'error' : j.status;
  return {
    id: `host:${j.instanceId}:${j.id}`, host: true, hostName, instanceId: j.instanceId, hostJob: j,
    kind: j.kind === 'reply' ? 'chat' : j.kind === 'build' ? 'maintenance' : 'research',
    status, blocked, title: j.title || null, createdAt: j.createdAt,
    error: j.error || null, stepLabel: (status === 'running' || status === 'queued') ? stepLabel : null,
    detail: j.result?.summary ? String(j.result.summary).slice(0, 160) : null,
  };
}
