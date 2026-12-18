/**
 * The coding engine (packages/vexy-agent): the working set (nothing read
 * twice, edits kept current, restored for "continue"), the context policy
 * (whole while it fits, reads become pointers), and the portable task loop
 * (the host worker's engine) run end to end with a scripted model.
 */
import assert from 'node:assert/strict';
import { createWorkingSet, mergeRanges } from '../../packages/vexy-agent/src/workingSet.js';
import { shapeToolHistory, charsOf, workingSetBudget } from '../../packages/vexy-agent/src/contextPolicy.js';
import { runTask } from '../../packages/vexy-agent/src/taskLoop.js';

const ok = (m) => console.log('  ✓', m);

// ── working set ─────────────────────────────────────────────────────────────
{
  assert.deepEqual(mergeRanges([[10, 20], [1, 5], [6, 8], [30, 40]]), [[1, 8], [10, 20], [30, 40]]);
  const ws = createWorkingSet({ maxChars: 100000 });
  const big = Array.from({ length: 600 }, (_, i) => `line ${i + 1}`).join('\n');
  ws.touch('w', 'src/big.js', big, { revision: 'r1', from: 100, to: 150 });
  assert(ws.covers('w', 'src/big.js', { revision: 'r1', from: 110, to: 140 }), 'a range inside what was read');
  assert(!ws.covers('w', 'src/big.js', { revision: 'r1', from: 140, to: 200 }), 'past it: not covered');
  assert(!ws.covers('w', 'src/big.js', { revision: 'r2', from: 110, to: 140 }), 'the file changed: read again');
  ws.touch('w', 'src/small.js', 'a\nb\nc', { revision: 's1', from: 2, to: 2 });
  assert(ws.covers('w', 'src/small.js', { revision: 's1', from: 1, to: 3 }), 'a small file is kept whole');
  // An edit: the working set shows the NEW text, with the changed lines.
  const edited = big.replace('line 300', 'line 300 CHANGED');
  ws.update('w', 'src/big.js', edited, { revision: 'r2', around: [300, 300] });
  const shown = ws.render().text;
  assert.match(shown, /300\| line 300 CHANGED/);
  assert.match(shown, /edited in this task/);
  assert.match(shown, /lines 100–150, 297–303 of 600/);
  assert(!/^1\| a$/m.test(shown) || /small\.js/.test(shown));
  // A file never read and not created stays out.
  assert.equal(ws.update('w', 'other.js', 'x', { revision: 'o' }), null);
  // Budget: what doesn't fit is named, not shown.
  const tight = createWorkingSet({ maxChars: 400 });
  tight.touch('w', 'a.js', big, { from: 1, to: 60 });
  tight.touch('w', 'b.js', big, { from: 1, to: 60 });
  const r = tight.render();
  assert.equal(r.left.length >= 1, true);
  assert.match(r.text, /not shown \(no room\)/);
  // Saved (paths + ranges) and restored with the files' CURRENT text.
  const saved = ws.toJSON();
  assert(saved.every(x => !('text' in x)), 'no text in the task record');
  const back = await createWorkingSet().reload(saved, async (_w, p) => (p === 'src/big.js' ? { text: edited, revision: 'r2' } : { text: 'a\nb\nc\nd', revision: 's2' }));
  assert(back.covers('w', 'src/big.js', { revision: 'r2', from: 120, to: 130 }));
  assert(back.covers('w', 'src/small.js', { revision: 's2', from: 1, to: 4 }), 'small file restored whole, current');
  assert.equal(workingSetBudget(1000000), 160000);
  ok('working set: covers / update / render within budget / save + restore (current text)');
}

// ── context policy ──────────────────────────────────────────────────────────
{
  const long = 'x'.repeat(5000);
  const msgs = [
    { role: 'system', content: 's' },
    { role: 'user', content: 'u' },
    { role: 'assistant', content: '', toolCalls: [{ id: '1', name: 'read_file', args: {} }] },
    { role: 'tool', name: 'read_file', content: `a.js (lines 1-80 of 80)\n${long}` },
    { role: 'assistant', content: '', toolCalls: [{ id: '2', name: 'grep', args: {} }] },
    { role: 'tool', name: 'grep', content: long },
    { role: 'assistant', content: '', toolCalls: [{ id: '3', name: 'grep', args: {} }] },
    { role: 'tool', name: 'grep', content: long },
  ];
  const roomy = shapeToolHistory(msgs, { budgetChars: 100000, latestRound: 7, workingSet: true });
  assert.equal(roomy.stage, 'whole');
  assert.match(roomy.msgs[3].content, /in the WORKING SET/, 'a used read is a pointer');
  assert.equal(roomy.msgs[5].content.length, 5000, 'other results stay WHOLE while they fit');
  const tight = shapeToolHistory(msgs, { budgetChars: 6000, latestRound: 7, workingSet: true });
  assert.notEqual(tight.stage, 'whole');
  assert(charsOf(tight.msgs) < charsOf(msgs));
  assert.equal(tight.msgs[7].content.length, 5000, 'the latest round is never shrunk first');
  ok('context policy: whole while it fits, reads become pointers, older results shrink only under pressure');
}

// ── the task loop (the host worker's engine) ────────────────────────────────
{
  const files = new Map([
    ['src/math.js', 'export function add(a, b) {\n  return a - b;\n}\n'],
    ['test/math.test.js', "import { add } from '../src/math.js';\nif (add(2, 2) !== 4) throw new Error('add');\n"],
    ['VEXYLINE.md', '- tests: node test/math.test.js'],
  ]);
  const fs = { list: async () => [...files.keys()].map(p => ({ path: p, size: files.get(p).length })), read: async p => files.get(p) ?? null, write: async (p, t) => { files.set(p, t); } };
  const ran = [];
  const shell = { run: async (cmd) => { ran.push(cmd); return files.get('src/math.js').includes('a + b') ? { exit: 0, stdout: 'ok', stderr: '' } : { exit: 1, stdout: '', stderr: 'Error: add' }; } };
  const script = [
    { toolCalls: [{ id: 'p', name: 'plan', args: { steps: [{ step: 'find add' }, { step: 'fix' }, { step: 'test' }] } }] },
    { toolCalls: [{ id: 'g', name: 'grep', args: { pattern: 'function add' } }] },
    { toolCalls: [{ id: 'r', name: 'read_file', args: { path: 'src/math.js' } }] },
    { toolCalls: [{ id: 'r2', name: 'read_file', args: { path: 'src/math.js', from_line: 1, to_line: 3 } }] },   // a re-read
    { toolCalls: [{ id: 'e', name: 'edit_file', args: { path: 'src/math.js', edits: [{ find: 'a - b', replace: 'a + b' }] } }] },
    { toolCalls: [{ id: 'x', name: 'run', args: { command: 'node test/math.test.js' } }] },
    { toolCalls: [{ id: 'f', name: 'finish', args: { summary: 'Fixed add (src/math.js); test passes.' } }] },
  ];
  const seen = [];
  const provider = { async generate({ messages }) { seen.push(messages); const s = script.shift(); return { text: '', ...s }; } };
  const events = [];
  const r = await runTask({ provider, fs, shell, task: 'add() is wrong — fix it', instructions: files.get('VEXYLINE.md'), onEvent: e => events.push(e) });
  assert.equal(r.status, 'done');
  assert.equal(files.get('src/math.js').includes('a + b'), true);
  assert.deepEqual(r.changed, ['src/math.js']);
  assert.deepEqual(ran, ['node test/math.test.js']);
  assert.match(seen[0][0].content, /PROJECT INSTRUCTIONS[\s\S]*node test\/math\.test\.js/);
  // The re-read was answered from the working set; the edit shows in it.
  const reread = seen[4].find(m => m.role === 'tool' && m.toolCallId === 'r2');
  assert.match(reread.content, /already in your WORKING SET/);
  assert.match(seen[5][0].content, /WORKING SET[\s\S]*return a \+ b;/);
  assert(events.some(e => e.t === 'file' && e.path === 'src/math.js') && events.some(e => e.t === 'plan'));
  assert.equal(r.summary, 'Fixed add (src/math.js); test passes.');
  assert(r.workingSet.some(x => x.path === 'src/math.js' && x.edited));
  ok('task loop: plan → grep → read (once) → edit → run tests → finish; instructions loaded; events streamed');

  // Cut write → told to send parts; out of steps → status says so; continue resumes the plan.
  const p2 = { async generate() { return { text: '', toolCalls: [{ id: 'c', name: 'write_file', args: { __cut: true, __chars: 9000 } }] }; } };
  const r2 = await runTask({ provider: p2, fs, task: 'x', maxSteps: 2, plan: [{ step: 'a', done: true }, { step: 'b' }] });
  assert.equal(r2.status, 'out_of_steps');
  assert.equal(r2.plan.length, 2);
  ok('task loop: cut calls answered with how to split; out of steps keeps the plan for --continue');
}

console.log('\nALL AGENT CORE TESTS PASSED');
