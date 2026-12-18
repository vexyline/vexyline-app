/**
 * Round 41: @handles and the @ list (S6), a project's files with its server
 * entry (S2), the server's AI as the app's own data (P1), server assistants'
 * profiles and contacts (E1/E2), live permissions (P6), every reducer exported
 * (the "What gets translated" crash, L5), the invisible time (R1).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();   // the bundle runs from tests/node/.out — the project is where the tests start
const { tagOf, assistantHandle, dedupeMentions } = await import('../../src/features/people/handles.js');
const { resolveMention } = await import('../../src/services/chat/mentions.js');
const { diffManifest, mimeOf, MAX_FILES } = await import('../../src/services/server/projectFiles.js');
const { asConnection, serverKind, fromConnection, slugOf } = await import('../../src/services/server/serverAi.js');
const { serverProfileOf } = await import('../../src/services/server/serverSync.js');
const { contactFromServerAssistant } = await import('../../src/features/servers/publicAssistants.js');
const { permGroups, LIVE_PERMS } = await import('../../src/constants/serverPermissions.js');
const { INVISIBLE } = await import('../../src/components/room/bubble/BubbleFoot.js');

{
  assert.equal(assistantHandle({ name: 'Part Part2' }), 'part-part2');
  assert.equal(assistantHandle({ name: 'X', handle: '@vexy' }), 'vexy');
  assert.equal(tagOf('  Vexy  Pro! '), 'vexy-pro');
  const vexy = { id: 'a1', name: 'Vexy' }; const pro = { id: 'a2', name: 'Vexy Pro' }; const pp = { id: 'a3', name: 'Part Part2' };
  assert.equal(resolveMention('@Vexy Pro hi', [vexy, pro]).assistant.id, 'a2');
  assert.equal(resolveMention('@vexy-pro hi', [vexy, pro]).assistant.id, 'a2');
  assert.equal(resolveMention('@part-part2: go', [pp]).text, 'go');
  assert.equal(resolveMention('@vexyish', [vexy]), null);
  const list = dedupeMentions([{ id: 'a1', handle: 'vexy' }, { id: 'sa:a1', handle: 'vexy' }, { id: 'p1', handle: 'mia' }, { id: 'p2', handle: 'MIA' }]);
  assert.deepEqual(list.map(x => x.id), ['a1', 'p1']);
  ok('assistants have one-word @handles; the longest name wins; the @ list has no doubles');
}

{
  const had = { 'index.html': 'h1', 'old.js': 'h2', 'same.css': 'h3' };
  const files = [{ path: 'index.html', hash: 'h1b' }, { path: 'same.css', hash: 'h3' }, { path: 'game/app.wasm', hash: 'h4' }];
  const d = diffManifest(had, files, (p) => (p === 'same.css' ? 'here' : 'missing'));
  assert.deepEqual(d.fetch.map(f => f.path).sort(), ['game/app.wasm', 'index.html']);
  assert.deepEqual(d.drop, ['old.js']);
  // A file that should be there but was deleted here comes back.
  assert.deepEqual(diffManifest({ 'a.js': 'x' }, [{ path: 'a.js', hash: 'x' }], () => 'missing').fetch.length, 1);
  assert.equal(mimeOf('game/app.wasm'), 'application/wasm');
  assert.ok(MAX_FILES * 200 < 256 * 1024, 'the manifest fits one frame');
  ok('a project travels with its entry: changed and missing files fetched, removed ones dropped');
}

{
  const c = asConnection({ id: 'g', name: 'Groq', kind: 'groq', models: ['llama'], secret: 'GROQ_KEY', extra: { contextWindow: 128000 } });
  assert.equal(c.baseUrl, 'https://api.groq.com/openai/v1');
  assert.equal(c.model, 'llama'); assert.equal(c.hasKey, true); assert.equal(c.capabilities.contextWindow, 128000);
  assert.equal(serverKind('openrouter'), 'custom'); assert.equal(serverKind('searxng'), 'searxng'); assert.equal(serverKind('gemini'), 'gemini');
  assert.equal(fromConnection({ kind: 'searxng', label: 'My search', baseUrl: 'https://s.example' }).kind, 'searxng');
  assert.deepEqual(fromConnection({ kind: 'openai', label: 'O', model: 'm', embedModel: 'e' }).extra, { embedModel: 'e' });
  assert.equal(slugOf('My Search!'), 'my-search');
  ok('a server provider is shown and edited as one of the app\'s connections');
}

{
  const p = serverProfileOf({ webSearch: true, documents: false }, { goals: ['A', 'B'], tracks: [{ label: 'Level' }], greeting: 'Hi' });
  assert.deepEqual(p, { goals: ['A', 'B'], tracks: ['Level'], greeting: 'Hi', caps: { web: true, documents: false }, kind: 'assistant', replyStyle: 'work' });   // round 43: its kind and reply style too
  const sv = { id: 's1', instanceId: 'h1', name: 'Club' };
  const k = contactFromServerAssistant(sv, { id: 'ada', name: 'Ada', color: '#123456', profile: { goals: ['Spanish'] } }, { now: new Date(0) });
  assert.equal(k.id, 'ada'); assert.equal(k.type, 'assistant');
  assert.deepEqual(k.serverRef, { serverId: 's1', instanceId: 'h1', id: 'ada', serverName: 'Club' });
  assert.deepEqual(k.goals, ['Spanish']);
  ok('a server assistant\'s profile, and keeping it as a contact (answered only in its server)');
}

{
  const groups = permGroups((k, d) => d);
  const shown = groups.flatMap(g => g.perms.map(([p]) => p));
  assert.ok(shown.every(p => LIVE_PERMS.has(p)));
  assert.ok(!shown.includes('CREATE_THREADS') && shown.includes('SPEAK') && shown.includes('MANAGE_ASSISTANTS'), 'calls are checked since round 46');
  assert.ok(permGroups((k, d) => d, { all: true }).flatMap(g => g.perms).length > shown.length);
  assert.ok(groups.some(g => g.id === 'voice') && groups.every(g => g.perms.length), 'calls have their group now; an empty group is not shown');
  ok('the roles editor shows only permissions something checks');
}

{
  // Every reducer of every slice is exported (setDefaultTranslationMode was not: the picker crashed).
  const dir = path.join(root, 'src/store/slices');
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    if (!s.includes('reducers:') || !s.includes('export const {')) continue;
    const red = s.slice(s.indexOf('reducers:'), s.indexOf('export const {'));
    const names = [...red.matchAll(/^ {4}(\w+)\s*\(state/gm)].map(m => m[1]);
    const exp = s.slice(s.indexOf('export const {')).split('}')[0];
    const missing = names.filter(n => !new RegExp(`\\b${n}\\b`).test(exp));
    assert.deepEqual(missing, [], `${f} does not export: ${missing.join(', ')}`);
  }
  assert.notEqual(INVISIBLE, 'transparent');
  assert.match(INVISIBLE, /^#[0-9a-f]{6}0[1-9a-f]$/i, 'a real colour with a tiny alpha (Fabric reads 0 as "unset")');
  ok('every reducer is exported; the time kept on the last line is invisible on Fabric');
}

console.log('round41 ok');
