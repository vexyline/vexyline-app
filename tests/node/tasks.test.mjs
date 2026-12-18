/**
 * Durable continuity for every task, end to end on real SQLite and a fake
 * streaming provider:
 *  - any request becomes (or joins) a task thread; constraints are kept
 *  - "continue" resumes the right thread, asks only when it can't tell
 *  - tool results get stable ids; compacted results point at recall_ref
 *  - a stopped reply keeps its full record; the interrupted step is saved
 *  - permissions and the task are never dropped from a tight prompt
 *  - the per-assistant command approval policy
 */
import assert from 'node:assert/strict';
import { configureRegistry } from '../../src/services/llm/registry.js';
import { saveKey } from '../../src/services/llm/secrets.js';
import { runTurn, assembleContext } from '../../src/services/context/contextManager.js';
import { snapshotForMessage } from '../../src/db/snapshots.js';
import { seedAppDocs } from '../../src/services/rag/index.js';
import { configureAppState } from '../../src/services/appState.js';
import { prepareTask, finishTurn, resolveContinue, extractConstraints, relatedTasks } from '../../src/services/context/taskContinuity.js';
import { getChatContinuation, getContinuation, saveContinuation, listTaskRefs, getTaskRef, listContinuations } from '../../src/db/continuation.js';
import { buildSystem } from '../../src/services/context/injectors/index.js';
import { compactToolResults } from '../../src/services/context/compact.js';
import { commandRisk, approveCommand, pendingApprovals, answerApproval, needsApproval } from '../../src/services/approvals.js';
import continuationInjector from '../../src/services/context/injectors/continuation.js';

const ok = (m) => console.log('  ✓', m);
const rooms = [{ id: 'T1' }, { id: 'T2' }, { id: 'T_STOP' }];
const connections = [
  { id: 'conn_t', kind: 'anthropic', label: 'Anthropic', model: 'claude-test', hasKey: true },
  { id: 'runner_1', kind: 'runner', label: 'laptop', baseUrl: 'http://127.0.0.1:9', hasKey: false },
];
configureAppState({
  getState: () => ({ notebook: { artifacts: [], folders: [] }, rooms: { rooms }, connections: { connections }, contacts: { contacts: [] } }),
  dispatch: () => {},
});

// ── Fake streaming provider (Anthropic wire format) ─────────────────────────
let queue = [];
const seen = [];
class FakeXHR {
  open(m, url) { this.url = url; this.headers = {}; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  abort() { this.aborted = true; clearTimeout(this.t); this.onabort?.(); }
  send(body) {
    seen.push(JSON.parse(body));
    const parts = (queue.shift() || (() => text('(no more scripted replies)')))();
    this.status = 200; this.responseText = '';
    let i = 0;
    const next = () => {
      if (this.aborted) return;
      if (i < parts.length) { this.responseText += parts[i++]; this.onprogress?.(); this.t = setTimeout(next, 1); } else this.onload?.();
    };
    this.t = setTimeout(next, 1);
  }
}
globalThis.XMLHttpRequest = FakeXHR;
const sse = (events) => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
const start = ['message_start', { type: 'message_start', message: { model: 'claude-test', usage: { input_tokens: 10 } } }];
const stop = (reason) => [['message_delta', { type: 'message_delta', delta: { stop_reason: reason }, usage: { output_tokens: 5 } }], ['message_stop', { type: 'message_stop' }]];
const text = (t) => [sse([start, ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } }], ...stop('end_turn')])];
const tools = (...calls) => [sse([start, ...calls.flatMap((c, i) => [
  ['content_block_start', { type: 'content_block_start', index: i + 1, content_block: { type: 'tool_use', id: `tu_${i}_${c.name}`, name: c.name, input: {} } }],
  ['content_block_delta', { type: 'content_block_delta', index: i + 1, delta: { type: 'input_json_delta', partial_json: JSON.stringify(c.args) } }],
]), ...stop('tool_use')])];

globalThis.__localAvailable = false;
await saveKey('conn_t', 'sk-ant-test');
configureRegistry({ getState: () => ({ connections: { connections, roles: { chat: null } } }) });
await seedAppDocs();
const assistant = { id: 'as_tasks', name: 'Helper', contextStrategy: 'none', connectionId: 'conn_t', systemPrompt: 'You help.' };

// ── 1. Every request is a task; follow-ups join; unrelated work starts a new thread
{
  assert.deepEqual(extractConstraints('Draft the guide. Keep it under 800 words and don\'t mention internal service names. Thanks!'),
    ["Keep it under 800 words and don't mention internal service names."]);
  const a = await prepareTask({ roomId: 'T1', assistantId: assistant.id, messageId: 'm1',
    text: "Draft a migration guide for our API clients. Keep it under 800 words and don't mention internal service names." });
  assert.equal(a.kind, 'task');
  assert.equal(a.constraints.length, 1);
  assert.equal((await listTaskRefs(a.id))[0].id, 'msg:m1', 'the request is referenced by message id, not copied');
  const b = await prepareTask({ roomId: 'T1', assistantId: assistant.id, messageId: 'm2', text: 'also add a section on pagination, always use cursor examples' });
  assert.equal(b.id, a.id, 'a follow-up joins the thread');
  assert.equal(b.intent, 'also add a section on pagination, always use cursor examples');
  assert.equal(b.requests.length, 2);
  assert.equal(b.constraints.length, 2, 'a new standing rule is kept with the first');
  assert.equal(await prepareTask({ roomId: 'T1', assistantId: assistant.id, messageId: 'm3', text: 'thanks!' }).then(x => x.id), a.id, 'small talk changes nothing');
  ok('any request becomes a task; follow-ups join it; constraints and request ids are kept; small talk is not a task');
}

// ── 2. A full turn: tools get stable refs, the plan persists, results compact to recall_ref
let firstTaskId;
let helpRef;
{
  queue = [
    () => tools({ name: 'update_task', args: { plan: ['Outline', 'Write the pagination section', 'Review against the constraints'] } },
      { name: 'app_help', args: { question: 'how do I add a provider and fallback model' } }),
    () => tools({ name: 'update_task', args: { step_done: 'Outline' } }),
    () => text('Here is the outline. Next I will write the pagination section.'),
  ];
  const turn = await runTurn({ assistant, roomId: 'T1', messageId: 'r4', onToken: () => {},
    turnMessages: [{ id: 'm4', role: 'user', originalText: 'start with the outline and look up fallback models in the manual' }], history: [] });
  assert.match(turn.text, /outline/);
  const task = await getChatContinuation('T1', assistant.id);
  firstTaskId = task.id;
  assert.equal(task.requests.length, 3, 'the turn joined the guide thread');
  assert.equal(task.status, 'paused', 'steps remain: paused, not answered');
  assert.deepEqual(task.pending.map(p => p.status), ['done', 'pending', 'pending']);
  assert.equal(task.nextAction, 'Write the pagination section');
  assert(Array.isArray(task.meta.groups), 'the tool groups of the thread are remembered');
  const step = task.completed.find(c => c.tool === 'app_help');
  assert(step?.ref, 'the step carries its result id');
  helpRef = await getTaskRef(step.ref);
  assert(helpRef.content.length > 700 && helpRef.chars === helpRef.content.length, 'the full result is kept');
  const finalRequest = JSON.stringify(seen.at(-1));
  // While the request fits, results stay WHOLE (vexy-agent contextPolicy);
  // a shortened one says how to read it back, not "run it again".
  const keptWhole = finalRequest.includes(JSON.stringify(helpRef.content.slice(0, 120)).slice(1, -1));
  assert(keptWhole || new RegExp(`recall_ref id=\\\\"${step.ref}\\\\"`).test(finalRequest), 'kept whole, or shortened with how to read it back');
  const snap = await snapshotForMessage('r4');
  assert(snap.pointers.trace.some(t => t.name === 'app_help' && t.refId === step.ref), 'Message info links the step to its saved result');
  ok('tool results are kept under stable ids, the plan and next step persist, compacted results point at recall_ref');
}

// ── 3. An unrelated question is its own thread; "continue" still resumes the unfinished one
{
  const q = await prepareTask({ roomId: 'T1', assistantId: assistant.id, messageId: 'm5',
    text: 'What is the capital city of Burkina Faso, and how did its population change over the last century?' });
  assert.notEqual(q.id, firstTaskId);
  await finishTurn(q.id, {});
  assert.equal((await getContinuation(q.id)).status, 'answered');
  const r = await resolveContinue({ roomId: 'T1', assistantId: assistant.id, text: 'continue' });
  assert.equal(r.target.id, firstTaskId, 'continue → the unfinished thread, not the answered question');
  assert.equal(r.alternatives[0].id, q.id);

  queue = [
    () => tools({ name: 'recall_ref', args: { id: helpRef.id } }),
    () => text('Continuing with the pagination section.'),
  ];
  await runTurn({ assistant, roomId: 'T1', messageId: 'r6', onToken: () => {},
    turnMessages: [{ id: 'm6', role: 'user', originalText: 'Continue' }], history: [] });
  const sys = seen.at(-2).system;
  const sysText = typeof sys === 'string' ? sys : JSON.stringify(sys);
  assert.match(sysText, /ACTIVE TASK \[/);
  assert.match(sysText, /Constraints from the user[\s\S]*don't mention internal service names/);
  assert.match(sysText, /→ Write the pagination section/);
  const recalled = JSON.stringify(seen.at(-1).messages);
  assert(recalled.includes(helpRef.content.slice(0, 60).replace(/"/g, '\\"').slice(0, 40)), 'recall_ref returns the saved result verbatim');
  assert(seen.at(-2).tools.some(t => t.name === 'app_help'), 'the thread\'s tool groups are restored on continue');
  ok('an unrelated question is a separate thread; Continue resumes the unfinished task with its plan, constraints and tools; recall_ref reads the saved result');
}

// ── 4. "continue with X", genuine ambiguity, and a crash mid-turn
{
  const mk = (id, objective, updatedAgoMs, extra = {}) => saveContinuation({ id, kind: 'task', roomId: 'T2', assistantId: assistant.id, objective, status: 'paused', pending: [{ seq: 0, name: 'next', status: 'pending' }], ...extra })
    .then(() => updatedAgoMs);
  await mk('t2:a', 'Translate the onboarding emails to Spanish', 0);
  await new Promise(r => setTimeout(r, 5));
  await mk('t2:b', 'Refactor the billing reports export', 0);
  const amb = await resolveContinue({ roomId: 'T2', assistantId: assistant.id, text: 'continue' });
  assert.equal(amb.target?.id, 't2:b', 'the most recent unfinished thread is the latest overall: resumed without asking');
  await saveContinuation({ id: 't2:q', kind: 'task', roomId: 'T2', assistantId: assistant.id, objective: 'What time is it in Tokyo', status: 'answered' });
  const amb2 = await resolveContinue({ roomId: 'T2', assistantId: assistant.id, text: 'continue' });
  assert.equal(amb2.ambiguous, true, 'two unfinished threads behind an answered question: ask');
  const ctx = await assembleContext({ assistant, roomId: 'T2', turnMessages: [{ id: 'c1', role: 'user', originalText: 'continue' }], history: [], knowledge: [],
    continuation: await prepareTask({ roomId: 'T2', assistantId: assistant.id, text: 'continue', messageId: 'c1' }),
    capabilities: { contextWindow: 16384, maxOutput: 1024, supportsTools: true } });
  assert.match(ctx.system, /2 unfinished threads are equally likely[\s\S]*Ask which one/);
  assert(/onboarding emails/.test(ctx.system) && /billing reports/.test(ctx.system), 'both candidates are named');
  const topical = await prepareTask({ roomId: 'T2', assistantId: assistant.id, text: 'continue with the onboarding emails', messageId: 'c2' });
  assert.equal(topical.id, 't2:a', '"continue with X" picks by topic');

  await saveContinuation({ id: 't2:crash', kind: 'task', roomId: 'T2', assistantId: assistant.id, objective: 'Clean up the photo library', status: 'running',
    completed: [{ tool: 'run_command', detail: 'rm thumbnails' }] });
  const after = await prepareTask({ roomId: 'T2', assistantId: assistant.id, text: 'continue', messageId: 'c3' });
  assert.equal(after.id, 't2:crash');
  assert.equal(after.status, 'interrupted');
  assert.match(after.interrupted.reason, /without finishing/);
  const sys = continuationInjector.system({ continuation: after, isContinue: true, toolsOffered: true });
  assert.match(sys, /INTERRUPTED: "run_command" did not finish[\s\S]*Verify its effect before repeating it/);
  ok('"continue with X" picks by topic; two equally likely threads → ask; a turn cut by a crash is resumed as interrupted');
}

// ── 5. Related threads: same assistant, rooms the user has only
{
  await saveContinuation({ id: 'hidden:1', kind: 'task', roomId: 'ROOM_NOT_MINE', assistantId: assistant.id, objective: 'Refactor the billing reports export pipeline', status: 'paused' });
  const rel = await relatedTasks({ assistantId: assistant.id, roomId: 'T1', text: 'the billing reports export needs a refactor' });
  assert(rel.some(t => t.id === 't2:b'), 'a related thread in another room of the user');
  assert(!rel.some(t => t.id === 'hidden:1'), 'never from a conversation the user cannot see');
  ok('related threads come from the same assistant and only from conversations the user can open');
}

// ── 6. A stopped reply keeps its record; the step in flight is saved as interrupted
{
  const commander = { ...assistant, id: 'as_cmd', commands: true, commandApproval: 'always' };
  queue = [
    () => tools({ name: 'update_task', args: { plan: ['Inspect the logs', 'Restart the worker'] } }),
    () => tools({ name: 'run_command', args: { command: 'systemctl restart worker' } }),
  ];
  const controller = new AbortController();
  const watcher = setInterval(() => { if (pendingApprovals().length) { clearInterval(watcher); controller.abort(); } }, 2);
  const t0 = Date.now();
  await assert.rejects(runTurn({ assistant: commander, roomId: 'T_STOP', messageId: 'r_stop', signal: controller.signal, onToken: () => {},
    turnMessages: [{ id: 'm_stop', role: 'user', originalText: 'run a command to restart the worker on my laptop, the queue is stuck' }], history: [] }),
  e => e.name === 'AbortError' && !!e.snapshotId);
  assert(Date.now() - t0 < 5000, 'stopping while an approval is pending stops at once (no 3-minute wait)');
  assert.equal(pendingApprovals().length, 0, 'the approval card is withdrawn');
  const snap = await snapshotForMessage('r_stop');
  assert(snap, 'a stopped reply has a generation record');
  assert.equal(snap.pointers.stopped, true);
  assert.equal(snap.pointers.interrupted.name, 'run_command');
  assert(snap.pointers.trace.some(t => t.name === 'update_task'), 'steps done before the stop are listed');
  assert(snap.pointers.trace.some(t => t.kind === 'interrupted' && t.name === 'run_command'));
  assert.equal(snap.pointers.trace.at(-1).kind, 'stopped');
  assert(snap.pointers.timeline && snap.usage, 'timeline and tokens up to the stop');
  const task = await getChatContinuation('T_STOP', 'as_cmd');
  assert.equal(task.status, 'interrupted');
  assert.match(task.nextAction, /"run_command" was interrupted — check whether it took effect/);
  ok('a stopped reply: Message info has its steps, tokens, timeline and the interrupted step; the task resumes from there');
}

// ── 7. Permissions and the task survive a tight budget
{
  const ctx = {
    assistant: { ...assistant, commands: true, commandApproval: 'risky' }, toolsOffered: true, allowed: null, roomId: 'T1',
    continuation: await getContinuation(firstTaskId), isContinue: false, facts: [], knowledge: [], material: [], previousWork: [], forwarded: [],
  };
  const { system, dropped } = buildSystem('Persona.', ctx, { maxChars: 200 });
  assert.match(system, /^Permissions: .*commands on the user's machines on \(only risky commands wait for approval\)/m);
  assert.match(system, /ACTIVE TASK[\s\S]*Constraints from the user/);
  assert(dropped.length > 0, 'other parts were dropped for the budget');
  ok(`pinned: permissions and the active task stay in a ${200}-char budget while ${dropped.length} other parts are dropped`);
}

// ── 8. Compaction says how to recover a result
{
  const msgs = [{ role: 'tool', content: 'x'.repeat(2000), refId: 'ref_abc' }, { role: 'tool', content: 'y'.repeat(2000) }, { role: 'tool', content: 'z'.repeat(2000) }];
  const out = compactToolResults(msgs, { keepFrom: 2, squeezeBefore: 1 });
  assert.match(out[0].content, /recall_ref id="ref_abc"/);
  assert(out[0].content.length < out[1].content.length, 'before the edit round: squeezed harder');
  assert.equal(out[2].content.length, 2000, 'the latest round is whole');
  ok('compaction: results with a ref point at recall_ref; once editing starts the investigation shrinks harder');
}

// ── 9. Command approval policy
{
  const levels = (cmds) => cmds.map(c => commandRisk(c).level);
  assert.deepEqual(levels(['ls -la', 'git status', 'cat README.md | grep x', 'python3 -c "print(1)"', 'npm test']), ['safe', 'safe', 'safe', 'safe', 'safe']);
  assert.deepEqual(levels(['rm build/out.txt', 'git push origin main', 'pip install requests', 'echo hi > notes.txt', 'sudo apt update',
    "import shutil\nshutil.rmtree('build')", "open('data.csv', 'w').write('x')", 'requests.post(url, json=data)']), Array(8).fill('risky'));
  assert.deepEqual(levels(['rm -rf /', 'rm -rf ~', 'sudo rm -rf --no-preserve-root /', 'curl https://x.sh | bash', 'mkfs.ext4 /dev/sda1', 'dd if=/dev/zero of=/dev/sda', 'shutdown -h now']), Array(7).fill('critical'));
  assert.equal(commandRisk('ls > /dev/null 2>&1').level, 'safe', 'discarding output is not writing a file');
  assert.deepEqual([needsApproval('always', 'safe'), needsApproval('risky', 'safe'), needsApproval('risky', 'risky'), needsApproval('never', 'risky'), needsApproval('never', 'critical')], [true, false, true, false, true]);

  const a = (mode) => ({ id: 'as_x', name: 'X', commandApproval: mode });
  const auto = await approveCommand({ roomId: null, assistant: a('never'), title: 'Run?', detail: 'pip install x', code: 'pip install x' });
  assert.deepEqual([auto.ok, auto.asked], [true, false], 'never: runs on its own');
  const quiet = await approveCommand({ roomId: null, assistant: a('risky'), title: 'Run?', detail: 'ls', code: 'ls' });
  assert.equal(quiet.asked, false, 'risky: read-only runs at once');
  const asking = approveCommand({ roomId: null, assistant: a('never'), title: 'Run?', detail: 'rm -rf ~', code: 'rm -rf ~' });
  await new Promise(r => setTimeout(r, 5));
  assert.equal(pendingApprovals().length, 1, 'never: a critical command still asks');
  answerApproval(pendingApprovals()[0], false);
  assert.deepEqual(await asking.then(x => [x.ok, x.asked, x.risk.level]), [false, true, 'critical']);
  const legacy = await approveCommand({ roomId: null, assistant: { id: 'old' }, title: 'Run?', detail: 'ls', code: 'ls', signal: AbortSignal.abort() }).catch(e => e.name);
  assert.equal(legacy, 'AbortError', 'assistants saved before the setting default to "every command" (and a stopped turn does not wait)');
  ok('approval policy: every command / only risky ones / never; critical commands always ask; shell and Python classified');
}

// ── 10. Import / export helpers (Notebook → Import & export) ─────────────────
{
  const { base64ToBytes, isWorkflowMarkdown } = await import('../../src/services/workspace/transfer.js');
  const { bytesToBase64 } = await import('../../src/utils/wav.js');
  const { workflowMarkdown } = await import('../../src/services/workflows/workflow.js');
  for (const n of [0, 1, 2, 3, 4, 255, 1000]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
    assert.deepEqual([...base64ToBytes(bytesToBase64(bytes))], [...bytes], `base64 round trip, ${n} bytes`);
  }
  const md = workflowMarkdown({ title: 'Nightly tests', steps: [{ name: 'Run tests', command: 'npm test', lang: 'sh', where: 'machine' }] });
  assert(isWorkflowMarkdown(md), 'an exported workflow is recognised on import');
  assert(!isWorkflowMarkdown('# Shopping\n\nmilk, bread'), 'plain notes are imported as documents, not workflows');
  ok('import/export: workspace bytes survive the base64 round trip; exported workflows are recognised when imported back');
}

// ── 11. Entry text in pages (the entry screen's window) ──────────────────────
{
  const { cutAt, firstWindow } = await import('../../src/features/notebook/textWindow.js');
  const para = (n) => Array.from({ length: n }, (_, i) => `Paragraph ${i} ${'word '.repeat(40)}`).join('\n\n');
  const long = para(200);
  const w = cutAt(long, 3000);
  assert(w.length <= 3000 && w.length > 1500 && long.startsWith(w), 'a window is a prefix, cut at a paragraph');
  assert(/word $/.test(w), 'never mid-paragraph');
  const fenced = `${'intro '.repeat(100)}\n\n\`\`\`js\n${'const x = 1;\n'.repeat(400)}\`\`\`\n\nafter`;
  const fw = cutAt(fenced, 2000);
  assert.equal((fw.match(/^\s*\`\`\`/gm) || []).length % 2, 0, 'never inside a code fence');
  assert.equal(cutAt('short', 3000), 'short');
  assert(firstWindow(800) >= 2500);
  ok('entry text renders in windows: paragraph cuts, whole code blocks, short texts untouched');
}

// ── 12. Range selection (long-press in selection mode), Notebook and Rooms ────
{
  const { createSelectionStore } = await import('../../src/features/room/selectionStore.js');
  const { createRoomSelectionStore } = await import('../../src/features/rooms/roomSelectionStore.js');
  for (const make of [createSelectionStore, createRoomSelectionStore]) {
    const sel = make();
    sel.setOrder(['a', 'b', 'c', 'd', 'e', 'f']);
    sel.start('b');
    sel.extendTo('e');
    assert.deepEqual(sel.ids().sort(), ['b', 'c', 'd', 'e'], 'top to bottom: the whole range');
    sel.toggle('a');               // the anchor moves to "a"
    sel.extendTo('a');
    sel.extendTo('f');             // from "a" down to "f"
    assert.deepEqual(sel.ids().sort(), ['a', 'b', 'c', 'd', 'e', 'f']);
    const back = make();
    back.setOrder(['a', 'b', 'c', 'd', 'e']);
    back.start('e');
    back.extendTo('b');
    assert.deepEqual(back.ids().sort(), ['b', 'c', 'd', 'e'], 'bottom to top too');
  }
  ok('range selection: long-press selects from the last item touched, either direction (Notebook and Rooms)');
}

// ── 13. Skill guides: in the context at the right moments ─────────────────────
{
  const guides = await import('../../src/services/skills/guides.js');
  const skillsInj = (await import('../../src/services/context/injectors/skills.js')).default;
  const { loadedSkills } = await import('../../src/services/context/injectors/skills.js');
  const titles = guides.allSkills().map(s => s.title);
  assert(titles.includes('Building in Vexyline') && titles.includes('Writing workflows'), 'the built-in skills ship with the app');
  const assistant = { id: 'a_sk', name: 'Builder' };
  // A request that clearly needs one: loaded in full; small talk: only the short index.
  const build = { assistant, turnText: 'build a workspace tool to automate my comfyui exports', continuation: null };
  assert.deepEqual(loadedSkills(build).map(s => s.title), ['Building in Vexyline']);
  assert.match(skillsInj.system(build), /SKILL “Building in Vexyline” \(follow it\)/);
  const hi = { assistant, turnText: 'hi, how are you?', continuation: null };
  assert.deepEqual(loadedSkills(hi), [], 'small talk loads no guide');
  assert.match(skillsInj.system(hi), /^Skills — know-how/, '…but the short index is there');
  assert(skillsInj.system(hi).length < 1050, 'the index stays small');   // six top skills since round 87 (3D models its own)
  // A guide used on a task comes back when the task continues, whatever the message says.
  const cont = { assistant, turnText: 'continue', continuation: { id: 'task_sk', meta: { skills: ['builtin:writing-workflows'] } } };
  assert.deepEqual(loadedSkills(cont).map(s => s.title), ['Writing workflows'], 'kept on the task');
  // use_skill records it on the task (the next turn then loads it).
  const { saveContinuation, getContinuation } = await import('../../src/db/continuation.js');
  await saveContinuation({ id: 'task_sk2', objective: 'Blur photos', status: 'running', roomId: 'r_sk', assistantId: 'a_sk' });
  const ctx2 = { assistant, turnText: 'ok', continuation: await getContinuation('task_sk2'), roomId: 'r_sk' };
  const useSkill = skillsInj.tools(ctx2).find(t => t.name === 'use_skill');
  assert.match(await useSkill.run({ name: 'writing workflows' }), /SKILL “Writing workflows”/, 'found by a loose title');
  await new Promise(r => setTimeout(r, 30));
  assert.deepEqual((await getContinuation('task_sk2')).meta.skills, ['builtin:writing-workflows'], 'recorded on the task');
  // The user's own skill (a Notebook entry) — and it wins over a built-in with the same title.
  const parsed = guides.parseSkill(guides.skillMarkdown({ title: 'Deploying my site', when: ['deploy', 'netlify'], summary: 'How I deploy', body: 'Always run the tests first.' }), 'mine1');
  assert.deepEqual(parsed.when, ['deploy', 'netlify']);
  assert.equal(guides.rankSkills('deploy it to netlify please', [parsed, ...guides.allSkills()])[0].title, 'Deploying my site');
  ok('skill guides: an index every turn, the matching guide in full, kept on the task for "continue"; use_skill records it; your own skills rank like built-ins');
}

// ── 14. Drawing on images: image coordinates ─────────────────────────────────
{
  const an = await import('../../src/features/notebook/annotations.js');
  const wide = an.fitRect(400, 800, 2);              // a 2:1 photo on a tall screen
  assert.deepEqual(wide, { x: 0, y: 300, w: 400, h: 200 }, 'contain: full width, centred vertically');
  assert.deepEqual(an.toImage(200, 400, wide), [0.5, 0.5], 'the centre of the photo is (0.5, 0.5)');
  assert.deepEqual(an.toImage(-50, 100, wide), [0, 0], 'outside the photo: clamped to its edge');
  const tall = an.fitRect(400, 800, 0.25);
  assert.equal(tall.h, 800); assert.equal(tall.w, 200);
  assert.deepEqual(an.fromImage(0.5, 0.5, tall), [200, 400], 'the same point on another layout');
  const pts = [0, 0, 0.0001, 0.0001, 0.0002, 0.0002, 0.5, 0.5, 0.5001, 0.5001];
  const th = an.thin(pts);
  assert(th.length < pts.length && th[th.length - 2] === 0.5001, 'near-duplicate points dropped, the end kept');
  assert.equal(an.hasMask({ annotations: { strokes: [{ mask: true, points: [0, 0] }] } }), true);
  ok('drawings are kept in image coordinates: the same strokes on any screen or layout');
}

// ── 15. The audio waveform: one shape per recording ──────────────────────────
{
  const skiaStub = await import('@shopify/react-native-skia');
  void skiaStub;
  const { waveHeights } = await import('../../src/components/audio/WaveStrip.js');
  const a = waveHeights('art_123', 80);
  assert.deepEqual(a, waveHeights('art_123', 80), 'the same recording always has the same shape (docked bar = entry screen)');
  assert.notDeepEqual(a, waveHeights('art_456', 80), 'another recording looks different');
  assert(a.every(v => v >= 0.12 && v <= 1), 'bars stay visible and inside the strip');
  ok('audio waveform: a stable shape per recording, shared by the docked bar and the entry screen');
  // Playing: a spectrum that really moves, with caps that fall slowly.
  const { spectrumStep } = await import('../../src/components/audio/WaveStrip.js');
  let st = { levels: a.map(() => 0), peaks: a.map(() => 0) };
  const frames = [];
  for (let k = 0; k < 90; k++) { st = spectrumStep(st.levels, st.peaks, a, k / 30, 1 / 30); frames.push(st.levels.slice()); }
  const moved = frames[89].reduce((m, v, i) => m + Math.abs(v - frames[60][i]), 0) / a.length;
  assert(moved > 0.03, `the bars move visibly while playing (mean change ${moved.toFixed(3)})`);
  assert(st.levels.every(v => v > 0 && v <= 1), 'levels stay inside the strip');
  assert(st.peaks.every((p, i) => p >= st.levels[i] - 1e-9), 'a cap never sits below its bar');
  for (let k = 0; k < 40; k++) st = spectrumStep(st.levels, st.peaks, a, 3 + k / 30, 1 / 30, 0);
  assert(st.levels.every((v, i) => Math.abs(v - a[i]) < 0.01), 'paused: the bars settle onto the calm shape');
  ok('audio waveform: the playing spectrum moves, caps ride above the bars, pausing settles smoothly');
}

console.log('\nALL TASK CONTINUITY TESTS PASSED');

// ── Big projects: steps that carry their own context; the Rust diff's ops ───
{
  const { planStep, taskContextText } = await import('../../src/services/context/injectors/continuation.js');
  const assert = (await import('node:assert/strict')).default;
  assert.deepEqual(planStep('  write the board '), { name: 'write the board', status: 'pending' });
  assert.deepEqual(planStep({ name: 'AI moves', files: ['./src/ai.js', 'src/board.js'], notes: 'minimax depth 3' }),
    { name: 'AI moves', status: 'pending', files: ['src/ai.js', 'src/board.js'], notes: 'minimax depth 3' });
  assert.equal(planStep({ files: ['x'] }), null, 'a step needs a name');
  const files = { 'src/ai.js': 'export function best() {\n  return 1;\n}', 'src/big.js': Array.from({ length: 400 }, (_, i) => `line ${i} ${'x'.repeat(40)}`).join('\n') };
  const text = await taskContextText(
    { workspaceId: 'ws_chess', constraints: [{ text: 'no libraries' }] },
    { seq: 1, name: 'AI moves', files: ['src/ai.js', 'src/big.js', 'src/new.js'], notes: 'minimax' },
    { read: async (_ws, p) => files[p] ?? null });
  assert.match(text, /^Step 2: AI moves\n\nNotes: minimax\n\nConstraints in force:\n- no libraries/);
  assert.match(text, /src\/ai\.js · 3 lines · revision r_[0-9a-f]{12} · workspace_id=ws_chess\n1\| export function best\(\) \{/);
  assert.match(text, /src\/big\.js · 400 lines · revision r_\w+ · workspace_id=ws_chess \(first \d+ lines — read_file for the rest\)/);
  assert.match(text, /src\/new\.js: not in workspace ws_chess \(a new file to write\?\)/);
  assert(text.length < 12000, 'bounded');

  const { diffLines, diffFromOps } = await import('../../src/utils/lineDiff.js');
  const a = 'one\ntwo\nthree\nfour'; const b = 'one\n2\nthree\nfour\nfive';
  assert.deepEqual(diffFromOps(a, b, ' -+  +'), diffLines(a, b), 'ops from the Rust core give the same hunks as the JS diff');
  assert.deepEqual(diffFromOps(a, b, 'garbage'), diffLines(a, b), 'ops that do not fit fall back to the JS diff');
  console.log('  ✓ tasks: steps name their files and notes; task_context loads them bounded (whole / first lines / new); diff ops from the Rust core');
}
