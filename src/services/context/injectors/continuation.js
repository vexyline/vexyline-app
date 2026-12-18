import { t as tx } from '../../../i18n';
/**
 * The active task, in every prompt (pinned — never dropped for budget: it
 * carries the user's constraints and where to resume), and the tools that
 * keep it current.
 *
 *   update_task  plan / step done / next action / constraint / finding / status
 *   recall_ref   read a saved message, tool result or finding by its id
 *   find_tasks   this assistant's other threads (this room, and rooms the user has)
 *
 * Bounded: the block shows the latest few of everything; older steps,
 * results and findings stay in SQLite behind their ids.
 */
import { getTaskRef, getContinuation, listContinuations, listInvestigationFindings, listTaskRefs, updateContinuation } from '../../../db/continuation';
import { getMessage } from '../../../db/messages';
import { recordFinding, canSeeTask, isUnfinished } from '../taskContinuity';
import { readFile as readWsFile } from '../../workspace/storage';
import { revisionOf } from '../../workspace/journal';
import { readCard, writeCard, listCards, CARD_KINDS, CARD_MAX, CARD_DIR } from '../projectCards';
import { appGetState } from '../../appState';
import { artifactPlainText } from '../../../features/notebook/plainText';

/** A plan step from update_task: "text" or { name, files, notes }. */
export function planStep(x) {
  if (x && typeof x === 'object') {
    const name = String(x.name || x.step || '').trim();
    if (!name) return null;
    const files = (Array.isArray(x.files) ? x.files : []).map(f => String(f).replace(/^\.?\//, '')).filter(Boolean).slice(0, 12);
    // Ids of what else to load for this step: card:<id>, an entry id, ref_… / msg:… (round 30 C2).
    const context = (Array.isArray(x.context) ? x.context : []).map(c => String(c).trim()).filter(Boolean).slice(0, 8);
    return {
      name: name.slice(0, 200), status: 'pending',
      ...(files.length ? { files } : {}), ...(context.length ? { context } : {}),
      ...(x.notes ? { notes: String(x.notes).slice(0, 600) } : {}),
      // How the step will be checked (a test, check_app, a run) — so "done" can say VERIFIED or NOT TESTED.
      ...(x.check ? { check: String(x.check).slice(0, 200) } : {}),
    };
  }
  const name = String(x ?? '').trim();
  return name ? { name: name.slice(0, 200), status: 'pending' } : null;
}

const CONTEXT_CHARS = 9000;
const ENTRY_CHARS = 2500;
/** A Notebook entry named in a step: its title and the start of its text. */
function defaultEntryText(id) {
  const a = (appGetState().notebook?.artifacts || []).find(x => x.id === id);
  if (!a) return null;
  const text = artifactPlainText(a) || '';
  return `${a.title || a.type} (${a.type})\n${text.length > ENTRY_CHARS ? `${text.slice(0, ENTRY_CHARS)}… (read_artifact for the rest)` : text}`;
}
/** The context of one step, bounded: files (whole when small), notes, constraints. */
export async function taskContextText(task, step, { read = readWsFile, entryText = defaultEntryText } = {}) {
  const out = [`Step ${step.seq + 1}: ${step.name}`];
  if (step.notes) out.push(`Notes: ${step.notes}`);
  if (step.check) out.push(`Check it by: ${step.check}`);
  // The context this step named, by id (cards, entries, saved results).
  for (const id of step.context || []) {
    if (/^card:/.test(id)) {
      const card = task.workspaceId ? await readCard(task.workspaceId, id, { read }) : null;
      out.push(card ? `[${id}] ${card.title} (${card.kind})\n${card.body}` : `[${id}] no such card in this workspace (write_card to create it).`);
    } else if (/^(ref_|msg:)/.test(id)) {
      out.push(`[${id}] a saved result: recall_ref id=${id} reads it.`);
    } else {
      const t = await entryText(id);
      out.push(t ? `[${id}] ${t}` : `[${id}] not found (an entry id, card:<id>, or ref_…).`);
    }
  }
  const rules = (task.constraints || []).slice(-6).map(c => `- ${c.text}`);
  if (rules.length) out.push(`Constraints in force:\n${rules.join('\n')}`);
  const ws = task.workspaceId;
  if ((step.files || []).length && !ws) out.push(`Files named: ${step.files.join(', ')} — no workspace is selected for this task (select_workspace / open_app).`);
  let left = CONTEXT_CHARS;
  for (const path of ws ? step.files || [] : []) {
    const text = await read(ws, path).catch(() => null);
    if (text == null) { out.push(`${path}: not in workspace ${ws} (a new file to write?)`); continue; }
    const lines = text.split('\n');
    const head = `${path} · ${lines.length} lines · revision ${revisionOf(text)} · workspace_id=${ws}`;
    if (text.length <= left) { out.push(`${head}\n${lines.map((l, i) => `${i + 1}| ${l}`).join('\n')}`); left -= text.length; }
    else {
      const n = Math.max(10, Math.min(lines.length, Math.floor(left / 80)));
      out.push(`${head} (first ${n} lines — read_file for the rest)\n${lines.slice(0, n).map((l, i) => `${i + 1}| ${l}`).join('\n')}`);
      left = Math.max(0, left - n * 80);
    }
  }
  return out.join('\n\n');
}

const clip = (s, n) => (String(s || '').length > n ? `${String(s).slice(0, n - 1)}…` : String(s || ''));
const stepLine = (s) => `${s.tool || s.name}${s.path ? ` ${s.path}` : s.detail ? ` ${clip(s.detail, 60)}` : ''}${s.ok === false ? ' (failed)' : ''}${s.ref ? ` [${s.ref}]` : ''}`;

function planLines(state) {
  const pending = state.pending || [];
  if (!pending.length) return null;
  const mark = (p, i) => (p.status === 'done'
    ? (p.verified === 'verified' ? '✓' : p.verified === 'partial' ? '✓~' : p.verified === 'not_tested' ? '✓?' : '✓')
    : i === pending.findIndex(x => x.status !== 'done') ? '→' : '·');
  return pending.slice(0, 12).map((p, i) => `${mark(p, i)} ${clip(p.name, 120)}${p.context?.length && p.status !== 'done' ? ` [${p.context.join(', ')}]` : ''}`).join('\n');
}

function commonLines(ctx, state) {
  const out = [];
  if (state.intent && state.intent !== state.objective) out.push(`Latest request: ${clip(state.intent, 300)}`);
  if (state.constraints?.length) out.push(`Constraints from the user (apply to every step, including edits):\n${state.constraints.slice(-8).map(c => `- ${clip(c.text, 200)}`).join('\n')}`);
  const plan = planLines(state);
  if (plan) out.push(`Plan:\n${plan}`);
  const done = (state.completed || []).slice(-6);
  if (done.length) out.push(`Done so far (latest ${done.length} of ${(state.completed || []).length}): ${done.map(stepLine).join('; ')}`);
  if (state.interrupted) out.push(`INTERRUPTED: ${state.interrupted.name ? `"${state.interrupted.name}"` : 'the last step'} did not finish (${state.interrupted.reason || 'stopped'}). Verify its effect before repeating it.`);
  if (state.lastError) out.push(`Last error: ${clip(state.lastError, 200)}`);
  if (ctx.relatedTasks?.length) out.push(`Related threads of yours: ${ctx.relatedTasks.map(t => `[${t.id}] ${clip(t.objective, 70)} (${t.status})`).join('; ')} — find_tasks(id) to open one if it is relevant.`);
  return out;
}

// The building loop (docs/plans/app-building.md), kept short: the budget is tight.
const PROJECT_LOOP = 'Loop: inspect (map, code_context, data_shape, cards) → plan steps naming their files and context ids, with a check → change a little → check → step_done with verified/not_tested. Keep project knowledge in context cards (write_card): architecture, conventions, where data lives. Report what is VERIFIED and what is NOT TESTED.';

/** The project's context cards, by id (kept in the task record when written or read). */
function cardLine(state) {
  const cards = (state.facts || []).filter(f => f.type === 'card').slice(-10);
  return cards.length ? `Context cards: ${cards.map(c => `card:${c.cardId} (${clip(c.title, 40)})`).join(', ')} — read_cards to read, name them in plan steps.` : null;
}

const RULES = 'Keep this record current with update_task: save a plan for multi-step work, mark steps done, set the next action, add constraints the user states and findings worth keeping. Saved results ([ref_…] ids) are read back with recall_ref — never repeat a search, read or command whose result is saved.';

export default {
  id: 'continuation',
  applies: (ctx) => !!ctx.continuation || !!ctx.isContinue,
  system: (ctx) => {
    const state = ctx.continuation;
    if (!state) {
      if (ctx.continueChoices?.length) {
        return `The user asked to continue, and ${ctx.continueChoices.length} unfinished threads are equally likely:\n${ctx.continueChoices.map(t => `- [${t.id}] ${clip(t.objective, 120)} — next: ${clip(t.nextAction, 80)}`).join('\n')}\nAsk which one to resume (name them briefly). Do not start work until the user chooses.`;
      }
      return 'The user asked to continue, but there is no saved active task for this conversation and assistant. Do not infer a project or source from an older forwarded artifact. Ask which work to resume.';
    }
    const rules = ctx.toolsOffered ? RULES : null;
    if (state.kind === 'investigation') {
      const cursors = (state.facts || []).filter(f => f.type === 'source_cursor').slice(-3);
      const findings = (state.facts || []).filter(f => f.type === 'finding').slice(-4);
      return [
        `ACTIVE INVESTIGATION [${state.id}] (${state.status}). ${ctx.isContinue ? 'Continue from the saved source positions; earlier forwarded projects are not the task.' : 'Use this saved investigation when relevant to the current request.'}`,
        `Objective: ${clip(state.objective || '(not recorded)', 300)}`,
        `Sources: ${cursors.length ? cursors.map(f => `${clip(f.title, 60)} [${f.sourceId}] next line ${f.nextLine}${f.nextChar ? ` character ${f.nextChar}` : ''} of ${f.totalLines}`).join('; ') : '(none read yet)'}.`,
        `Recent findings: ${findings.length ? findings.map(f => `${clip(f.text, 120)}${f.artifactId ? ` [${f.artifactId}]` : ''}`).join('; ') : '(none recorded yet)'}. Older saved findings: read_investigation_notes.`,
        ...commonLines(ctx, state),
        `Next: ${state.nextAction || 'Read the next bounded section.'}`,
        'After each useful section, save a concise sourced finding with save_investigation_finding or note_finding. Full source text remains in the Library or workspace; read by source ID and saved position. Do not treat a finding as a source quote or restart at line 1.',
        rules,
      ].filter(Boolean).join('\n');
    }
    if (state.kind === 'project') {
      return [
        `ACTIVE PROJECT WORK [${state.id}] (${state.status}). ${ctx.isContinue ? 'The current request to continue refers to this work, not to previously forwarded material.' : 'Use this saved work when the current request concerns this project.'}`,
        `Objective: ${state.objective || '(not recorded)'}`,
        `Project ID: ${state.projectId || '(not selected)'}; workspace ID: ${state.workspaceId || '(not selected)'}.`,
        `Saved step: ${state.currentStep ?? 0}.`,
        `Sources inspected: ${(state.facts || []).filter(f => f.type === 'source_cursor').slice(-5)
          .map(f => `${f.sourceKind === 'file' ? f.path : `artifact ${f.artifactId}`} next line ${f.nextLine}${f.nextChar ? ` character ${f.nextChar}` : ''} of ${f.totalLines}`).join('; ') || '(none)'}.`,
        ...commonLines(ctx, state),
        cardLine(state),
        `Next: ${state.nextAction || 'Review saved progress.'}`,
        'Use this workspace ID for work on this project. Do not create or switch projects unless the user explicitly requests it. Before editing code, use code_context on the symbol you change.',
        ctx.toolsOffered ? PROJECT_LOOP : null,
        rules,
      ].filter(Boolean).join('\n');
    }
    const findings = (state.facts || []).filter(f => f.type === 'finding').slice(-4);
    return [
      `ACTIVE TASK [${state.id}] (${state.status}). ${ctx.isContinue ? `The request to continue refers to this task${state.status === 'answered' ? ' — the last answer may have been cut short; carry on from where it ended' : ''}.` : 'This is the thread the current request belongs to.'}`,
      `Objective: ${clip(state.objective || '(not recorded)', 400)}`,
      ...commonLines(ctx, state),
      findings.length ? `Findings: ${findings.map(f => `${clip(f.text, 120)}${f.ref ? ` [${f.ref}]` : ''}`).join('; ')}` : null,
      `Next: ${state.nextAction || 'Answer the current request.'}`,
      rules,
    ].filter(Boolean).join('\n');
  },
  // Cards belong to project work: offered only there (the tool list stays short elsewhere).
  tools: (ctx) => allTools(ctx).filter(t => !CARD_TOOLS.has(t.name) || ctx.continuation?.kind === 'project' || !!ctx.continuation?.workspaceId),
};

const CARD_TOOLS = new Set(['write_card', 'read_cards']);

function allTools(ctx) {
  return [
    {
      name: 'update_task',
      brief: 'Keep the task record current: plan, step done, next action, constraint, finding, status.',
      description: 'Update the durable record of the current task (it survives restarts and is what "continue" resumes). plan: ordered remaining steps (replaces the plan) — for project work each step is an object { name, files: [paths], context: ["card:arch", entry ids, ref_…], notes, check } naming the context it needs and how it will be checked (task_context loads exactly that for the step; split big work into such steps). step_done takes verified (verified | partial | not_tested) and evidence. step_done: a plan step just completed (its text or number). next: the next concrete action. constraint: a rule the user stated that must hold for the rest of the task. finding: a short fact worth keeping (with source). status: done (task finished) | in_progress | blocked.',
      parameters: {
        type: 'object',
        properties: {
          plan: { type: 'array', items: {}, description: 'Steps: strings, or { name, files: ["src/…"], context: ["card:…"], notes, check } for project work' },
          step_done: { type: 'string' },
          verified: { type: 'string', enum: ['verified', 'partial', 'not_tested'], description: 'With step_done: verified = a check in THIS work passed (test, check_app, a run); partial; not_tested' },
          evidence: { type: 'string', description: 'With step_done: what showed it (the test, its result)' },
          next: { type: 'string' },
          constraint: { type: 'string' },
          finding: { type: 'string' },
          source: { type: 'string', description: 'Where the finding comes from' },
          status: { type: 'string', enum: ['done', 'in_progress', 'blocked'] },
        },
      },
      activity: () => tx('steps.updatingTheTaskRecord', 'Updating the task record'),
      async run(args) {
        if (!ctx.continuation?.id) return 'There is no active task record in this conversation (small talk is not recorded). Nothing to update.';
        const said = [];
        let next = await updateContinuation(ctx.continuation.id, (t) => {
          const patch = {};
          let pending = (t.pending || []).slice();
          if (Array.isArray(args.plan) && args.plan.length) {
            const kept = pending.filter(p => p.status === 'done');
            pending = [...kept, ...args.plan.map(planStep).filter(Boolean).slice(0, 20)]
              .map((p, seq) => ({ ...p, seq }));
            said.push(`plan of ${pending.length - kept.length} step(s)`);
          }
          if (args.step_done) {
            const n = parseInt(args.step_done, 10);
            const want = String(args.step_done).toLowerCase();
            const i = Number.isFinite(n) && String(n) === String(args.step_done).trim()
              ? pending.findIndex(p => p.seq === n - 1 || p.seq === n)
              : pending.findIndex(p => p.status !== 'done' && (p.name.toLowerCase().includes(want) || want.includes(p.name.toLowerCase())));
            const at = i >= 0 ? i : pending.findIndex(p => p.status !== 'done');
            if (at >= 0) {
              const verified = ['verified', 'partial', 'not_tested'].includes(args.verified) ? args.verified : null;
              pending[at] = { ...pending[at], status: 'done', ...(verified ? { verified } : {}), ...(args.evidence ? { evidence: clip(args.evidence, 200) } : {}) };
              said.push(`step done${verified ? ` (${verified.replace('_', ' ')})` : ''}: ${pending[at].name}`);
            }
            patch.completed = [...(t.completed || []), { tool: 'step', detail: clip(at >= 0 ? pending[at].name : args.step_done, 160) }].slice(-40);
            patch.currentStep = (t.currentStep || 0) + 1;
          }
          patch.pending = pending;
          const open = pending.find(p => p.status !== 'done');
          if (args.next) { patch.nextAction = clip(args.next, 300); said.push('next action'); }
          else if (open) patch.nextAction = open.name;
          if (args.constraint) {
            const c = clip(args.constraint, 300);
            if (!(t.constraints || []).some(x => x.text.toLowerCase() === c.toLowerCase())) {
              patch.constraints = [...(t.constraints || []), { text: c, at: new Date().toISOString(), by: 'assistant' }].slice(-16);
            }
            said.push('constraint');
          }
          if (args.status === 'done') { patch.status = 'complete'; patch.interrupted = null; said.push('task complete'); }
          else if (args.status === 'blocked') { patch.status = 'paused'; said.push('blocked'); }
          else if (args.status === 'in_progress') patch.status = 'running';
          if (open || args.status === 'in_progress') patch.interrupted = t.interrupted && !args.step_done ? t.interrupted : null;
          return patch;
        });
        if (args.finding) { next = await recordFinding(next, { text: args.finding, source: args.source || null }) || next; said.push('finding'); }
        ctx.continuation = next;
        return said.length ? `Task record updated: ${said.join(', ')}. Next: ${next.nextAction || '(none)'}` : 'Nothing to update — give plan, step_done, next, constraint, finding or status.';
      },
    },
    {
      name: 'write_card',
      brief: 'Save a context card about this project (your own notes, by id).',
      description: `Create or replace a project context card — knowledge you will need again: the architecture, conventions, where data lives and its shape, a decision and why, how to test. At most ${CARD_MAX} characters; Claudish lines are fine. Saved in the workspace (${CARD_DIR}/<id>.md, recorded, undoable); name it in plan steps as context: ["card:<id>"]. Update a card when the project changes instead of adding a new one.`,
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Short id, e.g. arch, data-model, testing' },
          title: { type: 'string' },
          kind: { type: 'string', enum: CARD_KINDS },
          body: { type: 'string' },
          workspace_id: { type: 'string', description: 'Default: the task\'s workspace' },
        },
        required: ['title', 'body'],
      },
      activity: (a) => tx('steps.writingCard', 'Writing the card {{p1}}', { p1: a?.title || a?.id || '' }),
      async run(args) {
        const ws = args.workspace_id || ctx.continuation?.workspaceId;
        if (!ws) return 'No workspace: select one (select_workspace / open_app) or pass workspace_id.';
        try {
          const r = await writeCard(ws, args, { actor: ctx.assistant?.name || 'assistant' });
          if (ctx.continuation?.id) {
            ctx.continuation = await updateContinuation(ctx.continuation.id, t => ({
              facts: [...(t.facts || []).filter(f => !(f.type === 'card' && f.cardId === r.id)), { type: 'card', cardId: r.id, title: String(args.title || r.id).slice(0, 80) }].slice(-60),
            }));
          }
          return `Card card:${r.id} saved (${r.path} in workspace ${ws}). Name it in plan steps: context: ["card:${r.id}"].`;
        } catch (e) { return e?.message || 'Could not save the card.'; }
      },
    },
    {
      name: 'read_cards',
      brief: 'List this project\'s context cards, or read some by id.',
      description: 'Without ids: the cards of the workspace (id, title, kind, when updated). With ids: their text. Read the cards first when you come back to a project.',
      parameters: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } }, workspace_id: { type: 'string' } } },
      activity: () => tx('steps.readingCards', 'Reading the project cards'),
      async run(args) {
        const ws = args.workspace_id || ctx.continuation?.workspaceId;
        if (!ws) return 'No workspace: select one or pass workspace_id.';
        const ids = Array.isArray(args.ids) && args.ids.length ? args.ids : listCards(ws);
        if (!ids.length) return `No context cards in workspace ${ws} yet. write_card saves one (architecture, conventions, data, how to test).`;
        const cards = (await Promise.all(ids.slice(0, 12).map(id => readCard(ws, id)))).filter(Boolean);
        if (ctx.continuation?.id && cards.length) {
          ctx.continuation = await updateContinuation(ctx.continuation.id, t => {
            const known = new Set((t.facts || []).filter(f => f.type === 'card').map(f => f.cardId));
            const add = cards.filter(c => !known.has(c.id)).map(c => ({ type: 'card', cardId: c.id, title: c.title }));
            return add.length ? { facts: [...(t.facts || []), ...add].slice(-60) } : {};
          });
        }
        if (!(Array.isArray(args.ids) && args.ids.length)) return cards.map(c => `card:${c.id} · ${c.title} · ${c.kind}${c.updated ? ` · ${c.updated.slice(0, 10)}` : ''}`).join('\n');
        return cards.map(c => `[card:${c.id}] ${c.title} (${c.kind})\n${c.body}`).join('\n\n') || 'None of those cards exist.';
      },
    },
    {
      name: 'task_context',
      brief: 'Load the context one task step needs (its files, notes, the rules in force).',
      description: 'For the current step of the task (or step n): the files it names — each with its revision, the small ones whole and the big ones in part — its notes, and the constraints in force. Load ONLY this for the step instead of re-reading the project; then work, update_task(step_done), task_context for the next.',
      parameters: { type: 'object', properties: { step: { type: 'integer', description: 'Step number (default: the first not done)' } } },
      activity: () => tx('steps.loadingTaskContext', 'Loading what this step needs'),
      async run(args) {
        const t = ctx.continuation?.id ? await getContinuation(ctx.continuation.id) : null;
        if (!t) return 'No active task. Save a plan with update_task first.';
        const pending = t.pending || [];
        const step = args.step != null ? pending.find(p => p.seq === args.step - 1) : pending.find(p => p.status !== 'done');
        if (!step) return 'Every step is done (or there is no plan yet).';
        return taskContextText(t, step);
      },
    },
    {
      name: 'recall_ref',
      brief: 'Read a saved message, tool result or finding by its id.',
      description: 'Read back exactly what an earlier step produced, by its reference id ([ref_…] or msg:… in the task record, or "recall_ref id=…" in a shortened result) — instead of running the tool again or guessing. Paged with offset. Without id: list this task\'s saved references.',
      parameters: { type: 'object', properties: { id: { type: 'string' }, offset: { type: 'integer' }, task: { type: 'string', description: 'Another task id (from find_tasks) to list its references' } } },
      activity: () => tx('steps.readingASavedResult', 'Reading a saved result'),
      async run(args) {
        const scope = { assistantId: ctx.assistant?.id, roomId: ctx.roomId };
        if (!args.id) {
          const taskId = args.task || ctx.continuation?.id;
          const task = taskId ? await getContinuation(taskId) : null;
          if (!task || !canSeeTask(task, scope)) return 'No task to list references for.';
          const refs = await listTaskRefs(task.id, { from: Math.max(0, (task.currentStep || 0) - 20), limit: 30 });
          return refs.length ? refs.map(r => `[${r.id}] ${r.kind}${r.ok ? '' : ' (failed)'} · ${r.label || r.tool || ''}${r.chars ? ` · ${r.chars} chars` : ''}`).join('\n') : 'No saved references yet.';
        }
        const ref = await getTaskRef(String(args.id));
        if (!ref) return `No saved reference ${args.id}.`;
        const task = await getContinuation(ref.continuationId);
        if (!canSeeTask(task, scope)) return 'That reference belongs to a task you cannot see.';
        if (ref.kind === 'message') {
          const m = await getMessage(ref.pointer.messageId).catch(() => null);
          if (!m) return `The message ${ref.pointer.messageId} was deleted.`;
          return `${m.role === 'assistant' ? 'Reply' : 'User message'} ${m.id}:\n${String(m.originalText || '').slice(0, 6000)}`;
        }
        const from = Math.max(0, parseInt(args.offset, 10) || 0);
        const text = String(ref.content || '');
        const page = text.slice(from, from + 6000);
        const head = `${ref.kind === 'finding' ? 'Finding' : `Result of ${ref.label || ref.tool}`}${ref.ok ? '' : ' (the step failed)'} · saved ${ref.createdAt?.slice(0, 16)}${ref.chars > text.length ? ` · first ${text.length} of ${ref.chars} chars were kept` : ''}`;
        const fileNote = ref.pointer?.path && ['read_file', 'code_context'].includes(ref.tool) ? '\n(The file may have changed since; read_file shows the current text.)' : '';
        return `${head}${fileNote}\n${page}${from + 6000 < text.length ? `\n[… more: recall_ref id=${ref.id} offset=${from + 6000}]` : ''}`;
      },
    },
    {
      name: 'find_tasks',
      brief: 'Your other threads of work (this room, and rooms the user has).',
      description: 'List or open this assistant\'s task records: objective, status, plan, constraints, next action. query filters by words. id opens one (its saved references are read with recall_ref task=<id>). Only your own tasks in conversations the user can see are listed.',
      parameters: { type: 'object', properties: { query: { type: 'string' }, id: { type: 'string' } } },
      activity: () => tx('steps.lookingAtSavedTasks', 'Looking at saved tasks'),
      async run(args) {
        const scope = { assistantId: ctx.assistant?.id, roomId: ctx.roomId };
        if (args.id) {
          const t = await getContinuation(String(args.id));
          if (!t || !canSeeTask(t, scope)) return 'No such task you can see.';
          const findings = await listInvestigationFindings(t.id, { from: 0, limit: 5 }).catch(() => ({ findings: [] }));
          return [
            `[${t.id}] ${t.kind} · ${t.status}${t.roomId !== ctx.roomId ? ' · in another conversation' : ''} · updated ${t.updatedAt?.slice(0, 16)}`,
            `Objective: ${clip(t.objective, 400)}`,
            ...commonLines({}, t),
            findings.findings?.length ? `Findings: ${findings.findings.map(f => clip(f.text, 120)).join('; ')}` : null,
            `Next: ${t.nextAction || '—'}`,
          ].filter(Boolean).join('\n');
        }
        const want = String(args.query || '').toLowerCase().split(/\s+/).filter(w => w.length > 2);
        const rows = (await listContinuations({ assistantId: ctx.assistant?.id, limit: 60 }))
          .filter(t => canSeeTask(t, scope))
          .filter(t => !want.length || want.some(w => `${t.objective} ${t.intent}`.toLowerCase().includes(w)))
          .sort((a, b) => (a.roomId === ctx.roomId ? 0 : 1) - (b.roomId === ctx.roomId ? 0 : 1));
        if (!rows.length) return 'No saved tasks match.';
        return rows.slice(0, 15).map(t => `[${t.id}] ${t.status}${isUnfinished(t) ? ' · unfinished' : ''}${t.roomId !== ctx.roomId ? ' · other conversation' : ''} · ${clip(t.objective, 90)} — next: ${clip(t.nextAction, 70)}`).join('\n');
      },
    },
  ];
}
