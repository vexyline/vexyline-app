import { findRunner as pickRunner } from '../runner/pick';
import { secretsFor, redact } from '../secrets/envSecrets';
import { t as tx } from '../../i18n';
/**
 * The workflow ENGINE: runs a workflow step by step, as a JOB with a
 * persisted RUN RECORD (workflow_runs / workflow_run_steps) — the backend
 * plan's rule: things that run are recorded (command, inputs, outputs, exit)
 * and long work is a job the server can later take over.
 *
 * Where each step runs: code steps in sh on a machine (runner), js/python in
 * the in-app sandbox (unless "> target: <machine>"); sync steps push / pull
 * the workspace. Per step: timeout, retries, continue-or-stop on failure;
 * results feed later steps ({{prev.stdout}}). Cancellable.
 *
 * WHO may run it:
 *   trigger 'manual'    — you pressed Run (that is the approval)
 *   trigger 'assistant' — an assistant asked: one approval card listing every step
 *   trigger 'routine'   — only if the routine's approval hash matches the
 *                         CURRENT text (any change to the steps voids it)
 */
import { transaction, queued } from '../../db/queue';
import { sha256 } from '../security/sha256';
import { appGetState } from '../appState';
import { loadKey } from '../llm/secrets';
import { runnerRun, runnerInfo } from '../runner/client';
import { approveCommand } from '../approvals';
import { startJob } from '../jobs/jobs';
import { runInSandbox } from '../exec/sandbox';
import { push, pull } from '../workspace/sync';
import { readFile, listFiles } from '../workspace/storage';
import { parseWorkflow, resolveInputs, inputEnv, planWorkflow, fillVars, stepUses, checkAnswer } from './workflow';
import { matchingWorkspaces, selectWorkspace } from '../workspace/archivePaths';
import { getContinuation, saveContinuation } from '../../db/continuation';

export const workflowHash = (content) => sha256(String(content || ''));

/** Runs in progress: workflowId → { runId, step, of, name } (the panel shows it). */
export const liveRun = new Map();

/** At startup: runs left "running" by a closed app are closed as interrupted. */
export function closeStaleRuns() {
  return transaction(db => db.runAsync(
    "UPDATE workflow_runs SET status = 'interrupted', summary = COALESCE(summary, 'Interrupted (the app was closed during the run).'), ended_at = ? WHERE status = 'running'",
    [new Date().toISOString()])).then(() => queued(db => db.runAsync(
    "UPDATE continuation_state SET status = 'paused', next_action = COALESCE(next_action, 'Resume after reviewing the interrupted step.'), updated_at = ? WHERE status = 'running'",
    [new Date().toISOString()]))).catch(() => {});
}
const newId = () => `run_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const runners = () => (appGetState().connections?.connections || []).filter(c => c.kind === 'runner');
// Forgiving, like the tools (services/runner/pick.js): "Machine: blade" finds "Blade runner".
const findRunner = (name) => pickRunner(runners(), name);
/** A workspace = a Notebook entry of type 'workspace' (services/workspace/importZip). */
export const workspaces = () => (appGetState().notebook?.artifacts || [])
  .filter(a => (a.type === 'workspace' || a.type === 'app') && a.workspaceId)   // a modular app has its workspace too
  .map(a => ({ id: a.workspaceId, projectId: a.projectId || null, name: a.title, artifactId: a.id }));
export const workspaceMatches = (name) => {
  return matchingWorkspaces(workspaces(), name);
};
const findWorkspace = (name) => {
  return selectWorkspace(workspaces(), name);
};

/** A workflow as run with an override (see runWorkflow). */
export function applyOverride(wf, override) {
  if (!override) return wf;
  if (override.machine) {
    return { ...wf, machine: override.machine,
      steps: wf.steps.map(s => (s.kind !== 'capability' && s.target && s.target.toLowerCase() !== 'sandbox' ? { ...s, target: override.machine } : s)) };
  }
  if (override.local) {
    return { ...wf,
      steps: wf.steps.map((s) => {
        if (s.kind === 'sync' || (s.kind === 'code' && s.lang === 'sh')) return { ...s, skip: `needs a machine (${s.kind === 'sync' ? 'sync' : 'shell'}) — skipped when running on the phone` };
        return s.kind === 'capability' ? s : { ...s, target: 'sandbox' };
      }) };
  }
  return wf;
}

/** Where a step runs, in words (for the approval card and the record). */
export function whereOf(step, wf) {
  if (step.kind === 'sync') return `sync ${step.direction} → ${step.target || wf.machine || 'machine'}`;
  if (step.kind === 'capability') return `in the app · ${step.capability}`;
  if (step.target && step.target.toLowerCase() !== 'sandbox') return step.target;
  if (step.lang === 'sh') return wf.machine || 'machine';
  return 'in-app sandbox';
}

async function sandboxFiles(ws) {
  if (!ws) return {};
  const out = {};
  let total = 0;
  for (const f of listFiles(ws.id)) {
    if (f.size > 200000 || total > 4e6) continue;
    const t = await readFile(ws.id, f.path);
    if (t == null) continue;
    out[f.path] = t;
    total += t.length;
  }
  return out;
}

async function runStep(step, wf, ws, results, signal, inputs = {}) {
  if (step.kind === 'sync') {
    const r = findRunner(step.target || wf.machine);
    if (!r) return { exit: 1, stdout: '', stderr: `No machine called "${step.target || wf.machine}".` };
    if (!ws) return { exit: 1, stdout: '', stderr: 'No workspace for this workflow (add "Workspace: <name>").' };
    const token = r.hasKey ? await loadKey(r.id) : null;
    if (step.direction === 'push') {
      const p = await push(ws, r, { token, signal });
      return { exit: 0, stdout: `pushed ${p.upload.length} file(s), removed ${p.remove.length}, ${p.same} unchanged → ${p.remote}`, stderr: '' };
    }
    const p = await pull(ws, r, step.paths, { token, signal });
    return { exit: p.missing.length ? 1 : 0, stdout: `pulled ${p.changed.length} changed file(s)`, stderr: p.missing.length ? `missing on the machine: ${p.missing.join(', ')}` : '' };
  }
  if (step.kind === 'capability') return runCapabilityStep(step, results, inputs, signal);
  const command = fillVars(step.command, results, inputs);
  const onMachine = (step.target && step.target.toLowerCase() !== 'sandbox') || step.lang === 'sh';
  if (onMachine) {
    const r = findRunner(step.target && step.target.toLowerCase() !== 'sandbox' ? step.target : wf.machine);
    if (!r) return { exit: 1, stdout: '', stderr: `No machine called "${step.target || wf.machine}".` };
    const token = r.hasKey ? await loadKey(r.id) : null;
    const wsName = ws ? (await import('../workspace/sync')).remoteName(ws) : undefined;
    const cmd = step.lang === 'python' ? `python3 - <<'VEXY_PY'\n${command}\nVEXY_PY` : step.lang === 'js' ? `node - <<'VEXY_JS'\n${command}\nVEXY_JS` : command;
    const secrets = await secretsFor(cmd);
    // Inputs are NOT secrets: only the secrets' values are hidden (the runner hid
    // every variable it was given, so an input showed as [secret:INPUT_…]).
    const res = await runnerRun({ baseUrl: r.baseUrl, token, command: cmd, ws: wsName, timeout: step.timeout, env: { ...inputEnv(inputs), ...secrets.env }, secretNames: secrets.names, signal });
    res.stdout = redact(res.stdout, secrets.env); res.stderr = redact(res.stderr, secrets.env);
    return { exit: res.exit, stdout: res.stdout || '', stderr: res.stderr || '', output: res.output || null };
  }
  // The sandbox has no environment: the inputs arrive as an INPUTS object.
  const prelude = Object.keys(inputs).length ? (step.lang === 'python' ? `INPUTS = ${JSON.stringify(inputs)}\n` : `const INPUTS = ${JSON.stringify(inputs)};\n`) : '';
  return runInSandbox({ lang: step.lang, code: prelude + command, files: await sandboxFiles(ws), timeoutMs: step.timeout * 1000, signal });
}

/**
 * A capability step (round 54): its JSON inputs (variables filled, each value JSON-escaped) →
 * invoke() → the record as the step's output. exit 1 on failure — nothing was created.
 */
export async function runCapabilityStep(step, results, inputs, signal) {
  const esc = (v) => JSON.stringify(String(v ?? '')).slice(1, -1);
  const safe = (results || []).map(r => (r ? { ...r, stdout: esc(r.stdout), stderr: esc(r.stderr) } : r));
  const filled = fillVars(step.command, safe, Object.fromEntries(Object.entries(inputs || {}).map(([k, v]) => [k, esc(v)])));
  let args;
  try { args = JSON.parse(filled || '{}'); } catch (e) { return { exit: 1, stdout: '', stderr: `INVALID_INPUT: the step's inputs are not valid JSON (${e.message}).` }; }
  const { invoke, recordLine } = await import('../capabilities/registry');
  const r = await invoke(step.capability, args, { person: true, workflow: true, signal });
  return { exit: r.ok ? 0 : 1, stdout: JSON.stringify(r, null, 2), stderr: r.ok ? '' : recordLine(r), output: r.outputs?.[0] ? { ...r.outputs[0], requestId: r.requestId } : null };
}

/** The machines a run needs (steps that are not skipped), by name. */
export function machinesNeeded(wf) {
  const names = new Set();
  for (const st of wf.steps) {
    if (st.skip) continue;
    if (st.kind === 'sync') names.add(st.target || wf.machine || '');
    else if ((st.target && st.target.toLowerCase() !== 'sandbox') || st.lang === 'sh') names.add(st.target && st.target.toLowerCase() !== 'sandbox' ? st.target : wf.machine || '');
  }
  return [...names];
}

/**
 * Before anything runs: is every machine this run needs known and reachable?
 * → null (all fine) | { machine, reason: 'unknown' | 'unreachable', detail }
 * A run never moves to the sandbox by itself: the caller offers Retry or
 * "Run here instead" (override { local: true }).
 */
export async function preflight(wf, { signal } = {}) {
  for (const name of machinesNeeded(wf)) {
    const r = findRunner(name);
    if (!r) return { machine: name || '(none named)', reason: 'unknown', detail: `No machine called "${name || '?'}" in Connections.` };
    try {
      const token = r.hasKey ? await loadKey(r.id) : null;
      await runnerInfo({ baseUrl: r.baseUrl, token, signal });
    } catch (e) {
      return { machine: r.label || name, reason: 'unreachable', detail: `${r.label || name} did not answer (${e?.message || 'no connection'}). Is the runner started and the phone on the same network?` };
    }
  }
  return null;
}

/**
 * Run a workflow entry. → { runId, status, summary, steps: [...] }
 * artifact: the Notebook entry; trigger: 'manual' | 'assistant' | 'routine'.
 */
export async function runWorkflow(artifact, { trigger = 'manual', roomId = null, assistant = null, signal, onActivity, override = null, resume = false, inputs: given = {} } = {}) {
  // override: { local: true } — everything on the phone (js/python in the
  // sandbox; machine-only steps skipped) · { machine: 'name' } — every machine
  // step on that machine. For "Run here" / "Run on …" in the workflow panel.
  const wf = applyOverride(parseWorkflow(artifact.content), override);
  const plan = planWorkflow(wf);
  const hash = workflowHash(artifact.content);
  const runId = newId();
  const continuationId = `workflow:${artifact.id}`;
  const prior = resume ? await getContinuation(continuationId).catch(() => null) : null;
  const resumeFrom = prior?.status === 'interrupted' || prior?.status === 'paused' ? Math.max(0, Number(prior.currentStep) || 0) : 0;
  // Inputs: the answers so far (kept with the run when it paused) + the new ones.
  const answers = { ...(prior?.meta?.inputs || {}), ...(given || {}) };
  const header = resolveInputs(wf.inputs, answers);
  if (header.missing.length) {
    // Not started: say what is needed (the Run form / the assistant asks for it).
    return { runId: null, status: 'needs_input', inputs: wf.inputs.filter(d => header.missing.includes(d.name)), summary: `${wf.title} needs: ${header.missing.join(', ')}.`, steps: [] };
  }
  const values = { ...answers, ...header.values };
  let awaiting = null;   // a step's "> ask:" with no answer yet: the run pauses there
  // Names answered by the user at a step's question (vs. the run's inputs).
  const answered = new Set(Array.isArray(prior?.meta?.answered) ? prior.meta.answered : []);
  // Outputs of the steps finished before a pause: {{prev.stdout}} / {{steps.N…}}
  // still see them after resuming (they were empty — the results started over).
  const earlier = resumeFrom > 0 && Array.isArray(prior?.meta?.outputs) ? prior.meta.outputs.slice(0, resumeFrom) : [];
  const now = () => new Date().toISOString();
  await transaction(db => db.runAsync(
    'INSERT INTO workflow_runs (id, workflow_id, workflow_hash, title, trigger, status, started_at) VALUES (?,?,?,?,?,?,?)',
    [runId, artifact.id, hash, wf.title, trigger, 'running', now()]));
  const finish = async (status, summary, steps = []) => {
    await transaction(db => db.runAsync('UPDATE workflow_runs SET status = ?, summary = ?, ended_at = ? WHERE id = ?', [status, summary, now(), runId]));
    return { runId, status, summary, steps };
  };

  if (!plan.valid) return finish('failed', 'The workflow plan is invalid or has no executable steps.');
  if (trigger === 'routine' && artifact.routine?.approvedHash !== hash) {
    return finish('refused', 'Not run: the steps changed since you approved this routine — approve it again.');
  }
  if (trigger === 'assistant' && assistant?.commands !== true) {
    const onMachine = wf.steps.filter(s => s.kind === 'sync' || s.lang === 'sh' || (s.target && s.target.toLowerCase() !== 'sandbox'));
    if (onMachine.length) return finish('refused', `Not run: steps ${onMachine.map(s => `"${s.name}"`).join(', ')} need a machine, and this assistant doesn't have Commands switched on.`);
  }
  if (trigger === 'assistant') {
    // One decision for the whole run, by its riskiest step (the assistant's
    // "Ask before running" setting; critical steps always ask).
    const approval = await approveCommand({
      roomId, assistant,
      title: tx('steps.runWorkflowSteps', 'Run workflow "{{p1}}"? ({{p2}} steps)', { p1: wf.title, p2: wf.steps.length }),
      detail: wf.steps.map((s, i) => `${i + 1}. ${s.name} — ${whereOf(s, wf)}\n   ${s.kind === 'sync' ? `sync ${s.direction} ${s.paths?.join(' ') || ''}` : s.command.split('\n').join('\n   ')}`).join('\n'),
      code: wf.steps.map(s => (s.kind === 'sync' ? (s.direction === 'pull' ? 'mv sync' : 'rsync push') : s.command)).join('\n'),
      signal,
    });
    if (!approval.ok) return finish('refused', 'You did not approve this run.');
  }

  // The machines first: unreachable → nothing runs, and the caller can retry
  // or choose to run here instead. Never a silent switch to the sandbox.
  const down = await preflight(wf, { signal });
  if (down) {
    const r = await finish('unreachable', `Not run: ${down.detail}`);
    return { ...r, machine: down.machine, reason: down.reason };
  }

  const workspaceKey = wf.workspaceId || wf.workspace;
  const ws = workspaceKey ? findWorkspace(workspaceKey) : null;
  if (workspaceKey && !ws) {
    const matches = workspaceMatches(workspaceKey);
    return finish('refused', matches.length > 1
      ? `Not run: workspace reference "${workspaceKey}" is ambiguous; use its workspace ID.`
      : `Not run: no workspace with ID or name "${workspaceKey}".`);
  }
  const job = startJob({ kind: 'workflow', title: tx('steps.workflow', 'Workflow: {{p1}}', { p1: wf.title }), roomId, artifactId: artifact.id });
  const planSteps = wf.steps.map((step, i) => ({ seq: i, name: step.name, status: i < resumeFrom ? 'completed' : 'pending' }));
  await saveContinuation({
    id: continuationId, projectId: ws?.projectId || null, workspaceId: ws?.id || null,
    objective: wf.title, status: 'running', currentStep: resumeFrom,
    completed: planSteps.filter(x => x.status === 'completed'), pending: planSteps.filter(x => x.status === 'pending'),
    nextAction: wf.steps[resumeFrom] ? `Run step ${resumeFrom + 1}: ${wf.steps[resumeFrom].name}` : null,
  });
  // Either stops the run: the caller's (a reply being stopped) or the job's
  // (Cancel in Jobs) — the job's alone used to be ignored for assistant runs.
  const both = new AbortController();
  [signal, job.signal].forEach(sg => sg && (sg.aborted ? both.abort() : sg.addEventListener?.('abort', () => both.abort(), { once: true })));
  signal = both.signal;   // eslint-disable-line no-param-reassign
  const results = [];
  let status = 'ok';
  try {
    for (let i = resumeFrom; i < wf.steps.length; i += 1) {
      if (signal?.aborted) { status = 'cancelled'; break; }
      await saveContinuation({
        id: continuationId, projectId: ws?.projectId || null, workspaceId: ws?.id || null,
        objective: wf.title, status: 'running', currentStep: i,
        completed: wf.steps.slice(0, i).map((s, seq) => ({ seq, name: s.name, status: 'completed' })),
        pending: wf.steps.slice(i).map((s, seq) => ({ seq: seq + i, name: s.name, status: 'pending' })),
        nextAction: `Run step ${i + 1}: ${wf.steps[i].name}`,
      });
      liveRun.set(artifact.id, { runId, step: i + 1, of: wf.steps.length, name: wf.steps[i].name });
      const step = wf.steps[i];
      job.progress?.(i / wf.steps.length);
      job.detail?.(`Step ${i + 1}/${wf.steps.length}: ${step.name}`);
      if (step.ask) {
        // A step that ASKS always waits for an answer given for this run (now,
        // or before a pause) — its default only pre-fills the form. It used to
        // take the default and run on, so the question never appeared.
        // Only an answer given AFTER the question appeared counts (resume_workflow
        // / the panel's Continue) — not a value passed when starting, and never
        // an earlier step's output.
        const given1 = resume ? (answers[step.ask.name] ?? answers[step.ask.name.toLowerCase()]) : (answered.has(step.ask.name) ? values[step.ask.name] : undefined);
        const check = checkAnswer(step.ask, given1);
        if (!check.ok) { awaiting = { step: i, ...step.ask, ...(given1 != null && given1 !== '' ? { error: check.error } : {}) }; status = 'waiting'; break; }
        values[step.ask.name] = check.value;
        answered.add(step.ask.name);
      }
      onActivity?.(tx('steps.step', 'Step {{p1}}/{{p2}}: {{p3}}', { p1: i + 1, p2: wf.steps.length, p3: step.name }));
      let res;
      let attempts = 0;
      const t0 = Date.now();
      if (step.skip) {
        // Skipped by the override: recorded as such, not a failure.
        results.push({ name: step.name, where: 'skipped', exit: 0, stdout: '', stderr: step.skip, ms: 0, attempts: 0, skipped: true });
        await transaction(db => db.runAsync(
          `INSERT INTO workflow_run_steps (run_id, seq, name, target, command, status, exit_code, stdout, stderr, ms, attempts)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [runId, i + 1, step.name, 'skipped', step.command || step.kind, 'skipped', 0, '', step.skip, 0, 0]));
        continue;
      }
      do {
        attempts += 1;
        try { res = await runStep(step, wf, ws, [...earlier, ...results], signal, values); } catch (e) { res = { exit: -1, stdout: '', stderr: e?.message || String(e) }; }
      } while (res.exit !== 0 && attempts <= step.retries && !(signal?.aborted));
      // What this step used, and from where: an answer to a question, a run
      // input, or an earlier step's output — shown in the run record.
      const uses = stepUses(step, { inputs: values, answered, stepCount: i });
      const r = { name: step.name, where: whereOf(step, wf), exit: res.exit, stdout: String(res.stdout || '').slice(-8000), stderr: String(res.stderr || '').slice(-3000), output: res.output || null, ms: Date.now() - t0, attempts, uses };
      results.push(r);
      await transaction(db => db.runAsync(
        `INSERT INTO workflow_run_steps (run_id, seq, name, target, command, status, exit_code, stdout, stderr, ms, attempts, output_id, output_meta, uses)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [runId, i + 1, step.name, r.where, step.kind === 'sync' ? `sync ${step.direction}` : step.command, res.exit === 0 ? 'ok' : 'failed', res.exit, r.stdout, r.stderr, r.ms, attempts, r.output?.id || null, r.output ? JSON.stringify(r.output) : null, uses.length ? JSON.stringify(uses) : null]));
      if (res.exit === 130 && signal?.aborted) { status = 'cancelled'; break; }
      if (res.exit !== 0 && step.onFailure !== 'continue' && wf.stopOnFailure) { status = 'failed'; break; }
      if (res.exit !== 0) status = 'failed';
    }
  } finally {
    liveRun.delete(artifact.id);
    const failedAt = results.findIndex(r => r.exit !== 0);
    const summary = status === 'waiting'
      ? `${wf.title}: waiting at step ${awaiting.step + 1} for "${awaiting.label}".`
      : `${wf.title}: ${results.length}/${wf.steps.length} steps${status === 'cancelled' ? ' — cancelled' : failedAt >= 0 ? ` — step ${failedAt + 1} failed (exit ${results[failedAt].exit})` : ' — all succeeded'}.`;
    if (status === 'ok' || status === 'failed' || status === 'waiting') job.done?.({ result: { status, summary } }); else job.fail?.(summary);
    await finish(status, summary, results);
    const failedStep = results.findIndex(x => x.exit !== 0);
    const continuationStep = status === 'ok'
      ? wf.steps.length
      : status === 'waiting' ? awaiting.step
        : failedStep >= 0 ? resumeFrom + failedStep : Math.max(resumeFrom, results.length + resumeFrom);
    await saveContinuation({
      id: continuationId, projectId: ws?.projectId || null, workspaceId: ws?.id || null,
      objective: wf.title, status: status === 'ok' ? 'complete' : status === 'cancelled' || status === 'waiting' ? 'paused' : 'interrupted',
      currentStep: continuationStep,
      completed: results.filter(x => x.exit === 0).map((x, seq) => ({ seq: seq + resumeFrom, name: x.name, status: 'completed' })),
      pending: wf.steps.slice(continuationStep).map((s, seq) => ({ seq: seq + continuationStep, name: s.name, status: 'pending' })),
      nextAction: status === 'ok' ? null
        : status === 'waiting' ? `Answer "${awaiting.label}" (${awaiting.name}) to continue — resume_workflow with inputs.`
          : 'Resume the workflow after reviewing the last step and its side effects.',
      lastError: status === 'failed' ? summary : null,
      // Answers so far, and the question the run is waiting for (the panel shows it).
      meta: {
        inputs: values, answered: [...answered], awaiting: status === 'waiting' ? awaiting : null,
        outputs: [...earlier, ...results].map(x => ({ name: x.name, exit: x.exit, stdout: String(x.stdout || '').slice(-4000), stderr: String(x.stderr || '').slice(-1000) })),
      },
    });
    pruneRuns(artifact.id);
  }
  return { runId, status, ...(awaiting ? { awaiting } : {}), summary: (await queued(db => db.getFirstAsync('SELECT summary FROM workflow_runs WHERE id = ?', [runId])))?.summary, steps: results };
}

/** Recent runs of a workflow (newest first), with their steps. */
export function recentRuns(workflowId, { limit = 10 } = {}) {
  return queued(async (db) => {
    const runs = await db.getAllAsync('SELECT * FROM workflow_runs WHERE workflow_id = ? ORDER BY started_at DESC LIMIT ?', [workflowId, limit]);
    for (const r of runs) r.steps = await db.getAllAsync('SELECT * FROM workflow_run_steps WHERE run_id = ? ORDER BY seq', [r.id]);
    return runs;
  });
}


const KEEP_RUNS = 30;   // per workflow — older runs (and their steps) are removed

/** Delete one run and its steps. */
export function deleteRun(runId) {
  return transaction(async (db) => {
    await db.runAsync('DELETE FROM workflow_run_steps WHERE run_id = ?', [runId]);
    await db.runAsync('DELETE FROM workflow_runs WHERE id = ?', [runId]);
  });
}

/** Clear a workflow's runs (a run in progress is kept). */
export function clearRuns(workflowId) {
  return transaction(async (db) => {
    await db.runAsync("DELETE FROM workflow_run_steps WHERE run_id IN (SELECT id FROM workflow_runs WHERE workflow_id = ? AND status != 'running')", [workflowId]);
    await db.runAsync("DELETE FROM workflow_runs WHERE workflow_id = ? AND status != 'running'", [workflowId]);
  });
}

/** Keep the newest KEEP_RUNS runs of a workflow. */
export function pruneRuns(workflowId) {
  return transaction(async (db) => {
    const old = await db.getAllAsync('SELECT id FROM workflow_runs WHERE workflow_id = ? ORDER BY started_at DESC LIMIT -1 OFFSET ?', [workflowId, KEEP_RUNS]);
    for (const r of old) {
      await db.runAsync('DELETE FROM workflow_run_steps WHERE run_id = ?', [r.id]);
      await db.runAsync('DELETE FROM workflow_runs WHERE id = ?', [r.id]);
    }
  }).catch(() => {});
}
