/**
 * Per-task model choice (services/llm/routing): sizes from model names, the
 * weight of a turn, the reordered chain, and the hand-over to a stronger model
 * (ask_stronger_model) surviving the agent loop.
 */
import assert from 'node:assert/strict';
import { modelWeight, turnWeight, routeTiers, READ_ONLY_TOOLS } from '../../src/services/llm/routing.js';
import { runAgent } from '../../src/services/context/agent.js';

const ok = (m) => console.log('  ✓', m);

// ── Sizes ───────────────────────────────────────────────────────────────────
{
  const w = (model) => modelWeight({ connectionId: 'c', model });
  assert.equal(w('gpt-4o-mini'), 1);
  assert.equal(w('gemini-2.5-flash'), 1);
  assert.equal(w('claude-haiku-5-5'), 1);
  assert.equal(w('llama-3.1-8b-instant'), 1);
  assert.equal(w('claude-opus-5-5'), 3);
  assert.equal(w('gemini-2.5-pro'), 3);
  assert.equal(w('llama-3.3-70b-versatile'), 3);
  assert.equal(w('claude-sonnet-5-5'), 2);
  assert.equal(w('gpt-4o'), 2);
  assert.equal(modelWeight({ connectionId: 'local' }), 1);
  assert.equal(modelWeight({ connectionId: 'c', model: 'gpt-4o-mini', weight: 'strong' }), 3);
  ok('model sizes from names; the device is light; the user override wins');
}

// ── Turn weight ─────────────────────────────────────────────────────────────
{
  const tw = (t, o) => turnWeight(t, o).weight;
  assert.equal(tw('run the backup workflow'), 'light');
  assert.equal(tw('Ejecuta la rutina de fotos'), 'light');
  assert.equal(tw('send me 10 more images'), 'light');
  assert.equal(tw('yes'), 'light');
  assert.equal(tw('continue'), 'light');
  assert.equal(tw('run `git status`'), 'light');
  assert.equal(tw('write a detailed report about the Q3 numbers', { groups: ['documents'] }), 'heavy');
  assert.equal(tw('refactor the store into slices'), 'heavy');
  assert.equal(tw('fix the bug in useRoomActions', { groups: ['maps'] }), 'heavy');
  assert.equal(tw('what do you think about my plan for tomorrow?'), 'normal');
  assert.equal(tw('x'.repeat(1000)), 'heavy');
  ok('turn weight: saved workflows, "more", short replies are light; documents and code are heavy');
}

// ── The chain ───────────────────────────────────────────────────────────────
{
  const tiers = [
    { connectionId: 'a', model: 'claude-opus-5-5' },
    { connectionId: 'b', model: 'gpt-4o-mini' },
    { connectionId: 'c', model: 'claude-sonnet-5-5' },
  ];
  const light = routeTiers(tiers, { weight: 'light', reason: 'workflow' });
  assert.equal(light.routed, true);
  assert.deepEqual(light.tiers.map(t => t.connectionId), ['b', 'a', 'c']);   // only #1 changes
  const heavy = routeTiers(tiers, { weight: 'heavy', reason: 'document' });
  assert.equal(heavy.routed, false);   // the user's #1 is already the strongest
  assert.equal(routeTiers(tiers, { weight: 'normal' }).routed, false);
  assert.equal(routeTiers(tiers, { weight: 'light' }, { enabled: false }).routed, false);
  assert.equal(routeTiers([tiers[0]], { weight: 'light' }).routed, false);
  const same = [{ connectionId: 'a', model: 'gpt-4o' }, { connectionId: 'b', model: 'claude-sonnet-5' }];
  assert.equal(routeTiers(same, { weight: 'light' }).routed, false);
  const up = routeTiers([{ connectionId: 'b', model: 'gpt-4o-mini' }, { connectionId: 'a', model: 'claude-opus-5-5' }], { weight: 'heavy' });
  assert.deepEqual(up.tiers.map(t => t.connectionId), ['a', 'b']);
  ok('routing reorders only the first model; off switch, one model or equal sizes leave the order alone');
}

// ── ask_stronger_model leaves the agent loop (not swallowed as a tool error) ─
{
  let rounds = 0;
  const provider = {
    generate: async () => {
      rounds += 1;
      return { text: '', toolCalls: [{ id: 't1', name: 'ask_stronger_model', args: { reason: 'needs a long analysis' } }], usage: {} };
    },
  };
  let used = null;
  const ESCALATE = {
    name: 'ask_stronger_model', description: 'hand over', parameters: { type: 'object', properties: {} },
    run: async (_a, turn) => { used = turn.used(); throw Object.assign(new Error('escalate'), { escalate: true, detail: 'needs a long analysis' }); },
  };
  const err = await runAgent({ provider, messages: [{ role: 'user', content: 'hi' }], tools: [ESCALATE], maxTokens: 100 }).catch(e => e);
  assert.equal(err.escalate, true);
  assert.equal(rounds, 1);
  assert.deepEqual(used, []);
  assert(READ_ONLY_TOOLS.has('list_workflows') && !READ_ONLY_TOOLS.has('run_command'));
  ok('the hand-over leaves the loop after one round; tools used so far are visible to it');
}

// ── A tool call CUT by the length limit is said to be cut (the create_app report) ─
{
  const budgets = [];
  let round = 0;
  let ran = 0;
  const provider = {
    generate: async ({ maxTokens, messages }) => {
      round += 1;
      budgets.push(maxTokens);
      if (round <= 2) return { text: '', stopReason: 'length', toolCalls: [{ id: `c${round}`, name: 'create_app', args: { __cut: true, __chars: 9137 } }], usage: {} };
      const last = messages[messages.length - 1];
      return { text: `seen: ${String(last.content).slice(0, 40)}`, toolCalls: [], usage: {} };
    },
  };
  const APP = { name: 'create_app', description: 'app', parameters: { type: 'object', properties: {} }, run: async () => { ran += 1; return 'saved'; } };
  const r = await runAgent({ provider, messages: [{ role: 'user', content: 'make an app' }], tools: [APP], maxTokens: 4096, longMaxTokens: 16000 });
  assert.deepEqual(budgets.slice(0, 2), [16000, 16000], 'a write tool on offer: the long budget from the first round');
  assert.equal(ran, 0, 'a cut call never runs (no empty-argument run)');
  assert.match(r.toolLog[0].detail || '', /CUT OFF: 9137 characters/);
  ok('a cut tool call: retried once with the long budget, then reported as cut (with the size) — never run with empty arguments');

  // A model with no long budget listed (the chess report: cut at ~1 024 tokens): 4× once.
  const b2 = [];
  let n2 = 0;
  const p2 = { generate: async ({ maxTokens, tools }) => {
    n2 += 1; b2.push(maxTokens);
    if (n2 === 1) {
      const spec = (tools || []).find(t => t.name === 'write_file');
      assert.match(spec.description, /One call carries at most ~2150 characters here/, 'the write tool says how much one call may carry');
      return { text: '', stopReason: 'length', toolCalls: [{ id: 'w1', name: 'write_file', args: { __cut: true, __chars: 3000 } }], usage: {} };
    }
    return { text: 'done', toolCalls: [], usage: {} };
  } };
  const WF = { name: 'write_file', description: 'Write a file.', parameters: { type: 'object', properties: {} }, run: async () => 'Wrote' };
  await runAgent({ provider: p2, messages: [{ role: 'user', content: 'write it' }], tools: [WF], maxTokens: 1024 });
  assert.deepEqual(b2.slice(0, 2), [1024, 4096], 'no long budget: the retry gets 4×');
  ok('write tools: the long budget from the start, the per-call size in their description; a model with no long budget gets 4× after a cut');
}

// ── Building keeps going: more steps while it still writes and checks ──────
{
  let n = 0;
  const provider = { generate: async ({ tools }) => {
    n += 1;
    if (n <= 5 && tools?.length) return { text: '', toolCalls: [{ id: `w${n}`, name: 'write_file', args: { path: `f${n}.js`, content: 'x' } }], usage: {} };
    return { text: 'finished', toolCalls: [], usage: {} };
  } };
  const WF = { name: 'write_file', description: 'Write a file.', parameters: { type: 'object', properties: {} }, run: async () => 'Wrote' };
  const r = await runAgent({ provider, messages: [{ role: 'user', content: 'build it' }], tools: [WF], maxTokens: 1024, maxSteps: 2, autoContinue: 2 });
  assert.equal(r.text, 'finished');
  assert.equal(r.toolLog.filter(x => x.name === 'write_file').length, 5, 'it kept writing past its first block of steps');
  assert(!r.ranOutOfSteps);
  ok('building: the turn gets more steps while it is still writing — no "say continue"');
}

// ── Task models from names (image generation, speech to text) ──────────────
{
  const { taskModel, isTaskOnlyModel, isImageModel, isTranscribeModel } = await import('../../src/services/llm/types.js');
  assert(isImageModel('gpt-image-2') && isImageModel('dall-e-3') && isImageModel('flux-schnell') && isImageModel('gemini-2.5-flash-image'));
  assert(!isImageModel('gpt-4.1') && !isImageModel('llama-3.2-11b-vision') && !isImageModel('text-embedding-3-small'));
  assert(isTranscribeModel('gpt-4o-transcribe') && isTranscribeModel('whisper-large-v3') && !isTranscribeModel('gpt-4o'));
  assert.equal(taskModel({ model: 'gpt-image-2' }, 'image'), 'gpt-image-2');
  assert.equal(taskModel({ model: 'gpt-4.1', imageModel: 'gpt-image-1' }, 'image'), 'gpt-image-1');
  assert.equal(taskModel({ model: 'gpt-4.1' }, 'image'), null);
  assert.equal(taskModel({ model: 'gpt-4o-transcribe' }, 'stt'), 'gpt-4o-transcribe');
  assert(isTaskOnlyModel('gpt-image-2') && !isTaskOnlyModel('gpt-4.1'));
  const { isModelConnection } = await import('../../src/services/llm/registry.js');
  assert(!isModelConnection({ kind: 'openai', model: 'gpt-image-2' }));
  assert(isModelConnection({ kind: 'openai', model: 'gpt-4.1' }));
  ok('a provider added with just gpt-image-2 / gpt-4o-transcribe serves Image generation / Speech to text, not chat');
}

console.log('\nALL ROUTING TESTS PASSED');
