/**
 * THE TASK LOOP — a coding task run to the end without a phone in the loop:
 * on a HOST (vexyline-server's agent worker), on a Command-runner machine, or
 * in tests. The phone's agent (src/services/context/agent.js) shares its
 * engine: the working set, the context policy, grep, edits, cut-call salvage.
 *
 *   runTask({
 *     provider,          // { generate({ messages, tools, maxTokens }, { signal }) → { text, toolCalls, usage } }
 *     fs,                // { list() → [{ path, size }], read(path) → text|null, write(path, text) }
 *     shell = null,      // { run(command, { timeoutMs }) → { exit, stdout, stderr } } — only where allowed
 *     task,              // what to do (the person's words)
 *     instructions = '', // the project's VEXYLINE.md / AGENTS.md / CLAUDE.md
 *     plan = null,       // a plan to continue ([{ step, done }])
 *     workingSet = null, // saved paths + ranges (toJSON) to resume with
 *     maxSteps = 60, requestChars = 120000, signal, onEvent,
 *   }) → { status: 'done'|'blocked'|'stopped'|'out_of_steps'|'failed', summary, plan, changed: [paths], workingSet, steps, usage }
 *
 * EVENTS (onEvent): { t: 'step', name, label } · { t: 'file', path, kind } ·
 * { t: 'plan', plan } · { t: 'text', text } · { t: 'done', … } — what a host
 * streams to the phones that follow the task.
 *
 * The method (the system prompt below) is the one that works for long
 * coding work: plan → find (glob, grep) → read only what will change → edit
 * by passage or line → verify (run tests / build) → keep the plan current →
 * finish with a summary. Nothing is read twice (the working set).
 */
import { createWorkingSet } from './workingSet.js';
import { grepFiles, grepText, globToRegex } from './grep.js';
import { applyEdits, numbered } from './textEdits.js';
import { shapeToolHistory, workingSetBudget } from './contextPolicy.js';

const sha = (s) => { let h = 2166136261; const t = String(s); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return `r_${(h >>> 0).toString(16)}`; };

export const TASK_SYSTEM = `You are a software engineer working on a project, alone, until the task is done.
METHOD
1. Plan: call plan(steps) first for anything bigger than one edit; keep it current (plan with done: true as you go).
2. Find: glob(pattern) for the project's shape, grep(pattern) to find code. Do not read whole projects.
3. Read only the lines you will change or must understand (read_file from_line/to_line). Files you read stay in the WORKING SET, current — never read them again.
4. Change: edit_file with { find, replace } (an exact, unique passage) or line ranges. write_file only for NEW files (long ones in parts with append: true). Never rewrite a file to change part of it.
5. Verify: run the project's tests / build / linter when you can (run). Fix what fails. Say what you could not verify.
6. Finish: finish(summary) — what changed (files), how it was verified, what is left.
Be terse between tool calls. Do not ask questions unless truly blocked; then finish(summary: the question, blocked: true).`;

function toolSpecs({ shell }) {
  const O = (props, req = []) => ({ type: 'object', properties: props, required: req });
  const s = [
    { name: 'plan', description: 'Set or update the plan: steps [{ step, done }].', parameters: O({ steps: { type: 'array', items: { type: 'object', properties: { step: { type: 'string' }, done: { type: 'boolean' } } } } }, ['steps']) },
    { name: 'glob', description: 'List files matching a glob ("src/**/*.ts", "*.{rs,toml}", "tests/") with sizes.', parameters: O({ pattern: { type: 'string' } }) },
    { name: 'grep', description: 'Regex search over the files, with context lines. glob narrows files.', parameters: O({ pattern: { type: 'string' }, glob: { type: 'string' }, context: { type: 'integer' }, ignore_case: { type: 'boolean' }, literal: { type: 'boolean' } }, ['pattern']) },
    { name: 'read_file', description: 'Read lines of a file (numbered). Default: the first 200 lines.', parameters: O({ path: { type: 'string' }, from_line: { type: 'integer' }, to_line: { type: 'integer' } }, ['path']) },
    { name: 'edit_file', description: 'Change a file: edits [{ find, replace }] (exact unique passage) or [{ from_line, to_line, replace }] / [{ after_line, insert }] by the current line numbers. All or nothing.', parameters: O({ path: { type: 'string' }, edits: { type: 'array', items: { type: 'object' } } }, ['path', 'edits']) },
    { name: 'write_file', description: 'Create a NEW file (or replace one completely). Long: write the start, then append: true parts.', parameters: O({ path: { type: 'string' }, content: { type: 'string' }, append: { type: 'boolean' } }, ['path', 'content']) },
    { name: 'finish', description: 'The task is done (or blocked): a summary of what changed, how it was verified, what is left.', parameters: O({ summary: { type: 'string' }, blocked: { type: 'boolean', description: 'true when you stopped because you need an answer or access from the person' } }, ['summary']) },
  ];
  if (shell) s.splice(6, 0, { name: 'run', description: 'Run a shell command in the project folder (tests, build, linters). Returns exit code and output tail.', parameters: O({ command: { type: 'string' }, timeout_s: { type: 'integer' } }, ['command']) });
  return s;
}

export async function runTask({
  provider, fs, shell = null, task, instructions = '', plan = null, workingSet: saved = null,
  maxSteps = 60, requestChars = 120000, maxTokens = 8000, signal, onEvent = () => {},
}) {
  const ws = createWorkingSet({ maxChars: workingSetBudget(requestChars) });
  if (saved?.length) await ws.reload(saved, async (_w, p) => { const t = await fs.read(p); return t == null ? null : { text: t, revision: sha(t) }; });
  let curPlan = Array.isArray(plan) ? plan : [];
  const changed = new Set();
  const usage = { promptTokens: 0, completionTokens: 0 };
  const sys = `${TASK_SYSTEM}${instructions ? `\n\nPROJECT INSTRUCTIONS (follow them):\n${String(instructions).slice(0, 8000)}` : ''}`;
  const msgs = [{ role: 'system', content: sys }, { role: 'user', content: `${task}${curPlan.length ? `\n\nThe plan so far:\n${curPlan.map((p, i) => `${i + 1}. [${p.done ? 'x' : ' '}] ${p.step}`).join('\n')}` : ''}` }];
  const specs = toolSpecs({ shell });
  const files = async () => (await fs.list()).filter(f => !/(^|\/)(\.git|node_modules|target|dist|build|\.vexyline)\//.test(f.path));
  let latestRound = msgs.length;
  let summary = null;
  let blocked = false;

  const tools = {
    async plan(a) { curPlan = (a.steps || []).map(x => ({ step: String(x.step || x), done: !!x.done })).slice(0, 40); onEvent({ t: 'plan', plan: curPlan }); return `Plan: ${curPlan.filter(x => x.done).length}/${curPlan.length} done.`; },
    async glob(a) {
      const re = globToRegex(a.pattern);
      const list = (await files()).filter(f => !re || re.test(f.path)).sort((x, y) => x.path.localeCompare(y.path));
      return list.length ? `${list.length} file(s):\n${list.slice(0, 400).map(f => `${f.path}  ${f.size ?? '?'} B`).join('\n')}` : 'No file matches.';
    },
    async grep(a) {
      const r = await grepFiles({ list: files, read: fs.read }, { pattern: a.pattern, glob: a.glob, context: a.context ?? 2, ignoreCase: !!a.ignore_case, literal: !!a.literal, max: 80 });
      return grepText(r, { pattern: a.pattern });
    },
    async read_file(a) {
      const text = await fs.read(a.path);
      if (text == null) return `No file ${a.path}.`;
      const rev = sha(text);
      const from = Math.max(1, parseInt(a.from_line, 10) || 1);
      const to = parseInt(a.to_line, 10) || from + 199;
      if (ws.covers('', a.path, { revision: rev, from, to })) return `${a.path} ${from}–${to}: already in your WORKING SET, unchanged — use it there.`;
      const out = numbered(text, { from, to, maxChars: 24000 });
      ws.touch('', a.path, text, { revision: rev, from: out.from, to: out.to });
      return `${a.path} (lines ${out.from}-${out.to} of ${out.total})\n${out.text}${out.more ? `\n[… more: from_line=${out.nextLine}]` : ''}`;
    },
    async edit_file(a) {
      const text = await fs.read(a.path);
      if (text == null) return `No file ${a.path}. (A new file: write_file.)`;
      const res = applyEdits(text, Array.isArray(a.edits) ? a.edits : []);
      if (res.rejected.length) return `Nothing changed:\n${res.rejected.map(x => `- ${x.error}${x.current ? `\n  now:\n${x.current}` : ''}`).join('\n')}`;
      await fs.write(a.path, res.text);
      changed.add(a.path);
      const lo = Math.min(...res.applied.map(x => x.from || 1)); const hi = Math.max(...res.applied.map(x => x.newTo || x.from || 1));
      ws.update('', a.path, res.text, { revision: sha(res.text), around: [lo, hi] });
      onEvent({ t: 'file', path: a.path, kind: 'edit' });
      return `${res.applied.length} change(s) to ${a.path}:\n${res.hunks.join('\n…\n').split('\n').slice(0, 60).join('\n')}`;
    },
    async write_file(a) {
      const before = a.append ? await fs.read(a.path) : null;
      const text = a.append ? `${before ?? ''}${a.content}` : String(a.content ?? '');
      const existed = (await fs.read(a.path)) != null;
      await fs.write(a.path, text);
      changed.add(a.path);
      ws.update('', a.path, text, { revision: sha(text), created: true, around: [Math.max(1, (before ?? '').split('\n').length), text.split('\n').length] });
      onEvent({ t: 'file', path: a.path, kind: existed ? 'edit' : 'create' });
      return `Wrote ${a.path} (${text.length} characters${a.append ? ', appended' : ''}).`;
    },
    async run(a) {
      if (!shell) return 'No shell here.';
      const r = await shell.run(String(a.command || ''), { timeoutMs: Math.min(600, Math.max(5, parseInt(a.timeout_s, 10) || 120)) * 1000 });
      const tail = (s, n) => (String(s || '').length > n ? `…${String(s).slice(-n)}` : String(s || ''));
      return `exit ${r.exit}\n${tail(r.stdout, 6000)}${r.stderr ? `\nstderr:\n${tail(r.stderr, 3000)}` : ''}`;
    },
    async finish(a) { summary = String(a.summary || '').trim() || 'Done.'; blocked = a.blocked === true; return 'Finished.'; },
  };

  let step = 0;
  try {
    for (; step < maxSteps; step++) {
      if (signal?.aborted) return result('stopped');
      const block = ws.render().text;
      const shaped = shapeToolHistory(msgs, { budgetChars: Math.max(8000, requestChars - block.length), latestRound, workingSet: true }).msgs;
      const send = block ? [{ ...shaped[0], content: `${shaped[0].content}\n\n${block}` }, ...shaped.slice(1)] : shaped;
      const out = await provider.generate({ messages: send, tools: specs, maxTokens }, { signal });
      usage.promptTokens += out.usage?.promptTokens || 0; usage.completionTokens += out.usage?.completionTokens || 0;
      if (out.text) onEvent({ t: 'text', text: out.text });
      if (!out.toolCalls?.length) {
        // An answer without tools: the task is over (or it asks something).
        summary = summary || String(out.text || '').trim() || 'Done.';
        return result(blocked ? 'blocked' : 'done');
      }
      msgs.push({ role: 'assistant', content: out.text || '', toolCalls: out.toolCalls });
      latestRound = msgs.length;
      for (const call of out.toolCalls) {
        const fn = tools[call.name];
        let content;
        onEvent({ t: 'step', name: call.name, label: `${call.name} ${call.args?.path || call.args?.pattern || call.args?.command || ''}`.trim() });
        try {
          if (call.args?.__cut) content = `Your ${call.name} call was CUT OFF (${call.args.__chars} characters arrived). Send less per call: write the start, then append: true parts; for edits, smaller passages.`;
          else content = fn ? await fn(call.args || {}) : `Unknown tool ${call.name}.`;
        } catch (e) { content = `Error: ${e?.message || e}`; }
        msgs.push({ role: 'tool', toolCallId: call.id, name: call.name, content: String(content) });
      }
      if (summary) return result(blocked ? 'blocked' : 'done');
    }
    return result('out_of_steps');
  } catch (e) {
    if (e?.name === 'AbortError' || signal?.aborted) return result('stopped');
    summary = `Failed: ${e?.message || e}`;
    return result('failed');
  }

  function result(status) {
    const r = { status, summary: summary || (status === 'out_of_steps' ? 'Out of steps — continue to go on from the plan.' : ''), plan: curPlan, changed: [...changed], workingSet: ws.toJSON(), steps: step, usage };
    onEvent({ t: 'done', ...r });
    return r;
  }
}
