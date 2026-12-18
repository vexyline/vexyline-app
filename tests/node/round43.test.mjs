/**
 * Round 43: host replies (steps in the app's words, styles, fallback tiers,
 * machines), one Jobs list, kinds, maturity, every routed job, colours of
 * people without a picture, "From this phone" hints, notification layers.
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { hostStepsOf } = await import('../../src/services/server/hostSteps.js');
const { fallbackSpecsOf, replyStyleOf, machineSpecOf } = await import('../../src/features/assistants/hostConfig.js');
const { asJobRow } = await import('../../src/features/jobs/hostJobs.js');
const { kindLabelOf } = await import('../../src/features/assistants/kinds.js');
const { allowed, levelLabel } = await import('../../src/features/servers/maturity.js');
const { ROUTE_ROLES } = await import('../../src/features/servers/roleRoutes.js');
const { serverOptions } = await import('../../src/features/routing/jobs.js');
const { colorOfId } = await import('../../src/utils/idColor.js');
const { bringHint } = await import('../../src/features/settings/bringHint.js');
const { pushLayer, popLayer, topLayer } = await import('../../src/ui/notifyStore.js');
const { lookOf } = await import('../../src/services/server/roomSync.js');

{
  const steps = hostStepsOf([
    { kind: 'note', text: 'On it.' },
    { kind: 'run', tool: 'machine_run', arg: 'zip -r out.zip Dataset', status: 'done' },
    { kind: 'search', tool: 'web_search', arg: 'zip flags', status: 'failed' },
    { kind: 'load', tool: 'machine_take', arg: 'out.zip', status: 'running' },
    { kind: 'tool', tool: 'mcp_docs__lookup', arg: 'q', status: 'done' },
  ]);
  assert.deepEqual(steps[0], { kind: 'note', label: 'On it.' }, 'its words between steps stay its words');
  assert.equal(steps[1].label, 'Running on your machine: zip -r out.zip Dataset', 'the phone\'s own words (round 51)');
  assert.equal(steps[2].status, 'failed');
  assert.equal(steps[3].status, 'running');
  assert.equal(steps[4].label, 'Used a tool: mcp_docs__lookup — q', 'an unknown tool is named as it is (round 122: in a translated line)');
  assert.equal(hostStepsOf(null), undefined);
  ok('a host reply\'s steps arrive in the app\'s own words, like a phone reply\'s');
}

{
  const conns = [{ id: 'g', kind: 'groq', label: 'Groq', hasKey: true }, { id: 'o', kind: 'openai', label: 'OpenAI', hasKey: true }, { id: 'r', kind: 'runner', label: 'Desk', baseUrl: 'http://10.0.0.5:8765', hasKey: true }];
  const a = { models: [{ connectionId: 'o', model: 'gpt-4.1' }, { connectionId: 'local', model: 'x' }, { connectionId: 'g', model: 'llama' }], hostMachine: 'r' };
  const f = fallbackSpecsOf(a, conns);
  assert.equal(f.length, 1, 'an on-device tier is left out: a host cannot run it');
  assert.equal(f[0].model, 'llama');
  assert.equal(replyStyleOf({ blueprint: { kind: 'companion' } }), 'person');
  assert.equal(replyStyleOf({ blueprint: { kind: 'tutor' } }), 'work');
  assert.equal(replyStyleOf({ replyStyle: 'work', blueprint: { kind: 'companion' } }), 'work', 'its own choice wins');
  // Round 57: a machine only with Commands switched on.
  assert.equal(machineSpecOf(a, conns), null, 'commands off: no machine');
  const m = machineSpecOf({ ...a, commands: true }, conns);
  assert.equal(m.baseUrl, 'http://10.0.0.5:8765'); assert.equal(m.keyName, 'DESK_TOKEN');
  assert.equal(machineSpecOf({ hostMachine: 'o', commands: true }, conns), null, 'only a machine is a machine');
  ok('the host gets its fallback tiers, its reply style and its machine');
}

{
  const row = asJobRow({ id: 'j1', instanceId: 'h1', kind: 'reply', status: 'failed', error: 'down', title: 'Ada in Mine', createdAt: '2026-10-27' }, null, 'Home');
  assert.equal(row.id, 'host:h1:j1'); assert.equal(row.kind, 'chat'); assert.equal(row.status, 'error'); assert.equal(row.host, true); assert.equal(row.hostName, 'Home');
  const blocked = asJobRow({ id: 'j2', instanceId: 'h1', kind: 'task', status: 'done', result: { status: 'blocked' } });
  assert.equal(blocked.blocked, true); assert.equal(blocked.status, 'paused');
  assert.equal(asJobRow({ id: 'j3', instanceId: 'h', kind: 'reply', status: 'running' }, 'Searching').stepLabel, 'Searching');
  ok('host jobs are rows of the one Jobs list (with a host mark)');
}

{
  assert.equal(kindLabelOf({ blueprint: { kind: 'companion' } }), 'Companion');
  assert.equal(kindLabelOf({ profile: { kind: 'tutor' } }), 'Tutor', 'someone else\'s, from its server profile');
  assert.equal(kindLabelOf({ blueprint: { kind: 'nope' } }), 'Assistant');
  ok('an assistant shows its kind, not just "Assistant"');
}

{
  assert.equal(allowed(0, 0), true); assert.equal(allowed(2, 1), false); assert.equal(allowed(2, 3), true);
  assert.equal(levelLabel(2), '16+'); assert.equal(levelLabel(0), 'Everyone');
  ok('mature content: shown only up to the level you allow');
}

{
  const providers = [{ id: 'm', name: 'Main', kind: 'openai', models: ['gpt', 'gpt-mini'] }, { id: 's', name: 'Web', kind: 'searxng', search: true }, { id: 'r', name: 'Box', kind: 'runner', baseUrl: 'http://x' }];
  // Round 133: only the jobs the host does (its translation, speech, embeddings and intent were never used
  // by it); no machine — machines are per assistant (round 45). Choices: models of AI providers.
  assert.deepEqual(ROUTE_ROLES, ['vision', 'image']);
  assert.deepEqual(serverOptions('vision', providers).map(o => o.meta), ['gpt', 'gpt-mini'], 'models of AI providers');
  assert.deepEqual(serverOptions('search', providers).map(o => o.label), ['Web'], 'web engines for web search');
  ok('a server routes the jobs its host does, each from its providers');
}

{
  assert.equal(colorOfId('acc_1'), colorOfId('acc_1'), 'the same person, the same colour everywhere');
  assert.match(colorOfId('acc_2'), /^#[0-9a-f]{6}$/i);
  ok('people without a picture get their own colour');
}

{
  assert.equal(bringHint({ kind: 'openai', label: 'Work', model: 'gpt-4.1', baseUrl: 'https://api.openai.com/v1' }, 'OpenAI'), 'gpt-4.1 · OpenAI');
  assert.equal(bringHint({ kind: 'runner', label: 'Desk', baseUrl: 'http://10.0.0.5:8765' }), '10.0.0.5:8765');
  assert.equal(bringHint({ kind: 'searxng', label: 'Search', baseUrl: 'https://s.example.org' }, 'SearXNG'), 'SearXNG · s.example.org');
  ok('"From this phone" says the model, the service or the address');
}

{
  assert.equal(topLayer(), 0);
  const a = pushLayer(); const b = pushLayer();
  assert.equal(topLayer(), b, 'pills go to the top window (a sheet over a sheet)');
  popLayer(b); assert.equal(topLayer(), a); popLayer(a); assert.equal(topLayer(), 0);
  ok('notification pills show above sheets and the picture viewer');
}

{
  assert.deepEqual(lookOf({ icon: 'music', color: '#ff8800' }), { avatarIcon: 'music', avatarColor: '#ff8800' });
  assert.deepEqual(lookOf({}), { avatarIcon: null, avatarColor: null });
  ok('a server room\'s own icon and colour come with it');
}
