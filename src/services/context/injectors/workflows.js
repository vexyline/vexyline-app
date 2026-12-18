import { findRunner, targetParam } from '../../runner/pick';
import { secretsFor, redact } from '../../secrets/envSecrets';
import { t as tx } from '../../../i18n';
/**
 * Workflows and workspaces for assistants (Commands switched on).
 *
 *   list_workflows · run_workflow (engine: ONE approval card, run records)
 *   create_workflow (a routine that worked → a workflow entry)
 *   run_script     (a quick js/python run in the in-app sandbox, or sh on a machine)
 *   sync_workspace · workspace_history · undo_change · checkpoint · restore_checkpoint
 *
 * There is NO tool to approve a routine: only the user can, in the app.
 */
import { appGetState, appDispatchAction as appDispatch } from '../../appState';
import { loadKey } from '../../llm/secrets';
import { runnerRun } from '../../runner/client';
import { approveCommand, approvalModeOf, approvalNote, needsApproval } from '../../approvals';
import { addArtifact, patchArtifact } from '../../../store/slices/notebookSlice';
import { canAccess } from '../../../features/notebook/access';
import { parseWorkflow, planWorkflow, workflowMarkdown } from '../../workflows/workflow';
import { runWorkflow, workspaceMatches } from '../../workflows/engine';
import { runInSandbox, sandboxAvailable } from '../../exec/sandbox';
import { push, pull, remoteName, syncBoth } from '../../workspace/sync';
import { history, undoChangeSet, checkpoint, restoreCheckpoint, changeDiff, previewUndo } from '../../workspace/journal';
import { afterSync } from '../../workflows/scheduler';
import { currentBuildTargets, buildOn } from '../../apps/buildRun';
import { bevyRecipe, whyText } from '../../../features/apps/build';
import { generateLocalId } from '../../../utils/guestId';
import { writeTracked, newChangeSet } from '../../workspace/journal';
import { ensureProject, ensureWorkspace, getProject, listWorkspaces as listWorkspaceRecords } from '../../../db/workspaces';
import { ageOf, writeResult, sandboxTiming } from '../../workspace/toolText';
import { readFile } from '../../workspace/storage';
import { getChatContinuation, listContinuations, patchContinuation } from '../../../db/continuation';
import { bindProjectWorkspace, prepareProjectContinuation, recordProjectAction } from '../projectContinuation';

const NEEDS_COMMANDS = 'Running on a machine needs Commands switched on for this assistant (its settings → Commands). The in-app sandbox (js / python) works without it.';

const runners = () => (appGetState().connections?.connections || []).filter(c => c.kind === 'runner');
const pickRunner = (name) => findRunner(runners(), name);
const workflowsFor = (ctx) => (appGetState().notebook?.artifacts || [])
  .filter(a => a.type === 'workflow' && canAccess(a, { assistantId: ctx.assistant?.id, roomId: ctx.roomId }));
const wsFor = (ctx, name) => {
  const active = ctx.continuation?.workspaceId;
  if (!name && active) return workspaceMatches(active)[0] || null;
  const matches = workspaceMatches(name);
  const found = matches.length === 1 ? matches[0] : null;
  return ctx.isContinue && active && found?.id !== active ? null : found;
};
const O = (props, required = []) => ({ type: 'object', properties: props, required });

/** A run that could not start (inputs missing) or paused at a question → what to ask. */
function needsText(r) {
  if (r?.status === 'needs_input') {
    return `Not started — it needs: ${r.inputs.map(d => `${d.name} (${d.label}${d.choices ? `; one of ${d.choices.join(', ')}` : d.type === 'number' ? '; a number' : ''})`).join(', ')}. Ask the user, then call run_workflow again with inputs.`;
  }
  if (r?.status === 'waiting' && r.awaiting) {
    const d = r.awaiting;
    return `${r.summary} Ask the user: "${d.label}"${d.choices ? ` (${d.choices.join(' / ')})` : ''}, then call resume_workflow with inputs { ${d.name}: … }. The workflow panel also shows the question.`;
  }
  return null;
}

export default {
  id: 'workflows',
  // EVERY assistant: the sandbox is safe. Anything touching a MACHINE needs
  // Commands switched on (checked per tool, and again by the engine).
  applies: (ctx) => !!ctx.assistant,
  system: (ctx) => (ctx.toolsOffered
    ? `Scripts & workflows: list_workspaces exposes stable project/workspace IDs; create_workspace + write_file make project files; run_script runs js/python in the in-app sandbox (${sandboxAvailable() ? 'available' : 'not running here right now'}), where python can import other workspace files and js can require() them; create_workflow chains steps, and a step can use the previous step's output with {{prev.stdout}}. Machines (${ctx.assistant?.commands === true ? runners().map(r => r.label).join(', ') || 'none added' : 'need Commands switched on'}): sh steps, sync_workspace. Workspace changes are journaled: workspace_history / undo_change / checkpoint.`
    : null),
  tools: (ctx) => [
    {
      name: 'create_workspace', brief: 'A new, empty workspace (a folder of files) for scripts or a project.',
      description: 'Create an empty workspace (it appears in the Library). Then write_file adds files; workflows can use it with "Workspace: <name>".',
      parameters: O({ name: { type: 'string' }, project_id: { type: 'string', description: 'Existing project ID; omit to create a project.' }, project_name: { type: 'string', description: 'Label for a new or existing project.' }, allow_same_name: { type: 'boolean', description: 'true: create it even though a workspace with this name exists (a deliberate copy).' } }, ['name']),
      activity: () => tx('steps.creatingAWorkspace', 'Creating a workspace'),
      async run(args) {
        const name = String(args.name || 'Scripts').slice(0, 60);
        if (!args.allow_same_name) {
          const same = (await listWorkspaceRecords({})).filter(w => String(w.displayName).trim().toLowerCase() === name.trim().toLowerCase());
          if (same.length) return `A workspace called "${name}" already exists: ${same.map(w => `${w.id} (made ${ageOf(w.createdAt)})`).join(', ')}. Nothing was created. To keep working in it: select_workspace(workspace_id). For a deliberate second copy: create_workspace again with allow_same_name: true.`;
        }
        if (ctx.isContinue) return ctx.continuation?.workspaceId
          ? `Continue in workspace ${ctx.continuation.workspaceId}; create_workspace cannot switch projects for this request.`
          : ctx.continuation
            ? `The active objective is saved, but no workspace is selected yet: ${ctx.continuation.objective}. Ask which workspace to use before creating one.`
            : 'No active project was saved for this conversation. Ask which workspace to resume; do not create one for "Continue".';
        const workspaceId = `ws_${generateLocalId()}`;
        const projectId = args.project_id || `project_${generateLocalId()}`;
        if (args.project_id) {
          const existing = await getProject(projectId);
          if (!existing) return `No project with ID "${projectId}". Create the project first or omit project_id.`;
          if (args.project_name && args.project_name !== existing.displayName) await ensureProject({ id: projectId, displayName: args.project_name });
        } else {
          await ensureProject({ id: projectId, displayName: args.project_name || name });
        }
        await ensureWorkspace({ id: workspaceId, projectId, displayName: name, rootKey: workspaceId });
        if (!ctx.continuation && ctx.roomId && ctx.assistant?.id) {
          ctx.continuation = await prepareProjectContinuation({
            roomId: ctx.roomId, assistantId: ctx.assistant.id,
            text: ctx.turnText || `Build project ${name} in a workspace`,
          });
        }
        ctx.continuation = await bindProjectWorkspace(ctx.continuation, { id: workspaceId, projectId });
        appDispatch(addArtifact({ id: `art_${workspaceId}`, type: 'workspace', title: name, projectId, workspaceId, origin: 'assistant',
          createdAt: new Date().toISOString(), roomId: ctx.roomId, assistantId: ctx.assistant?.id || null, preview: 'Empty workspace', content: `Workspace "${name}".` }));
        return `Created workspace "${name}" (workspace_id=${workspaceId}, project_id=${projectId}). Add files with write_file using the workspace ID.`;
      },
    },
    {
      name: 'list_workspaces', brief: 'List projects and their workspaces with stable IDs.',
      description: 'List durable project/workspace identities. Use workspace_id in later file, sync, checkpoint, and workflow calls; display names can duplicate.',
      parameters: O({ project_id: { type: 'string' } }),
      activity: () => tx('steps.listingWorkspaces', 'Listing workspaces'),
      async run(args) {
        const rows = await listWorkspaceRecords({ projectId: args.project_id || null });
        if (!rows.length) return 'No durable workspaces yet. create_workspace creates one.';
        // Same names are allowed (a copy to compare is legitimate): the age tells them apart.
        const counts = new Map();
        rows.forEach(w => counts.set(w.displayName, (counts.get(w.displayName) || 0) + 1));
        return rows.map(w => `${w.id} · project ${w.projectId} · ${w.displayName} · made ${ageOf(w.createdAt)}${counts.get(w.displayName) > 1 ? ' · (same name as another)' : ''}`).join('\n');
      },
    },
    {
      name: 'select_workspace', brief: 'Bind the current project work to an existing workspace.',
      description: 'Select a workspace by stable ID for this conversation. A bare Continue keeps the workspace already saved and cannot switch it.',
      parameters: O({ workspace_id: { type: 'string' } }, ['workspace_id']),
      activity: () => tx('steps.selectingTheWorkspace', 'Selecting the workspace'),
      async run(args) {
        if (ctx.isContinue && !ctx.continuation?.workspaceId) return 'No workspace is selected for the saved objective. Ask the user which workspace to resume.';
        const ws = wsFor(ctx, args.workspace_id);
        if (!ws) return 'No matching workspace for this request. Use list_workspaces; a bare Continue cannot switch projects.';
        if (!ctx.continuation && ctx.roomId && ctx.assistant?.id) {
          ctx.continuation = await prepareProjectContinuation({
            roomId: ctx.roomId, assistantId: ctx.assistant.id,
            text: ctx.turnText || `Work on project ${ws.name} in workspace ${ws.id}`,
          });
        }
        ctx.continuation = await bindProjectWorkspace(ctx.continuation, ws);
        return `Selected workspace ${ws.id} (project ${ws.projectId}) for the current objective.`;
      },
    },
    {
      name: 'save_project_plan', brief: 'Save the current project steps for later continuation.',
      description: 'Store a bounded ordered plan for the active objective and workspace. These are pending steps, not executable workflow steps; completed actions are recorded separately.',
      parameters: O({ steps: { type: 'array', items: { type: 'string' } } }, ['steps']),
      activity: () => tx('steps.savingProjectSteps', 'Saving project steps'),
      async run(args) {
        if (!ctx.continuation) return 'No active project work is saved in this conversation. Select or create a workspace first.';
        const steps = (Array.isArray(args.steps) ? args.steps : []).map(x => String(x).trim()).filter(Boolean).slice(0, 20);
        if (!steps.length) return 'Give at least one pending step.';
        ctx.continuation = await patchContinuation(ctx.continuation.id, {
          pending: steps.map((name, seq) => ({ seq, name, status: 'pending' })),
          nextAction: steps[0], status: 'running',
        });
        return `Saved ${steps.length} pending step(s) for workspace ${ctx.continuation.workspaceId || '(not selected)'}.`;
      },
    },
    {
      name: 'write_file', brief: 'Create or replace a file in a workspace (recorded, undoable).',
      description: 'Write a whole file into a workspace (creates it, or replaces it). Every write is recorded in the workspace history and can be undone. In the sandbox, python can import these files and js can require() them. A file too long for one call: write its first part, then the next parts with append: true (each call says the new size) — never one huge call.',
      parameters: O({
        workspace: { type: 'string', description: 'Display name (legacy; must be unique).' }, workspace_id: { type: 'string', description: 'Stable workspace ID (preferred).' },
        path: { type: 'string', description: 'e.g. scripts/make_value.py' }, content: { type: 'string' },
        base_revision: { type: 'string', description: 'Replacing a file you read: its revision (from read_file / an earlier write). If the file changed since, nothing is written.' },
        request_id: { type: 'string', description: 'Optional: the same id on a retry returns the first result instead of writing twice.' },
        append: { type: 'boolean', description: 'true: add content to the END of the file (the next part of a long file). Default false: replace.' },
      }, ['path', 'content']),
      activity: (a) => tx('steps.writing2', 'Writing {{p1}}', { p1: a?.path || 'a file' }),
      async run(args, turn) {
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return `No workspace "${args.workspace_id || args.workspace}". Use list_workspaces and pass workspace_id.`;
        ctx.continuation = await bindProjectWorkspace(ctx.continuation, ws);
        ctx.changeSet = ctx.changeSet || newChangeSet();
        const part = String(args.content ?? '');
        if (!part && !args.append) return `Nothing arrived in content (0 characters) for ${args.path} — nothing was written. If the call was long it may have been cut: send the file in parts (append: true for the parts after the first).`;
        // Appending: the next part of a long file, joined as it is.
        const before = args.append ? (await readFile(ws.id, args.path).catch(() => null)) : null;
        const text = args.append ? `${before ?? ''}${part}` : part;
        const r = await writeTracked(ws.id, args.path, text, {
          changeSet: ctx.changeSet, label: `${ctx.assistant?.name || 'Assistant'}: files`, actor: ctx.assistant?.name || 'assistant',
          baseRevision: args.base_revision || null, requestId: args.request_id || null,
        });
        if (r.changed) ctx.continuation = await recordProjectAction(ctx.continuation, { tool: args.append ? 'append_file' : 'write_file', path: args.path });
        const head = writeResult(ws, args.path, r);
        const content = args.append && r.changed ? `${head} Appended ${part.length} characters; the file now has ${text.length} characters.` : `${head}${r.changed ? ` (${text.length} characters)` : ''}`;
        // The step opens this change's diff (round 33 C3).
        if (r.changed && r.changeSet) turn?.inspect?.({ kind: 'diff', workspaceId: ws.id, path: args.path, changeSet: r.changeSet, changeId: r.changeId || null });
        // What it wrote is in its working set (current): no reading it back.
        if (r.changed) turn?.workingSet?.update(ws.id, args.path, text, { revision: r.revision, created: true, around: [Math.max(1, (before ?? '').split('\n').length), text.split('\n').length] });
        return content;
      },
    },
    {
      name: 'list_workflows', brief: 'Saved workflows (routines).',
      description: 'List saved workflows: id, title, machine, workspace, trigger, steps.',
      parameters: O({}), activity: () => tx('steps.lookingAtWorkflows', 'Looking at workflows'),
      async run() {
        const list = workflowsFor(ctx);
        if (!list.length) return 'No workflows yet. create_workflow saves one.';
        return list.map((a) => {
          const w = parseWorkflow(a.content);
          const ins = w.inputs.map(d => `${d.name}${d.default ? `=${d.default}` : ''}`).join(', ');
          const asks = w.steps.map((st, i) => (st.ask ? `step ${i + 1} asks ${st.ask.name}` : null)).filter(Boolean).join(', ');
          return `${a.id} · ${w.title} · ${w.machine || '—'} · ${w.workspaceId || w.workspace || '—'} · ${w.trigger.label} · ${w.steps.length} steps${ins ? ` · inputs: ${ins}` : ''}${asks ? ` · ${asks}` : ''}${a.routine?.approvedHash ? ' · routine' : ''}`;
        }).join('\n');
      },
    },
    {
      name: 'plan_workflow', brief: 'Inspect a workflow execution plan before running it.',
      description: 'Expand a saved workflow into ordered bounded steps, dependencies, targets, timeouts, retryability, and approval requirements. This does not execute anything.',
      parameters: O({ id: { type: 'string' } }, ['id']),
      activity: () => tx('steps.planningWorkflowSteps', 'Planning workflow steps'),
      async run(args) {
        const a = workflowsFor(ctx).find(x => x.id === args.id);
        if (!a) return 'No workflow with that id (list_workflows).';
        const plan = planWorkflow(parseWorkflow(a.content));
        return [`${plan.title} · ${plan.steps.length} planned step(s) · ${plan.valid ? 'valid' : 'invalid'}`, ...plan.steps.map(s => `${s.id} ${s.name} · ${s.target} · depends on ${s.dependsOn.join(',') || 'none'} · ${s.timeoutSeconds}s · ${s.requiresApproval ? 'approval' : 'no approval'} · ${s.retryable ? 'retryable' : 'not retryable'}`)].join('\n');
      },
    },
    {
      name: 'run_workflow', brief: 'Run a saved workflow (the user approves the list of steps once).',
      description: 'Run a saved workflow step by step (sh steps on a machine, js/python in the in-app sandbox, sync steps). The user approves the whole list once. Returns each step\'s exit and output. Pass inputs by name; if some are required and unknown, the result says which — ask the user, then run again. A step that asks a question PAUSES the run until the user answers (in the workflow panel, or tell you — then resume_workflow with inputs). If a machine does not answer, nothing runs: say so and ask whether to try again or run here (run_here: true runs js/python in the sandbox and skips machine-only steps) — never decide that alone.',
      parameters: O({ id: { type: 'string' }, inputs: { type: 'object', description: 'Values for the workflow inputs (and answers to steps that ask), by name. Missing ones use their defaults.' }, run_here: { type: 'boolean', description: 'Only after the user chose it: run on the phone (sandbox) instead of the machine.' } }, ['id']),
      activity: () => tx('steps.waitingForYourApprovalOf', 'Waiting for your approval of a workflow'),
      async run(args, turn) {
        const a = workflowsFor(ctx).find(x => x.id === args.id);
        if (!a) return 'No workflow with that id (list_workflows).';
        const r = await runWorkflow(a, { trigger: 'assistant', roomId: ctx.roomId, assistant: ctx.assistant, signal: turn.signal, onActivity: ctx.onActivity, inputs: args.inputs || {}, override: args.run_here ? { local: true } : null });
        if (r?.status === 'unreachable') return `${r.summary} Nothing ran. Ask the user: try again later, or run it here on the phone (run_here: true — machine-only steps are skipped)?`;
        const asked = needsText(r);
        if (asked) return asked;
        return {
          content: `${r.summary}\n\n${(r.steps || []).map((x, i) => `## ${i + 1}. ${x.name} (${x.where}) — exit ${x.exit}${x.attempts > 1 ? ` after ${x.attempts} tries` : ''}\n${[x.stdout, x.stderr && `stderr: ${x.stderr}`].filter(Boolean).join('\n').slice(-1500) || '(no output)'}${x.output?.id ? `\noutput_id: ${x.output.id} (use read_command_output/search_command_output)` : ''}`).join('\n\n')}`,
          trail: { from: 'workflow', steps: (r.steps || []).map(x => ({ relation: `exit ${x.exit}`, title: x.name })) },
        };
      },
    },
    {
      name: 'list_continuations', brief: 'List paused or completed project work.',
      description: 'Show durable workflow continuation state, including the current step and next safe action after an app or context restart.',
      parameters: O({ workspace_id: { type: 'string' }, project_id: { type: 'string' } }),
      activity: () => tx('steps.loadingContinuationState', 'Loading continuation state'),
      async run(args) {
        const active = await getChatContinuation(ctx.roomId, ctx.assistant?.id);
        const rows = await listContinuations({ workspaceId: args.workspace_id, projectId: args.project_id,
          roomId: ctx.roomId, assistantId: ctx.assistant?.id, limit: 10 });
        if (!rows.length) return 'No saved continuation state.';
        return rows.map(x => `${x.id === active?.id ? 'ACTIVE ' : ''}${x.id} · ${x.status} · step ${Number(x.currentStep || 0) + 1} · ${x.nextAction || 'no pending action'}${x.workspaceId ? ` · workspace ${x.workspaceId}` : ''}`).join('\n');
      },
    },
    {
      name: 'resume_workflow', brief: 'Resume a workflow from its persisted step.',
      description: 'Resume a previously interrupted or paused workflow from the recorded step. The user approves the resumed workflow before machine actions run.',
      parameters: O({ id: { type: 'string' }, inputs: { type: 'object', description: 'Values for the workflow inputs (and answers to steps that ask), by name. Missing ones use their defaults.' } }, ['id']),
      activity: () => tx('steps.preparingTheSavedWorkflowContinuation', 'Preparing the saved workflow continuation'),
      async run(args, turn) {
        const a = workflowsFor(ctx).find(x => x.id === args.id);
        if (!a) return 'No workflow with that id (list_workflows).';
        const r = await runWorkflow(a, { trigger: 'assistant', resume: true, roomId: ctx.roomId, assistant: ctx.assistant, signal: turn.signal, onActivity: ctx.onActivity, inputs: args.inputs || {} });
        return needsText(r) || `${r.summary}\nContinuation state was updated for workflow ${a.id}.`;
      },
    },
    {
      name: 'create_workflow', brief: 'Save a routine as a workflow.',
      description: 'Save steps as a reusable workflow (a Library entry the user can read, edit, run, and — only they — turn into an automatic routine). steps: [{name, lang: sh|js|python, command, target?, onFailure?: continue, retries?, action?: "sync push"}] — or a CAPABILITY step {name, capability: "image-generation", inputs: {prompt, references: ["id:identity", "id:environment"], folder, size, title}} that runs what you can do as a tool, in the app (its output: request id, model, output ids, review: candidate — never an approval). inputs: ["city = Valparaíso — The city", "days (number) = 3", "mode (fast|full) = fast"] are values the user gives when running; code reads them as environment variables INPUT_CITY… (sandbox: INPUTS). A step with ask: "confirm (yes|no) — Deploy now?" pauses the run until answered. Use steps that worked.',
      parameters: O({
        title: { type: 'string' }, machine: { type: 'string' }, workspace: { type: 'string' }, workspace_id: { type: 'string', description: 'Stable workspace ID (preferred).' },
        trigger: { type: 'string', description: 'manual (default) · every 6h · daily 09:00 · after sync — the USER decides whether it runs by itself' },
        steps: { type: 'array', items: { type: 'object' } }, notes: { type: 'string' },
        inputs: { type: 'array', items: { type: 'string' }, description: 'Input lines: "name (type) = default — label"' },
        as_new: { type: 'boolean', description: 'Only when the user asked for a separate copy of an existing workflow' },
      }, ['title', 'steps']),
      activity: () => tx('steps.savingAWorkflow', 'Saving a workflow'),
      async run(args) {
        const steps = (args.steps || []).filter(s => s.capability || String(s.command || s.action || '').trim());
        if (!steps.length) return 'A workflow needs at least one step.';
        // One workflow per routine: a second with the same title is a mistake (round 33 B7).
        const same = workflowsFor(ctx).find(a => String(a.title || '').trim().toLowerCase() === String(args.title || '').trim().toLowerCase());
        if (same && !args.as_new) return `A workflow called "${same.title}" already exists (id ${same.id}). Change it with update_workflow(id: "${same.id}", …) — do not make a second one. (as_new: true only if the user asked for a separate copy.)`;
        const id = generateLocalId();
        const content = workflowMarkdown({ ...args, workspace: args.workspace_id ? null : args.workspace, workspaceId: args.workspace_id, steps, inputs: args.inputs || [] });
        appDispatch(addArtifact({ id, type: 'workflow', title: String(args.title).slice(0, 80), content, createdAt: new Date().toISOString(), roomId: ctx.roomId, assistantId: ctx.assistant?.id || null }));
        return `Saved workflow "${args.title}" (${steps.length} steps) — id ${id}. The user can open it in the Library, run it, and decide whether it runs by itself.`;
      },
    },
    {
      name: 'update_workflow', brief: 'Change an existing workflow (steps, title, inputs…).',
      description: 'Change a saved workflow IN PLACE (list_workflows gives ids) — the way to fix or extend one; never create a second. Pass only what changes: steps replaces all steps (give the full new list), or edit_step { index (1-based), command?, name?, lang?, target? } changes one. A routine the user approved must be approved again after a change.',
      parameters: O({
        id: { type: 'string' }, title: { type: 'string' }, machine: { type: 'string' }, workspace_id: { type: 'string' }, trigger: { type: 'string' },
        steps: { type: 'array', items: { type: 'object' } }, edit_step: { type: 'object' }, notes: { type: 'string' }, inputs: { type: 'array', items: { type: 'string' } },
      }, ['id']),
      activity: () => tx('steps.updatingWorkflow', 'Changing a workflow'),
      async run(args) {
        const a = workflowsFor(ctx).find(x => x.id === args.id) || workflowsFor(ctx).find(x => String(x.title || '').toLowerCase() === String(args.id || '').toLowerCase());
        if (!a) return `No workflow "${args.id}". list_workflows shows them.`;
        const w = parseWorkflow(a.content);
        let steps = w.steps.map(st => ({
          name: st.name, lang: st.lang, command: st.kind === 'sync' ? undefined : st.command, target: st.target || undefined,
          onFailure: st.onFailure === 'continue' ? 'continue' : undefined, retries: st.retries || undefined,
          action: st.kind === 'sync' ? `sync ${st.direction}${st.paths?.length ? ` ${st.paths.join(' ')}` : ''}` : undefined, ask: st.ask || undefined,
        }));
        if (Array.isArray(args.steps) && args.steps.length) steps = args.steps.filter(st => String(st.command || st.action || '').trim());
        if (args.edit_step) {
          const i = (parseInt(args.edit_step.index, 10) || 0) - 1;
          if (i < 0 || i >= steps.length) return `edit_step.index must be 1–${steps.length}.`;
          steps[i] = { ...steps[i], ...Object.fromEntries(Object.entries(args.edit_step).filter(([k, v]) => k !== 'index' && v !== undefined)) };
        }
        const title = args.title || w.title || a.title;
        const content = workflowMarkdown({
          title, machine: args.machine ?? w.machine, workspace: args.workspace_id ? null : w.workspace, workspaceId: args.workspace_id ?? w.workspaceId,
          trigger: args.trigger ?? (w.trigger?.kind === 'manual' ? null : w.trigger?.label), steps, notes: args.notes || '',
          stopOnFailure: w.stopOnFailure, inputs: args.inputs ?? w.inputs,
        });
        appDispatch(patchArtifact({ id: a.id, title: String(title).slice(0, 80), content, updatedAt: new Date().toISOString() }));
        return `Updated workflow "${title}" (id ${a.id}, ${steps.length} steps)${a.routine?.approvedHash ? ' — its routine needs the user\'s approval again' : ''}.`;
      },
    },
    {
      name: 'run_script', brief: 'Run a short js/python script in the in-app sandbox, or sh on a machine.',
      description: 'Run code once. lang js|python → the in-app sandbox (offline for js; with the workspace files if workspace is given) unless target names a machine; lang sh → a machine (approval). Returns exit and output.',
      parameters: O({ lang: { type: 'string' }, code: { type: 'string' }, target: targetParam(runners(), 'Machine (omit for the in-app sandbox)'), workspace: { type: 'string' }, workspace_id: { type: 'string' } }, ['lang', 'code']),
      activity: (a) => (a?.lang === 'sh' || a?.target ? tx('steps.runningOnYourMachineShort', 'Running on your machine') : tx('steps.runningAScriptInThe', 'Running a script in the sandbox')),
      async run(args, turn) {
        const lang = /^py/i.test(args.lang) ? 'python' : /^(js|javascript|node)$/i.test(args.lang) ? 'js' : 'sh';
        if (ctx.isContinue && !ctx.continuation?.workspaceId) return 'No workspace is selected for this continuation. Ask which workspace to resume before running project code.';
        const ws = (args.workspace_id || args.workspace) ? wsFor(ctx, args.workspace_id || args.workspace) : wsFor(ctx, null);
        if ((args.workspace_id || args.workspace) && !ws) return `No workspace "${args.workspace_id || args.workspace}". Use list_workspaces and pass workspace_id.`;
        if (lang !== 'sh' && !args.target) {
          const { readFile, listFiles } = await import('../../workspace/storage');
          const files = {};
          if (ws) for (const f of listFiles(ws.id)) if (f.size < 200000) files[f.path] = await readFile(ws.id, f.path);
          const r = await runInSandbox({ lang, code: args.code, files, timeoutMs: 60000 });
          return `exit ${r.exit} · ${sandboxTiming(r)}\n${r.stdout}${r.stderr ? `\nstderr: ${r.stderr}` : ''}`.slice(0, 6000);
        }
        if (ctx.assistant?.commands !== true) return NEEDS_COMMANDS;
        const r = pickRunner(args.target);
        if (!r) return `No machine called "${args.target}".`;
        const approval = await approveCommand({ roomId: ctx.roomId, assistant: ctx.assistant, title: tx('steps.runOn', 'Run on {{p1}}?', { p1: r.label }), detail: `${lang}\n${args.code}`, code: args.code, signal: turn?.signal });
        if (!approval.ok) return 'The user did not approve this. Do not retry it; ask what they want instead.';
        const cmd = lang === 'python' ? `python3 - <<'VEXY_PY'\n${args.code}\nVEXY_PY` : lang === 'js' ? `node - <<'VEXY_JS'\n${args.code}\nVEXY_JS` : args.code;
        const token = r.hasKey ? await loadKey(r.id) : null;
        const secrets = await secretsFor(args.code);
        const res = await runnerRun({ baseUrl: r.baseUrl, token, command: cmd, ws: ws ? remoteName(ws) : undefined, env: secrets.env, signal: turn.signal });
        res.stdout = redact(res.stdout, secrets.env); res.stderr = redact(res.stderr, secrets.env);
        return `exit ${res.exit} · ${res.ms} ms (${r.label}) · ${approvalNote(approval)}\n${(res.stdout || '').slice(-5000)}${res.stderr ? `\nstderr: ${res.stderr.slice(-1500)}` : ''}${res.output?.id ? `\noutput_id: ${res.output.id}; target: ${r.label || r.baseUrl} (use read_command_output/search_command_output)` : ''}`;
      },
    },
    {
      // Round 39 G2: building a game is one call — on a linked host (in the
      // background) or a connected machine (the game comes back here).
      name: 'build_game', brief: 'Build a Bevy game project (cargo → wasm → wasm-opt) on a host or a machine; the game comes back to the project.',
      description: 'Builds the project\'s game/game.js + game/game_bg.wasm so it can be played here. where: a host or machine name (default: the first that can). Host builds run in the background (the person is notified; check later). Machine builds wait and report the size. Do NOT build by hand with run_command and then sync — this does both, including large .wasm files. If it says the machine is missing a tool, tell the person what to install.',
      parameters: O({ workspace: { type: 'string' }, workspace_id: { type: 'string' }, where: { type: 'string' }, profile: { type: 'string', enum: ['release', 'debug'] } }),
      activity: (a) => tx('steps.building', 'Building the game{{p1}}', { p1: a?.where ? ` on ${a.where}` : '' }),
      async run(args, turn) {
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return `No workspace "${args.workspace_id || args.workspace || ''}". Use list_workspaces and pass workspace_id.`;
        const targets = currentBuildTargets();
        const want = String(args.where || '').toLowerCase();
        const target = want ? targets.find(x => x.name.toLowerCase().includes(want)) : targets.find(x => x.ok);
        if (!target) return targets.length ? `Nowhere called "${args.where}". Places: ${targets.map(x => `${x.name} (${x.kind}${x.ok ? '' : `: ${whyText(x.why, tx)}`})`).join('; ')}.` : 'Nowhere to build: no linked host that builds and no connected machine. Tell the person: link a host, or add a Command runner on a computer with Rust.';
        if (!target.ok) return `${target.name} cannot build: ${whyText(target.why, tx)}. Others: ${targets.filter(x => x.ok).map(x => x.name).join(', ') || 'none'}.`;
        if (target.kind === 'machine' && ctx.assistant?.commands !== true) return NEEDS_COMMANDS;
        const approval = await approveCommand({ roomId: ctx.roomId, assistant: ctx.assistant, title: tx('steps.buildOn', 'Build {{p1}} on {{p2}}?', { p1: ws.name, p2: target.name }), detail: target.kind === 'machine' ? bevyRecipe({ crate: 'game', profile: args.profile || 'release' }) : tx('steps.buildOnHost', 'A background build on your host'), code: 'build', signal: turn?.signal });
        if (!approval.ok) return 'The user did not approve this. Do not retry it; ask what they want instead.';
        try {
          const r = await buildOn(target, ws, { profile: args.profile || 'release', signal: turn?.signal, onStep: (label) => ctx.onActivity?.(label) });
          if (r.started) return `Build started on ${target.name} (job ${r.job?.id || '?'}). It runs in the background; game/ syncs back to the project when done, and the person gets a notification. Do not wait for it.`;
          afterSync(ws.id);
          return `Built on ${r.where}: game_bg.wasm ${(r.size / 1048576).toFixed(1)} MB${r.optimized ? ' (wasm-opt)' : ' (not optimised: wasm-opt missing there)'}${r.record?.tooLarge ? ` — OVER the ${r.record.maxMb} MB that syncs to phones: trim Bevy features in Cargo.toml` : ''}. The game files are in the project now; it can be opened and played.`;
        } catch (e) {
          return `Build failed on ${target.name}: ${e?.message || e}${e?.detail ? `\n${String(e.detail).slice(-2500)}` : ''}`;
        }
      },
    },
    {
      name: 'sync_workspace', brief: 'Sync a workspace with its folder on a machine (both ways).',
      description: 'both (default, and ALWAYS after you changed files on the machine with run_command): files made or changed on the machine since the last sync come back to the phone (journaled, undoable), then the phone\'s changes go out. push: only upload. pull: only the listed paths. The user sees the phone\'s workspace — work done on the machine is invisible to them until synced back.',
      parameters: O({ workspace: { type: 'string' }, workspace_id: { type: 'string' }, machine: { type: 'string' }, direction: { type: 'string', enum: ['both', 'push', 'pull'] }, paths: { type: 'array', items: { type: 'string' } } }),
      activity: (a) => tx('steps.syncing', 'Syncing ({{p1}})', { p1: a?.direction || 'both' }),
      async run(args, turn) {
        if (ctx.assistant?.commands !== true) return NEEDS_COMMANDS;
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return `No workspace "${args.workspace_id || args.workspace || ''}". Use list_workspaces and pass workspace_id.`;
        const r = pickRunner(args.machine);
        if (!r) return 'No machine (add a Command runner).';
        const token = r.hasKey ? await loadKey(r.id) : null;
        if (args.direction === 'pull') {
          const p = await pull(ws, r, args.paths || [], { token, signal: turn.signal, actor: ctx.assistant?.name || 'assistant' });
          return `Pulled ${p.changed.length} changed file(s) into ${ws.name}${p.missing.length ? `; missing on the machine: ${p.missing.join(', ')}` : ''}.`;
        }
        if (args.direction === 'push') {
          const p = await push(ws, r, { token, signal: turn.signal });
          afterSync(ws.id);
          return `Pushed ${ws.name} to ${r.label} (${p.remote}): ${p.upload.length} uploaded, ${p.remove.length} removed, ${p.same} unchanged. Files made on the machine did NOT come back — use direction "both".`;
        }
        const b = await syncBoth(ws, r, { token, signal: turn.signal, actor: ctx.assistant?.name || 'assistant' });
        afterSync(ws.id);
        return [
          `Synced ${ws.name} ↔ ${r.label} (${b.pushed.remote}).`,
          `From the machine: ${b.pulled.length + b.binary.length} file(s)${b.pulled.length ? ` — ${b.pulled.slice(0, 15).join(', ')}${b.pulled.length > 15 ? ' …' : ''}` : ''}${b.more ? ` (+${b.more} more next time)` : ''}.`,
          `To the machine: ${b.pushed.upload.length} uploaded, ${b.pushed.remove.length} removed.`,
          b.conflicts.length ? `Changed on BOTH sides (the phone's kept; the machine's saved as <file>.machine): ${b.conflicts.join(', ')}.` : '',
        ].filter(Boolean).join('\n');
      },
    },
    {
      name: 'workspace_history', brief: 'Recent changes to a workspace (change sets).',
      description: 'The workspace change journal, newest first: change set id, what, who, files.',
      parameters: O({ workspace: { type: 'string' }, workspace_id: { type: 'string' } }), activity: () => tx('steps.readingTheChangeHistory', 'Reading the change history'),
      async run(args) {
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return 'No such workspace.';
        const h = await history(ws.id, { limit: 20 });
        if (!h.length) return `No changes recorded yet in ${ws.name} (workspace_id=${ws.id}).`;
        return `${ws.name} (workspace_id=${ws.id}) — newest first. Files: + added · ~ changed · − deleted, (+lines −lines). change_diff shows one file's diff.\n${h.map(c => `${c.changeSet} · ${c.at.slice(0, 16)} · ${c.checkpoint ? `CHECKPOINT "${c.label}"` : `${c.label || 'change'} (${c.actor})`}${c.undone ? ' · undone' : ''}${c.files.length ? `\n  ${c.files.slice(0, 8).join('\n  ')}${c.files.length > 8 ? `\n  … +${c.files.length - 8} files` : ''}` : ''}`).join('\n')}`;
      },
    },
    {
      name: 'change_diff', brief: 'The diff of one file in one change set.',
      description: 'A unified diff (bounded) of ONE file as one change set changed it (from workspace_history). One file per call, to keep it small.',
      parameters: O({ workspace: { type: 'string' }, workspace_id: { type: 'string' }, change_set: { type: 'string' }, path: { type: 'string' } }, ['change_set', 'path']),
      activity: (a) => tx('steps.readingADiff', 'Reading the changes to {{p1}}', { p1: String(a?.path || '').split('/').pop() }),
      async run(args) {
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return 'No such workspace.';
        const d = await changeDiff(ws.id, args.change_set, String(args.path || '').replace(/^\.?\//, ''));
        return d || `No change to ${args.path} in ${args.change_set} (workspace_id=${ws.id}). workspace_history lists the files of each change set.`;
      },
    },
    {
      name: 'undo_change', brief: 'Undo a whole change set (files changed since are left alone).',
      description: 'Undo one change set from workspace_history. A file that changed since is not overwritten (reported instead). The undo is itself a change set (undo it to redo).',
      parameters: O({ workspace: { type: 'string' }, workspace_id: { type: 'string' }, change_set: { type: 'string' }, preview: { type: 'boolean', description: 'true: say what the undo WOULD do, change nothing.' } }, ['change_set']),
      activity: () => tx('steps.undoingAChange', 'Undoing a change'),
      async run(args) {
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return 'No such workspace.';
        if (args.preview) {
          const p = await previewUndo(ws.id, args.change_set);
          if (p.reason) return `Cannot undo ${args.change_set}: ${p.reason}`;
          return [`Undo ${args.change_set} in ${ws.name} (workspace_id=${ws.id}) WOULD — nothing changed yet:`,
            p.restore.length ? `restore:\n${p.restore.map(x => `  ${x.path} (${x.kind}, +${x.added} −${x.removed})`).join('\n')}` : 'restore nothing',
            p.refuse.length ? `leave alone:\n${p.refuse.map(x => `  ${x.path} — ${x.why}`).join('\n')}` : '',
            p.untouched.length ? `not touched (changed by later change sets): ${p.untouched.slice(0, 12).join(', ')}` : ''].filter(Boolean).join('\n');
        }
        const r = await undoChangeSet(ws.id, args.change_set, { actor: ctx.assistant?.name || 'assistant' });
        return r.ok ? `Undone: ${r.restored.join(', ')}${r.refused.length ? `. Left alone: ${r.refused.join(', ')}` : ''}. (undo set ${r.undoSet})` : `Not undone: ${r.reason || r.refused.join(', ')}`;
      },
    },
    {
      name: 'checkpoint', brief: 'Mark the workspace as it is now, to return to later.',
      description: 'A named checkpoint of the workspace; restore_checkpoint returns to it.',
      parameters: O({ workspace: { type: 'string' }, workspace_id: { type: 'string' }, name: { type: 'string' } }, ['name']),
      activity: () => tx('steps.settingACheckpoint', 'Setting a checkpoint'),
      async run(args) {
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return 'No such workspace.';
        await checkpoint(ws.id, args.name);
        return `Checkpoint "${args.name}" set in ${ws.name}.`;
      },
    },
    {
      name: 'restore_checkpoint', brief: 'Return the workspace to a checkpoint (asks the user).',
      description: 'Undo every change since the named checkpoint. The user approves first.',
      parameters: O({ workspace: { type: 'string' }, workspace_id: { type: 'string' }, name: { type: 'string' } }, ['name']),
      activity: () => tx('steps.restoringACheckpoint', 'Restoring a checkpoint'),
      async run(args, turn) {
        const ws = wsFor(ctx, args.workspace_id || args.workspace);
        if (!ws) return 'No such workspace.';
        // A restore undoes work: it asks unless the assistant may act without asking.
        if (needsApproval(approvalModeOf(ctx.assistant), 'risky')) {
          const approval = await approveCommand({ roomId: ctx.roomId, assistant: ctx.assistant, title: tx('steps.restoreTo', 'Restore {{p1}} to "{{p2}}"?', { p1: ws.name, p2: args.name }), detail: 'Every change since that checkpoint is undone (you can undo the restore).', code: 'rm restore', signal: turn?.signal });
          if (!approval.ok) return 'The user did not approve the restore.';
        }
        const r = await restoreCheckpoint(ws.id, args.name);
        return r.ok ? `Restored to "${args.name}": ${r.undone} change set(s) undone${r.refused.length ? `; left alone: ${r.refused.join(', ')}` : ''}.` : r.reason;
      },
    },
  ],
};
