/**
 * TASK CONTINUITY — every ongoing task has a durable record, not only
 * projects (docs/continuation.md).
 *
 * One record per thread of work, per conversation and assistant
 * (continuation_state): the objective, the latest intent, the requests that
 * shaped it, the plan and the current step, what was done (each step with a
 * stable reference), findings, the user's standing constraints, an
 * interrupted step, and the next action.
 *
 *   prepareTask(...)      before a turn: continue / follow-up / new task / small talk
 *   recordToolResult(...) after every tool call: a stable ref + a completed step
 *   finishTurn(...)       after a turn: answered / paused / interrupted, next action
 *   resolveContinue(...)  which thread "continue" means (asks only when it can't tell)
 *   relatedTasks(...)     other threads of the same assistant, when relevant and visible
 *
 * POINT, DON'T COPY: a user message is referenced by id; a tool result is
 * kept (bounded) because it exists nowhere else; files stay authoritative in
 * the workspace and are referenced by path + revision.
 */
import {
  chatContinuationId, getChatContinuation, getContinuation, listContinuations, saveContinuation, updateContinuation,
  addTaskRef, saveInvestigationFinding,
} from '../../db/continuation';
import { appGetState } from '../appState';
import { generateLocalId } from '../../utils/guestId';

// ── Recognising requests ────────────────────────────────────────────────────

const CONTINUE = /^(?:please\s+|ok(?:ay)?[,.]?\s+)?(?:continue|resume|keep going|go on|carry on|proceed|pick up where (?:you|we) left off|contin[uú]a|contin[uú]e|продолжай|продолжи|дальше)[.!\s]*$/i;
const CONTINUE_WITH = /^(?:please\s+)?(?:continue|resume|keep going|go on|carry on|продолжи|продолжай)\s+(?:with|on|the|работу над|с)?\s*(.{3,200})$/i;
const PROJECT_WORK = /\b(?:start|create|build|implement|develop|make|work on|modify|continue building|finish|fix|refactor)\b[\s\S]{0,140}\b(?:project|workspace|codebase|app|application|script|workflow|repository)\b|\b(?:project|workspace|codebase|repository)\b[\s\S]{0,140}\b(?:start|create|build|implement|develop|make|fix|refactor)\b/i;
const INVESTIGATION = /\b(?:investigate|analy[sz]e|research|study|read|review|examine)\b[\s\S]{0,160}\b(?:book|corpus|document|documents|paper|archive|source|text|material|chapter|codebase|repository|project|workspace|files?)\b|\b(?:book|corpus|document|documents|paper|archive|codebase|repository|project|workspace)\b[\s\S]{0,160}\b(?:investigate|analy[sz]e|research|study|read|review|examine)\b/i;
const SMALL_TALK = /^(hi|hey|hello|yo|hola|salut|ciao|privet|привет|good (morning|evening|night)|thanks|thank you|thx|ok|okay|yes|no|sure|cool|nice|great|gracias|merci|spasibo|спасибо|ага|да|нет)[\s!.,…)]*$/i;
const FOLLOW_UP = /^(and|also|now|then|next|but|so|ok(ay)?|alright|plus|instead|actually|wait|what about|how about|same|again|that|this|it|y|también|ahora|и|а|также|теперь|ещё|еще|тогда|это|то)\b/i;
// A sentence the user means as a standing rule for the task.
const CONSTRAINT = /\b(don'?t|do not|never|always|must(?: not)?|only|make sure|be sure to|ensure|avoid|without|keep|stick to|reuse|use (?:the )?(?:existing|project|same)|no more than|at most|at least|prefer)\b|(не\s|никогда|всегда|обязательно|только|без\s|используй)/i;

export const isContinueRequest = (text) => {
  const t = String(text || '').trim();
  return CONTINUE.test(t) || CONTINUE_WITH.test(t);
};
export const isProjectWorkRequest = (text) => PROJECT_WORK.test(String(text || ''));
export const isInvestigationRequest = (text) => INVESTIGATION.test(String(text || ''));
export const isSmallTalk = (text) => SMALL_TALK.test(String(text || '').trim());

const STOP = new Set('the a an and or of to in on for with that this it is are be was were do does please can could would will you your my me i we our from at by as into about what how why when where which there then than them they he she just also now some any all more less not no yes ok'.split(' '));
const keywords = (text) => new Set((String(text || '').toLowerCase()
  .match(/[a-z0-9_\u00c0-\u024f\u0400-\u04ff\u4e00-\u9fff]{3,}/g) || []).filter(w => !STOP.has(w)));
const overlap = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };
const taskWords = (t) => keywords([t.objective, t.intent, ...(t.requests || []).slice(-3).map(r => r.text),
  ...(t.completed || []).slice(-6).map(c => c.path || c.detail || ''), t.workspaceId].filter(Boolean).join(' '));

/** Sentences in a request that state a rule for the work. */
export function extractConstraints(text) {
  // No lookbehind (not guaranteed on Hermes): split after sentence ends.
  return String(text || '').replace(/([.!?])\s+/g, '$1\n').split(/\n+/)
    .map(s => s.trim().replace(/^[-*•\d.)\s]+/, ''))
    .filter(s => s.length >= 8 && s.length <= 300 && CONSTRAINT.test(s))
    .slice(0, 6);
}

const FINISHED = new Set(['complete']);
const OPEN = new Set(['running', 'paused', 'interrupted']);
/** Work that is not done: a plan with steps left, an interrupted step, or open project work. */
export const isUnfinished = (t) => !!t && OPEN.has(t.status)
  && (t.status === 'interrupted' || !!t.interrupted || (t.pending || []).some(p => p.status !== 'done')
    || t.kind === 'project' || t.kind === 'investigation' || t.meta?.ranOutOfSteps);
const HOUR = 3600 * 1000;
const age = (t) => Date.now() - new Date(t.updatedAt || 0).getTime();

// ── Which thread "continue" means ───────────────────────────────────────────

/**
 * → { target, alternatives: [task], ambiguous: bool, reason }
 * The latest unfinished thread wins. "continue with X" picks by topic. Only
 * two equally plausible unfinished threads make it ambiguous.
 */
export async function resolveContinue({ roomId, assistantId, text = '' }) {
  const rows = (await listContinuations({ roomId, assistantId, limit: 12 })).filter(r => !FINISHED.has(r.status));
  if (!rows.length) return { target: null, alternatives: [], ambiguous: false, reason: 'none' };
  const topic = CONTINUE_WITH.exec(String(text).trim())?.[1];
  if (topic) {
    const want = keywords(topic);
    const scored = rows.map(r => ({ r, score: overlap(want, taskWords(r)) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
    if (scored.length === 1 || (scored.length > 1 && scored[0].score > scored[1].score)) {
      return { target: scored[0].r, alternatives: [], ambiguous: false, reason: 'topic' };
    }
    if (scored.length > 1) return { target: null, alternatives: scored.filter(x => x.score === scored[0].score).map(x => x.r), ambiguous: true, reason: 'topic_tie' };
  }
  const [latest] = rows;
  if (isUnfinished(latest)) return { target: latest, alternatives: [], ambiguous: false, reason: 'latest' };
  const open = rows.filter(isUnfinished);
  if (open.length === 1) return { target: open[0], alternatives: latest.status === 'answered' ? [latest] : [], ambiguous: false, reason: 'only_unfinished' };
  if (open.length > 1) {
    const close = Math.abs(new Date(open[0].updatedAt) - new Date(open[1].updatedAt)) < 30 * 60 * 1000;
    return close
      ? { target: null, alternatives: open.slice(0, 4), ambiguous: true, reason: 'several_unfinished' }
      : { target: open[0], alternatives: open.slice(1, 3), ambiguous: false, reason: 'most_recent_unfinished' };
  }
  // Nothing unfinished: "continue" the last answer (it may have been cut).
  return { target: latest, alternatives: [], ambiguous: false, reason: 'last_answer' };
}

// ── Before a turn ───────────────────────────────────────────────────────────

const pushRequest = (task, { text, messageId }) => [...(task.requests || []), {
  messageId: messageId || null, text: String(text).trim().slice(0, 300), at: new Date().toISOString(),
}].slice(-12);
const mergeConstraints = (existing, text, messageId) => {
  const out = [...(existing || [])];
  for (const c of extractConstraints(text)) {
    if (!out.some(x => x.text.toLowerCase() === c.toLowerCase())) out.push({ text: c, messageId: messageId || null, at: new Date().toISOString() });
  }
  return out.slice(-16);
};
async function refMessage(continuationId, { messageId, text }) {
  if (!messageId || !continuationId) return;
  await addTaskRef({ id: `msg:${messageId}`, continuationId, kind: 'message', label: String(text).slice(0, 120), pointer: { messageId } }).catch(() => {});
}

/**
 * The record this turn works in, or null (small talk with nothing open).
 * `recover` repairs work saved before records existed (legacy projects).
 */
export async function prepareTask({ roomId, assistantId, text, messageId, recover = null }) {
  if (!roomId || !assistantId) return null;
  const request = String(text || '').trim();
  const current = await getChatContinuation(roomId, assistantId);

  // A turn that was still 'running' never finished: the app closed or crashed mid-step.
  if (current?.status === 'running') {
    await updateContinuation(current.id, t => ({
      status: 'interrupted',
      interrupted: t.interrupted || { name: t.completed?.slice(-1)[0]?.tool || null, reason: 'The previous turn ended without finishing (app closed or connection lost).', at: t.updatedAt },
    }));
  }

  if (isContinueRequest(request)) {
    const r = await resolveContinue({ roomId, assistantId, text: request });
    // Two threads are equally likely: no record — the prompt lists them and the assistant asks.
    if (r.ambiguous) return null;
    let target = r.target;
    if (!target && recover) target = await recover();
    if (!target) return null;
    const next = await updateContinuation(target.id, t => ({
      requests: pushRequest(t, { text: request, messageId }),
      meta: { ...(t.meta || {}), resumedBy: r.reason, alternatives: r.alternatives.map(a => a.id) },
    }));
    await refMessage(target.id, { messageId, text: request });
    return next;
  }

  if (isSmallTalk(request)) return current && !FINISHED.has(current.status) ? getContinuation(current.id) : null;

  const explicitProject = isProjectWorkRequest(request);
  const explicitInvestigation = isInvestigationRequest(request);
  const leadsWithInvestigation = explicitInvestigation && /^(?:please\s+)?(?:investigate|analy[sz]e|research|study|read|review|examine)\b/i.test(request);

  // A follow-up continues the thread it belongs to.
  if (current && !FINISHED.has(current.status) && !explicitProject && !leadsWithInvestigation) {
    const words = request.split(/\s+/).length;
    const recent = age(current) < 12 * HOUR;
    const related = overlap(keywords(request), taskWords(current)) >= 2;
    if (recent && (words <= 12 || FOLLOW_UP.test(request) || related)) {
      const next = await updateContinuation(current.id, t => ({
        intent: request.slice(0, 600), status: 'running', interrupted: t.interrupted,
        requests: pushRequest(t, { text: request, messageId }),
        constraints: mergeConstraints(t.constraints, request, messageId),
      }));
      await refMessage(current.id, { messageId, text: request });
      return next;
    }
  }

  // A new thread. Earlier ones stay as they are (find_tasks reaches them).
  const kind = explicitProject && !leadsWithInvestigation ? 'project' : explicitInvestigation ? 'investigation' : 'task';
  const id = chatContinuationId(roomId, assistantId, messageId || `request_${Date.now().toString(36)}`);
  await saveContinuation({
    id, kind, roomId, assistantId, sourceMessageId: messageId,
    objective: request.slice(0, 600), intent: request.slice(0, 600), status: 'running', currentStep: 0,
    completed: [], pending: [],
    requests: pushRequest({}, { text: request, messageId }),
    constraints: mergeConstraints([], request, messageId),
    nextAction: kind === 'investigation'
      ? 'Find the relevant source and read it in bounded sections, recording findings as you go.'
      : kind === 'project' ? 'Select or create the workspace for this objective.'
        : 'Work on the request; for multi-step work save a plan with update_task.',
  });
  await refMessage(id, { messageId, text: request });
  return getContinuation(id);
}

// ── During a turn ───────────────────────────────────────────────────────────

// Tools that record their own, richer step (path, cursor) — the generic step attaches its ref to it.
const SELF_RECORDING = new Set(['write_file', 'edit_file', 'undo_file_edit', 'read_file', 'read_artifact', 'save_investigation_finding']);
const NOT_WORK = new Set(['tool_help', 'need_tools', 'recall_ref', 'find_tasks', 'update_task', 'recall_message']);

const pointerOf = (name, args = {}) => {
  const p = {};
  for (const k of ['path', 'workspace_id', 'workspace', 'map', 'node', 'id', 'artifact_id', 'output_id', 'url', 'query', 'command', 'name']) {
    if (args[k] != null && typeof args[k] !== 'object') p[k] = String(args[k]).slice(0, 300);
  }
  return p;
};
const labelOf = (name, args = {}) => {
  const a = args.path || args.query || args.command || args.name || args.node || args.id || args.url || args.title || '';
  return `${name}${a ? ` ${String(a).split('\n')[0].slice(0, 90)}` : ''}`;
};

/** After a tool call: keep its full result under a stable id and record the step. → refId */
export async function recordToolResult(continuationId, { name, args, ok, content, ms }) {
  if (!continuationId || NOT_WORK.has(name)) return null;
  const refId = `ref_${generateLocalId()}`;
  await addTaskRef({ id: refId, continuationId, kind: 'tool_result', tool: name, label: labelOf(name, args), pointer: pointerOf(name, args), content, ok });
  await updateContinuation(continuationId, (t) => {
    const completed = [...(t.completed || [])];
    const last = completed[completed.length - 1];
    if (SELF_RECORDING.has(name) && last && (last.tool === name) && !last.ref) {
      completed[completed.length - 1] = { ...last, ref: refId, ...(ok ? {} : { ok: false }) };
      return { completed };
    }
    completed.push({ tool: name, detail: labelOf(name, args).slice(name.length + 1, 160) || undefined, ref: refId, ...(ok ? {} : { ok: false }), ms });
    return { completed: completed.slice(-40), currentStep: (t.currentStep || 0) + 1 };
  }).catch(() => null);
  return refId;
}

/** A finding for any task (investigations also keep them in their own table). */
export async function recordFinding(continuation, { text, source = null, artifactId = null }) {
  const note = String(text || '').trim().slice(0, 400);
  if (!continuation?.id || !note) return null;
  const refId = `ref_${generateLocalId()}`;
  await saveInvestigationFinding({ continuationId: continuation.id, text: note, artifactId, source });
  await addTaskRef({ id: refId, continuationId: continuation.id, kind: 'finding', label: note.slice(0, 120), content: note, pointer: { source, artifactId } });
  return updateContinuation(continuation.id, (t) => {
    const facts = t.facts || [];
    const findings = facts.filter(f => f.type === 'finding').slice(-29);
    return { facts: [...facts.filter(f => f.type !== 'finding'), ...findings,
      { type: 'finding', text: note, ref: refId, ...(source ? { source } : {}), ...(artifactId ? { artifactId } : {}) }] };
  });
}

// ── After a turn ────────────────────────────────────────────────────────────

/**
 * Close the turn's part of the record.
 *   stopped        the user stopped it: 'interrupted' if a step was cut, else 'paused'
 *   error          the provider failed: 'paused' with the error
 *   ranOutOfSteps  the reply used all its tool rounds: 'paused', next = carry on
 *   otherwise      'paused' when steps remain / project work; 'answered' when done
 */
export async function finishTurn(continuationId, { stopped = false, interrupted = null, error = null, ranOutOfSteps = false, groups = null } = {}) {
  if (!continuationId) return null;
  return updateContinuation(continuationId, (t) => {
    const remaining = (t.pending || []).filter(p => p.status !== 'done');
    const meta = { ...(t.meta || {}), ...(groups ? { groups } : {}), ranOutOfSteps: !!ranOutOfSteps, alternatives: undefined, resumedBy: undefined };
    if (stopped) {
      const cut = interrupted ? { name: interrupted.name, args: interrupted.args || null, reason: 'Stopped by the user while this step was running.', at: new Date().toISOString() } : null;
      return {
        status: cut ? 'interrupted' : 'paused', interrupted: cut, meta, lastError: null,
        nextAction: cut
          ? `The step "${cut.name}" was interrupted — check whether it took effect before repeating it, then: ${t.nextAction || 'continue the objective'}`
          : t.nextAction || 'Resume the objective from the last recorded step.',
      };
    }
    if (error) return { status: 'paused', lastError: String(error).slice(0, 240), meta, nextAction: t.nextAction || 'Retry the last step; the provider failed.' };
    if (ranOutOfSteps) {
      return { status: 'paused', interrupted: null, meta, lastError: null,
        nextAction: `Continue: the last reply used all its steps (${(t.completed || []).length} recorded). Pick up from the last completed step; read saved results with recall_ref instead of repeating tools.` };
    }
    const open = remaining.length || t.kind === 'project' || t.kind === 'investigation';
    return {
      status: open ? 'paused' : 'answered', interrupted: null, lastError: null, meta,
      nextAction: remaining.length ? remaining[0].name : (open ? t.nextAction : 'The last request was answered; wait for the next instruction.'),
    };
  }).catch(() => null);
}

// ── Other threads ──────────────────────────────────────────────────────────

/** Rooms the user can open: a task from elsewhere is offered only from these. */
const visibleRooms = () => new Set((appGetState().rooms?.rooms || []).map(r => r.id));

/**
 * The same assistant's other threads that share words with this request —
 * this room's first, then rooms the user has. Headlines only.
 */
export async function relatedTasks({ assistantId, roomId, text, exclude = null, limit = 3 }) {
  if (!assistantId) return [];
  const rooms = visibleRooms();
  const want = keywords(text);
  if (want.size < 2) return [];
  const rows = (await listContinuations({ assistantId, limit: 60 }))
    .filter(r => r.id !== exclude && r.roomId && (r.roomId === roomId || rooms.has(r.roomId)));
  return rows.map(r => ({ r, score: overlap(want, taskWords(r)) + (r.roomId === roomId ? 0.5 : 0) }))
    .filter(x => x.score >= 2).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.r);
}

/** May this assistant, in this room, read that task? */
export function canSeeTask(task, { assistantId, roomId }) {
  if (!task || task.assistantId !== assistantId) return false;
  return task.roomId === roomId || visibleRooms().has(task.roomId);
}
