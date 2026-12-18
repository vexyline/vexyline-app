/**
 * Workflows — repeatable routines as Notebook entries (type 'workflow'), in
 * plain Markdown so you can read and edit them:
 *
 *   # Test and deploy
 *   Machine: arch
 *   Workspace: my-app
 *   Workspace ID: ws_abc123          (preferred when names can repeat)
 *   Trigger: after sync            (manual · every 6h · every 30m · daily 09:00 · after sync)
 *   Stop on failure: yes
 *
 *   ## 1. Push the code
 *   > action: sync push
 *   ## 2. Run the tests
 *   > timeout: 300
 *   > on failure: retry 1
 *   ```sh
 *   python -m pytest -q
 *   ```
 *   ## 3. Count lines (in the app, offline)
 *   ```python
 *   import glob; print(sum(len(open(f).readlines()) for f in glob.glob('**\/*.py', recursive=True)))
 *   ```
 *
 * A step is a "## …" heading with a code block (sh/bash → a machine;
 * js/python → the in-app sandbox, unless "> target: <machine>") or an
 * "> action: sync push|pull <paths>". {{prev.stdout}}, {{prev.exit}},
 * {{steps.N.stdout}} insert earlier results.
 *
 * CAPABILITIES (round 54) — what assistants can do, as a step (the shared contract,
 * services/capabilities): the inputs as JSON, {{inputs.x}} / {{prev.stdout}} filled in:
 *
 *   ## 4. Make the next candidate
 *   > capability: image-generation
 *   ```json
 *   { "prompt": "{{inputs.prompt}}", "references": ["img_1:identity", "img_2:environment"], "folder": "Saya / Dataset" }
 *   ```
 *
 * The step's output is the full record (request id, model, inputs with provenance, output
 * ids, review: candidate); a failure has a stable code and creates nothing.
 *
 * INPUTS — values the person gives, at the start or between steps:
 *
 *   Input: city = Valparaíso — The city to check
 *   Input: days (number) = 3 — How many days ahead
 *   Input: mode (fast|full) = fast — Fast check or the full report
 *
 *   ## 2. Deploy
 *   > ask: confirm (yes|no) — Deploy to production now?
 *
 * Header inputs are filled before the run (the Run form, or run_workflow
 * inputs). A step with "> ask:" pauses the run until it is answered (the
 * panel shows the question; resume_workflow with inputs). In code, read them
 * from the environment — INPUT_CITY, INPUT_DAYS — (no quoting problems), or
 * {{inputs.city}} in text. Sandbox steps get them as INPUTS = { … }.
 */
const LANG = { sh: 'sh', bash: 'sh', shell: 'sh', zsh: 'sh', js: 'js', javascript: 'js', node: 'js', py: 'python', python: 'python' };

export function parseWorkflow(markdown) {
  const text = String(markdown || '').replace(/\r\n/g, '\n');
  const title = (/^#\s+(.+)$/m.exec(text) || [])[1]?.trim() || 'Workflow';
  const head = text.split(/^##\s+/m)[0];
  const setting = (k) => (new RegExp(`^${k}:\\s*(.+)$`, 'im').exec(head) || [])[1]?.trim() || null;
  const steps = [];
  for (const part of text.split(/^##\s+/m).slice(1)) {
    const name = part.split('\n')[0].replace(/^\d+[.)]\s*/, '').trim() || `Step ${steps.length + 1}`;
    const opt = (k) => (new RegExp(`^>\\s*${k}:\\s*(.+)$`, 'im').exec(part) || [])[1]?.trim() || null;
    const code = /```([A-Za-z]*)\s*\n([\s\S]*?)```/.exec(part);
    const action = opt('action');
    const onFailure = (opt('on failure') || '').toLowerCase();
    const ask = parseInput(opt('ask'));
    const step = {
      name,
      ...(ask ? { ask } : {}),
      target: opt('target'),
      timeout: Math.max(5, Math.min(3600, parseInt(opt('timeout'), 10) || 120)),
      onFailure: /^continue/.test(onFailure) ? 'continue' : 'stop',
      retries: Math.min(5, parseInt((/retry\s+(\d+)/.exec(onFailure) || [])[1], 10) || 0),
    };
    const capability = opt('capability');
    if (capability) {
      // A capability step (round 54): the same contract an assistant uses — inputs as JSON.
      const body = code && code[2].trim() ? code[2].trim() : '{}';
      steps.push({ ...step, kind: 'capability', capability: capability.toLowerCase(), command: body, target: null });
    } else if (action && /^sync\s+(push|pull)/i.test(action)) {
      const [, dir, rest] = /^sync\s+(push|pull)\s*(.*)$/i.exec(action);
      steps.push({ ...step, kind: 'sync', direction: dir.toLowerCase(), paths: rest.split(/[\s,]+/).filter(Boolean) });
    } else if (code && code[2].trim()) {
      steps.push({ ...step, kind: 'code', lang: LANG[(code[1] || 'sh').toLowerCase()] || 'sh', command: code[2].trim() });
    }
  }
  return {
    title,
    machine: setting('machine'),
    workspace: setting('workspace'),
    workspaceId: setting('workspace id'),
    trigger: parseTrigger(setting('trigger')),
    stopOnFailure: !/^(no|false|off)\b/i.test(setting('stop on failure') || ''),
    inputs: [...head.matchAll(/^input:\s*(.+)$/gim)].map(m => parseInput(m[1])).filter(Boolean),
    steps,
  };
}

/**
 * "city = Valparaíso — The city", "days (number) = 3 — How many", "mode (a|b) = a"
 * → { name, type: 'text' | 'number' | 'choice', choices?, default, label } | null
 */
export function parseInput(line) {
  if (!line) return null;
  const m = /^([A-Za-z_][\w-]*)\s*(?:\(([^)]*)\))?\s*(?:=\s*([^—–]*?))?\s*(?:[—–-]{1,2}\s*(.+))?$/.exec(String(line).trim());
  if (!m) return null;
  const kind = (m[2] || '').trim();
  const choices = kind.includes('|') ? kind.split('|').map(x => x.trim()).filter(Boolean) : null;
  return {
    name: m[1],
    type: choices ? 'choice' : /^num/i.test(kind) ? 'number' : 'text',
    ...(choices ? { choices } : {}),
    default: (m[3] || '').trim(),
    label: (m[4] || '').trim() || m[1],
  };
}

/** Values for a run: the given ones, else the defaults; numbers checked. → { values, missing: [names] } */
export function resolveInputs(defs, given = {}) {
  const values = {};
  const missing = [];
  for (const d of defs || []) {
    let v = given[d.name] ?? given[d.name.toLowerCase()];
    if (v == null || v === '') v = d.default;
    if (v == null || v === '') { missing.push(d.name); continue; }
    v = String(v);
    if (d.type === 'number' && !Number.isFinite(Number(v))) { missing.push(d.name); continue; }
    if (d.type === 'choice' && d.choices && !d.choices.includes(v)) { missing.push(d.name); continue; }
    values[d.name] = v;
  }
  return { values, missing };
}

/** One answer to a step's question, checked. → { ok, value } | { ok: false, error } */
export function checkAnswer(def, raw) {
  if (raw == null || String(raw).trim() === '') return { ok: false, error: 'An answer is needed.' };
  const v = String(raw).trim();
  if (def.type === 'number' && !Number.isFinite(Number(v))) return { ok: false, error: `"${v}" is not a number.` };
  if (def.choices?.length && !def.choices.includes(v)) return { ok: false, error: `Choose one of: ${def.choices.join(', ')}.` };
  return { ok: true, value: v };
}

const envName = (k) => `INPUT_${String(k).toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`;

/**
 * What a step's code uses, and where each value comes from:
 *   answer  the user's answer to a step's question
 *   input   a value given when the run started
 *   step    an earlier step's output ({{prev.stdout}}, {{steps.2.stdout}})
 * → [{ name, from, value?, step?, field? }] — for the run record.
 */
export function stepUses(step, { inputs = {}, answered = new Set(), stepCount = 0 } = {}) {
  const code = String(step.command || '');
  const out = [];
  const seen = new Set();
  for (const k of Object.keys(inputs)) {
    const e = envName(k);
    const re = new RegExp(`\\{\\{\\s*inputs\\.${k}\\s*\\}\\}|\\$\\{?${e}\\b|INPUTS\\s*(\\.\\s*${k}\\b|\\[\\s*['"]${k}['"]\\s*\\])`);
    if (re.test(code) && !seen.has(k)) {
      seen.add(k);
      out.push({ name: k, from: answered.has(k) ? 'answer' : 'input', value: String(inputs[k]).slice(0, 80) });
    }
  }
  const refs = code.matchAll(/\{\{\s*(prev|steps\.(\d+))\.(stdout|stderr|exit)\s*\}\}/g);
  for (const m of refs) {
    const n = m[1] === 'prev' ? stepCount : parseInt(m[2], 10);
    const key = `${n}.${m[3]}`;
    if (n > 0 && !seen.has(key)) { seen.add(key); out.push({ name: `step ${n} ${m[3]}`, from: 'step', step: n, field: m[3] }); }
  }
  return out;
}

/** Inputs as environment variables: INPUT_<NAME> (letters, digits, _). */
export const inputEnv = (values) => Object.fromEntries(Object.entries(values || {}).map(([k, v]) => [`INPUT_${k.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`, String(v)]));

/**
 * Turn a parsed workflow into an explicit execution plan. The plan is data,
 * so it can be shown, persisted, resumed, and reviewed before any side effect.
 */
export function planWorkflow(workflow) {
  const steps = (workflow?.steps || []).map((step, seq) => ({
    id: `step_${seq + 1}`,
    seq,
    name: step.name,
    kind: step.kind,
    language: step.lang || null,
    target: step.target || (step.lang === 'sh' ? workflow.machine || 'machine' : 'sandbox'),
    dependsOn: seq ? [`step_${seq}`] : [],
    retryable: step.kind === 'code' && step.lang !== 'sh' && step.onFailure !== 'stop',
    requiresApproval: step.kind === 'sync' || step.lang === 'sh' || !!step.target,
    timeoutSeconds: step.timeout,
  }));
  return {
    version: 1,
    title: workflow?.title || 'Workflow',
    workspaceId: workflow?.workspaceId || null,
    workspace: workflow?.workspace || null,
    stopOnFailure: workflow?.stopOnFailure !== false,
    steps,
    valid: steps.length > 0 && steps.every(s => s.name && s.timeoutSeconds > 0),
  };
}

/** "every 6h" · "every 30m" · "daily 09:00" · "after sync" · manual (default). */
export function parseTrigger(s) {
  const t = String(s || '').trim().toLowerCase();
  let m = /^every\s+(\d+)\s*(m|min|minutes?|h|hours?)$/.exec(t);
  if (m) return { kind: 'every', ms: parseInt(m[1], 10) * (m[2].startsWith('h') ? 3600e3 : 60e3), label: t };
  m = /^daily\s+(\d{1,2}):(\d{2})$/.exec(t);
  if (m) return { kind: 'daily', hour: +m[1], minute: +m[2], label: t };
  if (/^after\s+sync$/.test(t)) return { kind: 'afterSync', label: t };
  return { kind: 'manual', label: 'manual' };
}

/** Is a routine due at `now`, given when it last ran? */
export function isDue(trigger, lastRunAt, now = Date.now()) {
  const last = lastRunAt ? Date.parse(lastRunAt) : 0;
  if (trigger.kind === 'every') return now - last >= trigger.ms;
  if (trigger.kind === 'daily') {
    const d = new Date(now);
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), trigger.hour, trigger.minute).getTime();
    return now >= at && last < at;
  }
  return false;
}

/** {{prev.stdout}} / {{prev.exit}} / {{steps.N.stdout|exit}} → earlier results. */
export function fillVars(command, results, inputs = {}) {
  const prev = results[results.length - 1];
  return String(command).replace(/\{\{\s*inputs\.([\w-]+)\s*\}\}/g, (m, k) => String(inputs[k] ?? '')).replace(/\{\{\s*(prev|steps\.(\d+))\.(stdout|stderr|exit)\s*\}\}/g, (m, who, n, field) => {
    const r = who === 'prev' ? prev : results[parseInt(n, 10) - 1];
    if (!r) return '';
    return String(field === 'exit' ? r.exit : (r[field] || '').trim());
  });
}

/** A workflow back to Markdown (create_workflow). */
const inputLine = (d) => `${d.name}${d.type === 'number' ? ' (number)' : d.choices?.length ? ` (${d.choices.join('|')})` : ''}${d.default ? ` = ${d.default}` : ''}${d.label && d.label !== d.name ? ` — ${d.label}` : ''}`;

export function workflowMarkdown({ title, machine, workspace, workspaceId, trigger, steps, stopOnFailure = true, notes = '', inputs = [] }) {
  return [
    `# ${title || 'Workflow'}`,
    machine ? `Machine: ${machine}` : null,
    workspace ? `Workspace: ${workspace}` : null,
    workspaceId ? `Workspace ID: ${workspaceId}` : null,
    trigger ? `Trigger: ${trigger}` : null,
    `Stop on failure: ${stopOnFailure ? 'yes' : 'no'}`,
    ...(inputs || []).map(d => `Input: ${inputLine(typeof d === 'string' ? parseInput(d) || { name: d } : d)}`),
    notes ? `\n${notes}` : null,
    '',
    ...(steps || []).map((st, i) => [
      `## ${i + 1}. ${st.name || `Step ${i + 1}`}`,
      st.target ? `> target: ${st.target}` : null,
      st.ask ? `> ask: ${inputLine(typeof st.ask === 'string' ? parseInput(st.ask) || { name: st.ask } : st.ask)}` : null,
      st.onFailure === 'continue' ? '> on failure: continue' : st.retries ? `> on failure: retry ${st.retries}` : null,
      st.action ? `> action: ${st.action}` : null,
      st.capability ? `> capability: ${st.capability}` : null,
      st.capability
        ? `\`\`\`json\n${typeof st.inputs === 'object' && st.inputs ? JSON.stringify(st.inputs, null, 2) : String(st.command || '{}').trim()}\n\`\`\``
        : st.command ? `\`\`\`${st.lang || 'sh'}\n${String(st.command).trim()}\n\`\`\`` : null,
      '',
    ].filter(x => x !== null).join('\n')),
  ].filter(x => x !== null).join('\n');
}
