/**
 * The context framework (v2): Claudish, the L2 fact store's merge and
 * lifecycle, tool gaps, the artifact tools (catalogue, read, diff edit), and
 * research that survives a failed turn. Plus markdown tables.
 */
import assert from 'node:assert/strict';
import { serializeFact, parseFact, parseClaudish, serializeClaudish } from '../../src/services/context/claudish.js';
import { mergeFact, readFacts, sweepFacts, cachedToolResult, cacheToolResult } from '../../src/db/facts.js';
import { capabilitiesSnapshot, toolGaps } from '../../src/services/context/capabilities.js';
import { configureRegistry } from '../../src/services/llm/registry.js';
import { configureAppState } from '../../src/services/appState.js';
import artifactsInjector from '../../src/services/context/injectors/artifacts.js';
import factsInjector from '../../src/services/context/injectors/facts.js';
import { runAgent } from '../../src/services/context/agent.js';
import { parseMd } from '../../src/utils/markdown/md.js';
import { buildSystem } from '../../src/services/context/injectors/index.js';
import { instructionBudget, worthLookingUp } from '../../src/services/context/contextManager.js';
import { selectGroups } from '../../src/services/context/intent.js';
import { resolveArtifactActions } from '../../src/features/notebook/artifactActions.js';
import { buildProvider } from '../../src/services/llm/registry.js';
import { ENGINES } from '../../src/services/search/engines.js';
import { buildContextCard, CARD_CHARS } from '../../src/services/context/contextCard.js';
import { importArtifactFacts } from '../../src/services/context/factImport.js';
import { canAccess, withAccessFor } from '../../src/features/notebook/access.js';

const ok = (m) => console.log('  ✓', m);

// ── Claudish ────────────────────────────────────────────────────────────────
{
  const line = 'habits.smoking.frequency=never|conf:1.0|ts:2026-09-23|src:asst3|scope:global|dur:durable';
  const f = parseFact(line);
  assert.equal(f.key, 'habits.smoking.frequency');
  assert.equal(f.value, 'never');
  assert.equal(f.confidence, 1);
  assert.equal(f.source.instance_id, 'asst3');
  assert.equal(f.scope, 'global');
  assert.equal(f.durability, 'durable');
  assert.match(serializeFact(f), /^habits\.smoking\.frequency=never\|conf:1/);

  assert.equal(parseFact('calendar.year_count=13|unit:baktun|type:enum|conf:0.9|tags:mayan').value, 13);
  assert.deepEqual(parseFact('langs.spoken=en,es,pl|conf:0.9').value, ['en', 'es', 'pl']);
  assert.equal(parseFact('flags.verified=true|conf:1.0').value, true);
  assert.deepEqual(parseFact('profile.meta={"a":1}|conf:0.7').value, { a: 1 });
  assert.equal(parseFact('mood.current=curious|conf:0.4|dur:transient|exp:1').expires_after, 1);
  ok('Claudish: types inferred (enum, number, array, bool, JSON), attributes parsed, round-trips');

  for (const bad of ['no equals here', '9bad key=x', 'a.b=c|nope:1', 'a.b=c|conf:9']) {
    const r = parseFact(bad);
    assert(r.parse_error, bad);
    assert.equal(r.prose, bad, 'invalid Claudish falls back to prose');
  }
  const { facts, errors } = parseClaudish('# comment\n\nhabits.x=1|conf:0.9\nbroken line\n');
  assert.equal(facts.length, 1); assert.equal(errors.length, 1);
  assert.match(serializeClaudish(facts), /^habits\.x=1\|conf:0\.9\|type:number\|/);
  // A round trip keeps types: "en,es,pl" must come back as a list, not a string.
  assert.deepEqual(parseFact(serializeFact(parseFact('langs.spoken=en,es,pl|conf:0.9'))).value, ['en', 'es', 'pl']);
  ok('invalid Claudish → prose + parse_error; blocks skip comments and keep going');
}

// ── L2 merge and lifecycle ──────────────────────────────────────────────────
{
  const base = { key: 'habits.smoking.frequency', scope: 'global', userId: 'u1' };
  let r = await mergeFact({ ...base, value: 'sometimes', confidence: 0.4, source: { instance_id: 'a1' } });
  assert.equal(r.action, 'inserted'); assert.equal(r.fact.state, 'draft');

  r = await mergeFact({ ...base, value: 'sometimes', confidence: 0.4, source: { instance_id: 'a2' } });
  assert.equal(r.action, 'confirmed'); assert.equal(r.fact.confirmations, 2);

  r = await mergeFact({ ...base, value: 'never', confidence: 1.0, source: { instance_id: 'a2' } });
  assert.equal(r.action, 'updated'); assert.equal(r.fact.state, 'confirmed'); assert.equal(r.fact.value, 'never');

  r = await mergeFact({ ...base, value: 'daily', confidence: 0.6 });
  assert.equal(r.action, 'ignored', 'lower confidence never overwrites');

  r = await mergeFact({ ...base, value: 'daily', confidence: 1.0 });
  assert.equal(r.action, 'disputed'); assert.equal(r.fact.value, 'daily');
  ok('merge: draft → confirmed by repetition, higher confidence wins, lower ignored, equal-but-different → disputed');

  // Another assistant's global fact is readable by this one; scoped ones are not.
  await mergeFact({ key: 'project.stack', value: 'react-native', confidence: 0.9, scope: 'global', source: { instance_id: 'asstA' } });
  await mergeFact({ key: 'private.note', value: 'x', confidence: 0.9, scope: 'assistant', assistantId: 'asstA' });
  const forB = await readFacts({ assistantId: 'asstB', userId: 'u1' });
  assert(forB.some(f => f.key === 'project.stack'), 'global facts are shared between assistants');
  assert(!forB.some(f => f.key === 'private.note'), "another assistant's own facts are not");
  ok('scope: global facts shared across assistants, assistant-scoped ones private');

  await mergeFact({ key: 'mood.now', value: 'tired', confidence: 0.9, scope: 'global', expires_after: 1, timestamp: new Date(Date.now() - 3 * 86400000).toISOString() });
  const swept = await sweepFacts();
  assert(swept.stale >= 1);
  const after = await readFacts({ assistantId: 'asstB' });
  assert(!after.some(f => f.key === 'mood.now'), 'stale facts are not read');
  ok('lifecycle: a fact past expires_after with no new confirmation goes stale and drops out of context');

  // What the prompt gets: Claudish, not prose.
  const sys = factsInjector.system({ assistant: { id: 'asstB' }, facts: after.slice(0, 3) });
  assert.match(sys, /Known facts most relevant here \(Claudish/);
  assert.match(sys, /project\.stack=react-native\|conf/);
  ok('facts reach the prompt as a compact Claudish block');
}

// ── Tool gaps ───────────────────────────────────────────────────────────────
{
  configureRegistry({ getState: () => ({ connections: { connections: [{ id: 'c', kind: 'groq', label: 'Groq', model: 'llama-3.3-70b-versatile', hasKey: true }], roles: {} } }), dispatch: () => {} });
  const snap = capabilitiesSnapshot({ models: [{ connectionId: 'c' }] });
  const gaps = toolGaps(snap);
  assert.equal(snap.wikipedia, true);
  assert.equal(snap.web_search, null);
  assert.equal(snap.vision, false);
  for (const g of ['web search (only Wikipedia)', 'seeing images', 'OCR (scanned pages and photos of text)']) assert(gaps.includes(g), g);
  assert.match(factsInjector.system({ assistant: {}, facts: [] }) || '', /Not available in this app right now/);
  ok(`capabilities snapshot + tool gaps: ${gaps.length} gaps named for the assistant (no promises it can't keep)`);
}

// ── Artifact catalogue and diff editing ─────────────────────────────────────
{
  const artifacts = [
    { id: 'a1', type: 'report', title: 'Tides of Valparaíso — script', createdAt: '2026-09-20T10:00:00Z', assistantId: 'asstA', content: 'Host: Welcome.\n\nGuest: The Humboldt current is cold.\n\nHost: Thanks.', revisions: [] },
    { id: 'a2', type: 'summary', title: 'Old notes', createdAt: '2026-09-01T10:00:00Z', content: 'Nothing much.' },
  ];
  const dispatched = [];
  configureAppState({
    getState: () => ({ notebook: { artifacts } }),
    dispatch: (a) => { dispatched.push(a); if (a.type === 'notebook/patchArtifact') Object.assign(artifacts[0], a.payload); },
  });
  // By name, not position: new tools don't shift these.
  const byName = Object.fromEntries(artifactsInjector.tools({ assistant: { id: 'asstA', name: 'A' } }).map(x => [x.name, x]));
  const { list_artifacts: list, read_artifact: read, edit_document: edit, undo_edit: undo } = byName;

  assert.match(await list.run({ query: 'tides' }), /a1 · report · 2026-09-20 · Tides of Valparaíso/);
  assert.match(await list.run({ mine: true }), /a1/);
  // Numbered lines: an edit can name them instead of quoting the text back.
  const page = await read.run({ id: 'a1' });
  assert.match(page, /^Tides of Valparaíso — script \(5 lines/m);
  assert.match(page, /^1\| Host: Welcome\./m);
  assert.match(page, /^3\| Guest: The Humboldt current is cold\./m);
  assert.match(await read.run({ id: 'nope' }), /No entry with that id/);

  // Two edits in one call: a line range and an exact find.
  const before = artifacts[0].content;
  const out = await edit.run({ id: 'a1', edits: [
    { from_line: 3, replace: 'Guest: The Humboldt current is cold and full of fish.' },
    { find: 'Host: Thanks.', replace: 'Host: Thank you.' },
  ] });
  assert.match(out, /^2 change\(s\)\. Now:/);
  assert.match(artifacts[0].content, /cold and full of fish/);
  assert.match(artifacts[0].content, /Host: Thank you\./);
  assert.equal(artifacts[0].revisions.length, 1);
  assert.equal(artifacts[0].revisions[0].applied.length, 2);

  // Undo puts it back exactly.
  assert.match(await undo.run({ id: 'a1' }), /Undone/);
  assert.equal(artifacts[0].content, before);
  assert.equal(artifacts[0].revisions.length, 0);

  // Guards: a passage that isn't there, or isn't unique, changes nothing.
  assert.match(await edit.run({ id: 'a1', edits: [{ find: 'nope', replace: 'x' }] }), /Nothing changed:\n- not found/);
  assert.match(await edit.run({ id: 'a1', edits: [{ find: 'Host:', replace: 'x' }] }), /appears more than once/);
  assert.equal(artifacts[0].content, before);
  ok('artifact tools: numbered read, several edits per call (line range + find), revision recorded, undo restores exactly, guards change nothing');
}

// ── Artifact actions carry their context; search engines are really tested ─
{
  let copied = null;
  const actions = resolveArtifactActions({
    artifact: { id: 'a1', roomId: 'R' }, plainText: 'THE TEXT', t: (k, f) => f,
    ui: { copy: (txt) => { copied = txt; }, close: () => {}, openInfo: () => {}, confirm: () => {}, share: () => {} },
  });
  const copy = actions.find(a => a.id === 'copy');
  copy.run();   // ActionSheet calls run() with NO arguments
  assert.equal(copied, 'THE TEXT');
  ok('artifact actions work when the sheet calls run() with no context (was: "cannot read property ui of undefined")');

  // A search connection's test runs a real search and reports what came back.
  globalThis.fetch = async (url) => ({
    ok: true, status: 200, headers: { get: () => null },
    text: async () => (url.includes('brave')
      ? JSON.stringify({ web: { results: [{ title: 'Tide tables — Valparaíso', url: 'https://x.test', description: 'd' }] } })
      : '<html>not json</html>'),
  });
  const brave = buildProvider({ id: 'b', kind: 'brave', label: 'Brave' }, 'key');
  const r = await brave.test();
  assert.equal(r.ok, true); assert.equal(r.model, '1 result'); assert.match(r.sample, /Tide tables/);
  const searx = buildProvider({ id: 's', kind: 'searxng', label: 'SearXNG', baseUrl: 'https://searx.test' }, null);
  const err = await searx.test().catch(e => e);
  assert.match(err.detail, /no results could be read/);
  ok('search test: Brave reports the first result; an unreadable SearXNG instance says what to do');

  // Most public SearXNG instances ship with JSON off: their results page is
  // read instead, so the instance still works.
  globalThis.fetch = async (url) => (url.includes('format=json')
    ? { ok: true, status: 200, headers: { get: () => null }, text: async () => '<html>json disabled</html>' }
    : {
      ok: true, status: 200, headers: { get: () => null },
      text: async () => `
        <article class="result"><h3><a href="https://tides.example/valpo">Tide tables — Valparaíso</a></h3>
        <p class="content">Daily tide times for the port.</p></article>
        <article class="result"><h3><a href="https://noaa.example/x">Pacific tides</a></h3>
        <p class="content">Charts and data.</p></article>`,
    });
  const html = await searx.test();
  assert.equal(html.model, '2 results');
  assert.match(html.sample, /Tide tables/);
  const engineResults = await ENGINES.searxng.search({ query: 'tides', baseUrl: 'https://searx.test' });
  assert.equal(engineResults[0].url, 'https://tides.example/valpo');
  assert.match(engineResults[0].snippet, /Daily tide times/);
  ok('SearXNG with JSON disabled: the results page is parsed, so the instance works anyway');

  globalThis.fetch = async () => ({ ok: false, status: 403, headers: { get: () => null }, text: async () => 'no' });
  const blocked = await searx.test().catch(e => e);
  assert.match(blocked.detail, /refused the app \(HTTP 403\)/);
  ok('an instance that blocks apps (403) says so, instead of a parse error');
}

// ── Research survives a failed turn ─────────────────────────────────────────
{
  await cacheToolResult('R1', 'web_search', { query: 'tides' }, 'CACHED RESULTS');
  assert.equal(await cachedToolResult('R1', 'web_search', { query: 'tides' }), 'CACHED RESULTS');
  assert.equal(await cachedToolResult('R2', 'web_search', { query: 'tides' }), null, 'cache is per room');

  let ran = 0;
  const tool = {
    name: 'web_search', description: 'd', parameters: { type: 'object' },
    activity: () => 'Searching', run: async () => { ran += 1; return 'FRESH'; },
  };
  let calls = 0;
  const provider = {
    async generate() {
      calls += 1;
      if (calls === 1) return { toolCalls: [{ id: 't1', name: 'web_search', args: { query: 'tides' } }], text: '', usage: {} };
      return { text: 'answer', toolCalls: [], usage: {} };
    },
  };
  const cache = {
    get: (name, args) => cachedToolResult('R1', name, args),
    set: (name, args, content) => cacheToolResult('R1', name, args, content),
  };
  const out = await runAgent({ provider, messages: [{ role: 'user', content: 'q' }], tools: [tool], maxTokens: 100, toolCache: cache });
  assert.equal(out.text, 'answer');
  assert.equal(ran, 0, 'the cached result was used instead of searching again');
  assert.equal(out.toolLog[0].cached, true);
  ok('a retry after a dropped connection reuses research already paid for (cached per room, marked in the trace)');
}

// ── Instructions stay small; prep steps are visible ────────────────────────
{
  const vexy = {
    id: 'assistant_brand', name: 'Vexy', contextStrategy: 'persistent',
    knowledge: { corpora: ['app_docs'], useOwnArtifacts: true, appHelp: true },
    persona: 'You are Vexy, the assistant built into Vexyline. You are warm and brief.',
    goals: ['using the app', 'languages'], tracks: [{ key: 'languages', label: 'Languages' }],
  };
  const caps = { contextWindow: 200000, supportsTools: true };
  const budget = instructionBudget(caps);
  const ctx = { assistant: vexy, roomId: 'R', toolsOffered: true, facts: [], knowledge: [] };
  const { system, dropped } = buildSystem('You are Vexy, the assistant built into Vexyline.', ctx, { maxChars: budget });
  assert(system.length <= budget, `instructions ${system.length} chars > budget ${budget}`);
  assert(budget <= 6000);
  // A 4k-window model still gets its persona, and the rest is dropped.
  const small = instructionBudget({ contextWindow: 4096 });
  const tiny = buildSystem('You are Vexy.', ctx, { maxChars: small });
  assert.match(tiny.system, /^You are Vexy\./);
  assert(tiny.system.length <= Math.max(small, 1300), tiny.system.length);
  ok(`instructions are budgeted: ${system.length} chars of ${budget} for a 200k model; a 4k model keeps the persona (dropped: ${[...dropped, ...tiny.dropped].join(',') || 'none'})`);
}

// ── Context card, functional artefacts, short tool specs ──────────────────
{
  const artifacts = [
    // In this conversation (R), so this assistant may see them (access rule).
    { id: 'c1', type: 'report', title: 'Merged Context-Management Framework', createdAt: '2026-09-22T10:00:00Z', preview: 'context framework claudish facts schema', roomId: 'R' },
    { id: 'c2', type: 'document', title: 'Castaneda Practice — User Context', createdAt: '2026-09-20T10:00:00Z', preview: 'practice notes', roomId: 'R' },
    { id: 'c3', type: 'summary', title: 'Unrelated shopping list', createdAt: '2026-09-01T10:00:00Z', preview: 'milk bread', roomId: 'R' },
    // Another assistant's private work elsewhere: must NOT appear.
    { id: 'c4', type: 'report', title: 'Secret context plan', createdAt: '2026-09-23T10:00:00Z', preview: 'context framework claudish', assistantId: 'other', roomId: 'R9' },
  ];
  configureAppState({ getState: () => ({ notebook: { artifacts } }), dispatch: () => {} });
  await mergeFact({ key: 'languages.spoken', value: ['en', 'ru', 'zh'], confidence: 1, scope: 'global', userId: 'u9' });
  await mergeFact({ key: 'working.on', value: 'context framework v2', confidence: 0.9, scope: 'global', userId: 'u9' });
  await mergeFact({ key: 'identity.politics', value: 'unclear', confidence: 0.3, scope: 'global', userId: 'u9' });

  const card = await buildContextCard({ assistant: { id: 'asstC' }, roomId: 'R', userId: 'u9', topic: 'the context framework and claudish facts' });
  assert.match(card.markdown, /\*\*Context card/);
  assert.match(card.markdown, /languages\.spoken=en,ru,zh\|conf:1/);
  assert.match(card.markdown, /Merged Context-Management Framework/);
  assert.match(card.markdown, /Unsure: identity\.politics \(0\.3/);
  assert(!/shopping list/.test(card.markdown), 'unrelated entries are left out when the topic matches others');
  assert(!/Secret context plan/.test(card.markdown), "another assistant's entry from another conversation is not shown");
  assert(card.markdown.length <= CARD_CHARS, `card ${card.markdown.length} chars > cap`);
  assert.equal(card.previews.length <= 3, true);
  assert(card.previews.every(p => p.preview.length <= 800));
  ok(`context card: facts (Claudish) + relevant Notebook entries + what's unsure, ${card.markdown.length} chars (cap ${CARD_CHARS})`);

  // Functional artefact → facts; prose is left alone.
  const schemaDoc = { id: 's1', type: 'document', kind: 'schema', title: 'Context schema' };
  const body = [
    'habits.smoking.frequency=never|conf:1.0|src:asst3',
    'calendar.year_count=13|unit:baktun|conf:0.9|tags:mayan',
    'mood.guess=tired|conf:0.2',        // below the bar without confirmation
    'not a claudish line at all',
  ].join('\n');
  const r = await importArtifactFacts(schemaDoc, body, { assistantId: 'asstC', userId: 'u9' });
  assert.equal(r.merged, 2);
  assert.equal(r.skipped, 1);
  assert.equal(r.errors.length, 1);
  const saved = await readFacts({ assistantId: 'asstC', userId: 'u9', limit: 50 });
  assert(saved.some(f => f.key === 'habits.smoking.frequency'));
  assert(!saved.some(f => f.key === 'mood.guess'));
  const prose = await importArtifactFacts({ id: 'p1', type: 'report', title: 'A script' }, 'Host: Welcome to the show.');
  assert.equal(prose.notFunctional, true);
  ok('functional artefacts split into facts (low confidence skipped, bad lines reported); prose is not touched');
}

// ── Notebook access: who may see what ──────────────────────────────────────
{
  const own = { id: 'x1', assistantId: 'A', roomId: 'R1' };
  const elsewhere = { id: 'x2', assistantId: 'B', roomId: 'R2' };
  const shared = { id: 'x3', assistantId: 'B', roomId: 'R2', access: { mode: 'only', assistants: ['A'] } };
  const everyone = { id: 'x4', assistantId: 'B', roomId: 'R2', access: { mode: 'all' } };
  const secret = { id: 'x5', assistantId: 'B', roomId: 'R1', access: { mode: 'private' } };
  const here = { id: 'x6', roomId: 'R1' };
  const a = { assistantId: 'A', roomId: 'R1' };
  assert.equal(canAccess(own, a), true, 'its own');
  assert.equal(canAccess(elsewhere, a), false, "another assistant's, elsewhere");
  assert.equal(canAccess(shared, a), true, 'shared with it');
  assert.equal(canAccess(everyone, a), true, 'open to all');
  assert.equal(canAccess(secret, a), false, 'private to its maker, even in this conversation');
  assert.equal(canAccess(here, a), true, 'from this conversation');
  assert.equal(canAccess(elsewhere, {}), true, 'you see everything');
  assert.deepEqual(withAccessFor(elsewhere, 'A'), { mode: 'default', assistants: ['A'] });
  assert.deepEqual(withAccessFor(secret, 'A'), { mode: 'only', assistants: ['A'] });

  // Enforced in the tools: another assistant's entry is invisible and unreadable.
  configureAppState({ getState: () => ({ notebook: { artifacts: [
    { ...own, type: 'report', title: 'Mine', content: 'mine' },
    { ...elsewhere, type: 'report', title: 'Theirs', content: 'theirs' },
  ] } }), dispatch: () => {} });
  const tA = Object.fromEntries(artifactsInjector.tools({ assistant: { id: 'A' }, roomId: 'R1' }).map(x => [x.name, x]));
  const list = tA.list_artifacts; const read = tA.read_artifact;
  const listed = await list.run({});
  assert.match(listed, /Mine/); assert(!/Theirs/.test(listed));
  assert.match(await read.run({ id: 'x2' }), /No entry with that id/);
  ok("Notebook access: own, this conversation, shared or open — never another assistant's private work; enforced in the tools");
}

// ── Intent: only the groups a message needs; the rest loadable ─────────────
{
  const g = (t, o) => [...selectGroups(t, o)].sort();
  assert.deepEqual(g('hi'), []);
  assert.deepEqual(g('Why is the sea cold in Valparaíso?'), ['research']);
  assert.deepEqual(g('who calls makeStore in the project?'), ['maps']);
  assert.deepEqual(g('write a detailed report on the tides'), ['documents']);
  assert.deepEqual(g('update the script we wrote yesterday'), ['notebook']);
  assert.deepEqual(g('run the tests'), [], 'commands only with the capability');
  assert.deepEqual(g('run the tests', { assistant: { commands: true } }), ['commands']);
  assert.deepEqual(g('what is this?', { images: [{}] }).includes('vision'), true);

  // need_tools: a group not chosen is loaded mid-turn — tools and rules.
  let calls = 0;
  const seen = [];
  const provider = {
    async generate({ tools }) {
      calls += 1;
      seen.push(tools.map(t => t.name));
      if (calls === 1) return { text: '', toolCalls: [{ id: 'n1', name: 'need_tools', args: { groups: ['maps'] } }], usage: {} };
      return { text: 'ok', toolCalls: [], usage: {} };
    },
  };
  const loaded = [];
  const out = await runAgent({
    provider, messages: [{ role: 'user', content: 'q' }], maxTokens: 100,
    tools: [{ name: 'app_help', description: 'd', parameters: { type: 'object' }, run: async () => '' }],
    moreGroups: [{ name: 'maps', line: 'maps' }, { name: 'research', line: 'look things up' }],
    loadGroups: (names) => { loaded.push(...names); return { tools: [{ name: 'map_find', description: 'find', parameters: { type: 'object' }, run: async () => '' }], rules: 'Navigate maps first.' }; },
  });
  assert.equal(out.text, 'ok');
  assert.deepEqual(loaded, ['maps']);
  assert(!seen[0].includes('map_find') && seen[0].includes('need_tools'));
  assert(seen[1].includes('map_find'), 'the loaded group is offered from the next round');
  assert.match(out.toolLog[0].detail || '', /Loaded maps: map_find/);
  ok('intent: "hi" loads nothing extra; questions, projects, documents, notes, commands pick their groups; need_tools loads the rest mid-turn');
}

// ── Facts: tiers keep the prompt small; recall_facts has the rest ─────────
{
  const { tierFacts } = await import('../../src/services/context/injectors/facts.js');
  const factsInj = (await import('../../src/services/context/injectors/facts.js')).default;
  const many = Array.from({ length: 40 }, (_, i) => ({ key: `misc.item${i}`, value: `thing ${i}`, attrs: { conf: 0.6 } }));
  many.push({ key: 'user.city', value: 'Valparaíso', attrs: { conf: 0.9 } });
  many.push({ key: 'user.languages', value: ['english', 'russian', 'chinese'], attrs: { conf: 1 } });
  const t1 = tierFacts(many, 'what is the weather in my city Valparaíso?');
  assert.equal(t1.full[0].key, 'user.city', 'the fact the message is about comes first');
  assert.equal(t1.full.length, 3);
  assert.equal(t1.keys.length, 12);
  assert.equal(t1.hidden, 27);
  const sys = factsInj.system({ assistant: { id: 'a' }, facts: many, turnText: 'my city' });
  assert(sys.length < 1200, `the facts block stays small with 42 facts (${sys.length} chars)`);
  assert.match(sys, /Also known \(values via recall_facts\):/);
  assert.match(sys, /27 more facts stored/);
  const [recall] = factsInj.tools({ facts: many });
  assert.match(await recall.run({ query: 'languages' }), /user\.languages=english,russian,chinese/);
  ok(`facts: 42 stored → 3 in full, 12 as keys, 27 counted (${sys.length} chars); recall_facts returns any in full`);
}

// ── Skills: suggested at creation, only for the assistants that have them ─
{
  const { suggestSkills } = await import('../../src/services/skills/index.js');
  const { normalizeBlueprint } = await import('../../src/features/assistants/blueprint.js');
  const pron = (await import('../../src/services/context/injectors/pronunciation.js')).default;
  const rem = (await import('../../src/services/context/injectors/reminders.js')).default;
  const { SAY } = await import('../../src/components/room/bubble/SayWord.js');
  const { speechText } = await import('../../src/services/language/speechText.js');
  assert.deepEqual(suggestSkills({ persona: 'A patient Spanish tutor', goals: ['vocabulary'] }), ['pronunciation']);
  assert.deepEqual(suggestSkills({ persona: 'Helps me keep a workout routine', goals: ['remind me'] }), ['reminders']);
  assert.deepEqual(suggestSkills({ persona: 'A general assistant' }), []);
  assert.deepEqual(normalizeBlueprint({ name: 'Profe', persona: 'Spanish teacher for beginners' }).skills, ['pronunciation'], 'a NEW blueprint gets the skills that fit');
  assert.deepEqual(normalizeBlueprint({ name: 'Profe', persona: 'Spanish teacher', skills: [] }).skills, [], 'a choice (even none) is kept');
  assert.equal(pron.applies({ assistant: { id: 'x' } }), false, 'not in everyone\'s prompt');
  assert.equal(pron.applies({ assistant: { id: 'x', skills: ['pronunciation'] } }), true);
  assert.equal(rem.applies({ assistant: { skills: ['pronunciation'] } }), false);
  const m = [...'Say {{gracias|/ˈɡɾa.θjas/|es}} twice'.matchAll(SAY)][0];
  assert.deepEqual([m[1], m[2], m[3]], ['gracias', '/ˈɡɾa.θjas/', 'es']);
  assert.equal(speechText('Say {{gracias|/ˈɡɾa.θjas/|es}} twice'), 'Say gracias twice.', 'a line ends with a pause');
  ok('skills: suggested for a new assistant from its persona, only in the prompts of assistants that have them; {{word|/IPA/|lang}} parsed and spoken as the word');
}

// ── A long trace, THEN a document: the document is still written ─────────
// The fake model behaves like a real one: with no tools offered, a model that
// meant to call create_document returns NOTHING. That was the reply that
// "just stopped" after tracing a map.
{
  const docInj = (await import('../../src/services/context/injectors/document.js')).default;
  const [createDoc] = docInj.tools({});
  const mapTool = { name: 'map_related', description: 'd', parameters: { type: 'object' }, run: async () => 'node A →calls node B' };
  let n = 0;
  const provider = {
    async generate({ tools }) {
      n += 1;
      if (n <= 8) return { text: '', toolCalls: [{ id: `t${n}`, name: 'map_related', args: { node: 'x' } }], usage: {} };
      const canCreate = (tools || []).some(t => (t.name || t.function?.name) === 'create_document');
      if (n === 9) return canCreate
        ? { text: '', toolCalls: [{ id: 'c', name: 'create_document', args: { title: 'Graph report' } }], usage: {} }
        : { text: '', toolCalls: [], usage: {} };   // wanted the tool, didn't get it
      return { text: '# Graph report\n\nNode A calls node B.', toolCalls: [], usage: {}, stopReason: 'end_turn' };
    },
  };
  const out = await runAgent({
    provider, messages: [{ role: 'user', content: 'trace the graph and write it up' }], maxTokens: 500,
    tools: [mapTool, createDoc], finalDocument: true,
  });
  assert.equal(out.document?.title, 'Graph report', 'the last step still offers create_document');
  assert.match(out.text, /Node A calls node B/, 'and the document is written past the tool budget');
  ok('8 tracing steps, then a report: the last step offers create_document and the document is written (it used to end empty)');
}

// ── Mid-task, the step limit is a PAUSE, never an accidental Notebook entry ──
// Bug: the last round offered create_document ALONE; a model in the middle of
// commands/edits called it and wrote its tool calls into a new artifact.
{
  const docInj = (await import('../../src/services/context/injectors/document.js')).default;
  const [createDoc] = docInj.tools({});
  const runTool = { name: 'run_script', description: 'd', parameters: { type: 'object' }, run: async () => 'exit 0' };
  let offeredLast = null;
  let sawPause = false;
  let n = 0;
  const provider = {
    async generate({ tools, messages }) {
      n += 1;
      if (n <= 16) return { text: '', toolCalls: [{ id: `r${n}`, name: 'run_script', args: { code: 'print(1)' } }], usage: {} };
      offeredLast = (tools || []).map(t => t.name || t.function?.name);
      sawPause = messages.some(m => /Tools are paused, not finished/.test(String(m.content)));
      return { text: 'Done: 16 script runs. Remaining: wire the tests. Say continue to go on.', toolCalls: [], usage: {} };
    },
  };
  const out = await runAgent({
    provider, messages: [{ role: 'user', content: 'run the migration scripts in the workspace and fix what fails' }], maxTokens: 500,
    tools: [runTool, createDoc], maxSteps: 16, finalDocument: false,
  });
  assert.equal(out.document, null, 'no document');
  assert.deepEqual(offeredLast, [], 'no tool at all on the last round — not create_document alone');
  assert(sawPause, 'the model is told its tools are paused, not that the task is over');
  assert.match(out.text, /Remaining: wire the tests/);
  assert.equal(out.ranOutOfSteps, true, 'the task record learns the reply paused at its step limit');

  // A document whose first words are a tool call written out is cancelled.
  let m = 0;
  const writer = {
    async generate() {
      m += 1;
      if (m === 1) return { text: '', toolCalls: [{ id: 'd', name: 'create_document', args: { title: 'Temp' } }], usage: {} };
      if (m === 2) return { text: '<function_calls><invoke name="run_script"><parameter name="code">print(1)</parameter></invoke></function_calls>', toolCalls: [], usage: {}, stopReason: 'end_turn' };
      return { text: 'Ran it; all good.', toolCalls: [], usage: {} };
    },
  };
  let cancelled = null;
  const w = await runAgent({ provider: writer, messages: [{ role: 'user', content: 'run it' }], maxTokens: 500, tools: [runTool, createDoc], onDocumentCancel: d => { cancelled = d; } });
  assert.equal(cancelled?.title, 'Temp', 'tool-call text is never saved as document content');
  assert.equal(w.document, null);
  assert.equal(w.text, 'Ran it; all good.');
  ok('mid-task step limit: tools paused with a progress note, no accidental artifact; tool-call text never becomes a document');
}

// ── Two documents in one reply ──────────────────────────────────────────────
{
  const docInj = (await import('../../src/services/context/injectors/document.js')).default;
  const [createDoc] = docInj.tools({});
  let n = 0;
  const provider = {
    async generate() {
      n += 1;
      if (n === 1) return { text: '', toolCalls: [{ id: 'a', name: 'create_document', args: { title: 'Lesson plan' } }], usage: {} };
      if (n === 2) return { text: '# Lesson plan\nWeek one: verbs, the present tense, ten exercises.', toolCalls: [], usage: {}, stopReason: 'end_turn' };
      if (n === 3) return { text: '', toolCalls: [{ id: 'b', name: 'create_document', args: { title: 'Answer key' } }], usage: {} };
      if (n === 4) return { text: '# Answer key\n1. hablo 2. comes 3. vive — and the rest of the answers.', toolCalls: [], usage: {}, stopReason: 'end_turn' };
      return { text: 'Both are in your Notebook.', toolCalls: [], usage: {} };
    },
  };
  const started = []; const saved = [];
  const out = await runAgent({
    provider, messages: [{ role: 'user', content: 'write a lesson plan and a separate answer key' }], maxTokens: 500,
    tools: [createDoc], onDocumentStart: d => started.push(d.title), onDocumentDone: (d, text) => saved.push([d.title, text]),
  });
  assert.deepEqual(started, ['Lesson plan', 'Answer key']);
  assert.deepEqual(saved.map(x => x[0]), ['Lesson plan', 'Answer key'], 'each document is saved when it ends');
  assert.match(saved[1][1], /hablo/);
  assert.equal(out.text, 'Both are in your Notebook.', 'then a short reply');
  ok('two documents in one reply: each saved as it ends, then a short reply');
}

// ── The model SEES its abilities; guessed names lead to the real ones ─────
{
  const { capabilityMap, resolveGroupNames } = await import('../../src/services/context/intent.js');
  const map = capabilityMap(new Set(['research']));
  assert.match(map, /Always: create_document/);
  assert.match(map, /● research:/);
  assert.match(map, /○ maps: map_find/);
  assert.match(map, /app_help is only for questions about using the app/);
  assert(map.length < 1960, `the map is compact (${map.length} chars)`);   // 14 groups (photos, files; goals in round 74; 3D in round 87; makeAssistants in round 156; serverSetup in round 157)
  assert.deepEqual(resolveGroupNames(['artifact', 'writing']), ['documents']);
  assert.deepEqual(resolveGroupNames(['map_related']), ['maps']);
  let seen = null;
  const provider = { async generate({ tools }) { seen = tools; return { text: '', toolCalls: [{ id: 'h', name: 'tool_help', args: { name: 'create_artifact' } }], usage: {} }; } };
  const out = await runAgent({ provider, messages: [{ role: 'user', content: 'x' }], maxTokens: 50, tools: [(await import('../../src/services/context/injectors/document.js')).default.tools({})[0]] }).catch(() => null);
  void seen;
  const helpRes = out?.toolLog?.[0]?.detail || '';
  assert.match(helpRes, /Did you mean: create_document/);
  ok(`capability map in the prompt (${map.length} chars); "artifact"/"writing" load documents; tool_help("create_artifact") points to create_document`);
}

// ── The reported failure: create_document for an EDIT → cancelled, then the edit ─
{
  const docInj = (await import('../../src/services/context/injectors/document.js')).default;
  const [createDoc] = docInj.tools({});
  const edits = [];
  const editTool = { name: 'edit_document', description: 'd', parameters: { type: 'object' }, run: async (a) => { edits.push(a); return '1 change(s).'; } };
  let n = 0;
  const cancelled = [];
  const provider = {
    async generate({ tools }) {
      n += 1;
      if (n === 1) return { text: '', toolCalls: [{ id: 'c', name: 'create_document', args: { title: 'temp' } }], usage: {} };
      if (n === 2) return { text: 'ok', toolCalls: [], usage: {}, stopReason: 'end_turn' };   // nothing to write
      if (n === 3) {
        assert((tools || []).some(t => (t.name || t.function?.name) === 'edit_document'), 'tools are back after the cancel');
        return { text: '', toolCalls: [{ id: 'e', name: 'edit_document', args: { id: 'a1', edits: [{ from_line: 1, replace: 'x' }] } }], usage: {} };
      }
      return { text: 'Edited line 1 of the entry.', toolCalls: [], usage: {} };
    },
  };
  const out = await runAgent({
    provider, messages: [{ role: 'user', content: 'edit my document' }], maxTokens: 200,
    tools: [createDoc, editTool], onDocumentCancel: (d) => cancelled.push(d.title),
  });
  assert.deepEqual(cancelled, ['temp'], 'the empty "temp" document is cancelled (removed)');
  assert.equal(out.document, null, 'no document is kept');
  assert.equal(edits.length, 1, 'the edit then happens with edit_document');
  assert.match(out.text, /Edited line 1/);
  ok('create_document with nothing to write is cancelled (entry removed), tools come back, and the edit is made with edit_document');

  const { unbackedClaim } = await import('../../src/services/chat/assistantTurns.js');
  assert.match(unbackedClaim("I've updated the document as you asked.", []), /No change was saved/);
  assert.equal(unbackedClaim("I've updated the document.", [{ name: 'edit_document', ok: true }]), null);
  assert.equal(unbackedClaim('Here is the summary you asked for.', []), null);
  assert.match(unbackedClaim('Я обновил документ.', []), /No change was saved/);
  ok('a reply claiming an edit that no tool made gets a visible "No change was saved" notice');
}

// ── A reply cut EMPTY at the length limit (a model thinking through its whole
// budget: "1024 tokens out", nothing in the bubble) is retried with more room ─
{
  const budgets = [];
  const provider = {
    async generate({ maxTokens }) {
      budgets.push(maxTokens);
      if (budgets.length === 1) return { text: '', toolCalls: [], usage: { completionTokens: 1024 }, stopReason: 'length' };
      return { text: 'Here is the actual answer.', toolCalls: [], usage: {}, stopReason: 'stop' };
    },
  };
  const tools = [{ name: 'app_help', description: 'd', parameters: { type: 'object' }, run: async () => '' }];
  const out = await runAgent({ provider, messages: [{ role: 'user', content: 'q' }], maxTokens: 1024, tools });
  assert.equal(out.text, 'Here is the actual answer.', 'the answer arrives on the retry');
  assert.deepEqual(budgets, [1024, 4096], 'the retry had 4× the room');
  ok('an EMPTY reply cut at the length limit is retried once with 4× the budget (it used to leave an empty bubble)');
}

// ── The reported case: a 16k document read 16× in slices, then an empty answer ─
{
  const { configureAppState } = await import('../../src/services/appState.js');
  const lines = Array.from({ length: 400 }, (_, i) => `Line ${i + 1}: models, costs and on-device trade-offs for assistant number ${i}.`);
  const doc = { id: 'doc16k', type: 'document', title: 'Model comparison', assistantId: 'A', roomId: 'Rdoc', content: lines.join('\n') };
  assert(doc.content.length > 16000);
  configureAppState({ getState: () => ({ notebook: { artifacts: [doc], folders: [] } }), dispatch: () => {} });
  const artInj = (await import('../../src/services/context/injectors/artifacts.js')).default;
  const ctx = { assistant: { id: 'A' }, roomId: 'Rdoc', readChars: Math.floor(128000 * 4 * 0.33) };
  const readTool = artInj.tools(ctx).find(t => t.name === 'read_artifact');
  const first = await readTool.run({ id: 'doc16k' });
  assert.match(first, /400\| Line 400/, 'the whole 16k document comes back in ONE read (it took 16 slices of ~5k)');
  assert(!/continues: read_artifact/.test(first));
  const again = await readTool.run({ id: 'doc16k', from_line: 1 });
  assert.match(again, /You already read lines 1–400/, 'reading it again in the same reply points back instead of resending');
  assert(again.length < 300);

  // …and an EMPTY final answer after the reading gets one "answer now" round.
  let n = 0;
  const offered = [];
  const provider = {
    async generate({ tools }) {
      n += 1; offered.push((tools || []).length);
      if (n === 1) return { text: '', toolCalls: [{ id: 'r', name: 'read_artifact', args: { id: 'doc16k' } }], usage: {} };
      if (n === 2) return { text: '<think>so much to consider', toolCalls: [], usage: {}, stopReason: 'stop' };   // nothing visible
      return { text: 'Summary: the document compares models by cost and on-device use.', toolCalls: [], usage: {} };
    },
  };
  const out = await runAgent({ provider, messages: [{ role: 'user', content: 'summarise it' }], maxTokens: 500, tools: artInj.tools({ ...ctx, readsSeen: undefined }) });
  assert.match(out.text, /^Summary:/, 'the answer arrives on the "answer now" round');
  assert.equal(offered[2], 0, 'that round offers no tools');
  ok('16k document: whole in one read, a repeat read points back, and an empty final answer gets one "answer now" round');
}

// ── Workflows: Markdown routines that parse into steps, and back ──────────
{
  const { parseWorkflow, workflowMarkdown } = await import('../../src/services/workflows/workflow.js');
  const md = '# Update the Arch PC\nMachine: arch\n\n## 1. Check free space\n```sh\ndf -h /\n```\n## 2. Update packages\n```bash\nsudo -n pacman -Syu --noconfirm\n```\n## 3. Notes only\nno command here\n';
  const w = parseWorkflow(md);
  assert.equal(w.title, 'Update the Arch PC');
  assert.equal(w.machine, 'arch');
  assert.equal(w.stopOnFailure, true, 'stops at the first failure by default');
  assert.deepEqual(w.steps.map(s2 => s2.name), ['Check free space', 'Update packages'], 'a heading without a command is not a step');
  assert.equal(w.steps[1].command, 'sudo -n pacman -Syu --noconfirm');
  const back = parseWorkflow(workflowMarkdown({ title: 'Backup', machine: 'arch', steps: [{ name: 'Sync', command: 'rsync -a ~/docs /mnt/backup' }], stopOnFailure: false }));
  assert.deepEqual([back.title, back.machine, back.stopOnFailure, back.steps.length, back.steps[0].command], ['Backup', 'arch', false, 1, 'rsync -a ~/docs /mnt/backup'], 'create_workflow → Markdown → the same workflow');
  const { selectGroups, allowedInjectors } = await import('../../src/services/context/intent.js');
  assert(allowedInjectors(selectGroups('run my update workflow on the arch pc', { assistant: { commands: true } })).has('workflows'), '"workflow" loads the workflow tools');
  assert(allowedInjectors(selectGroups('run my update workflow on the arch pc', { assistant: {} })).has('workflows'), '— for every assistant (the sandbox is safe; machine steps are gated by Commands)');
  ok('workflows: Markdown steps with Machine / Stop on failure, round-trip from create_workflow; "workflow" loads the tools');
}

// ── The reported case, round 2: the agent's silent 6000-char cut made the
// "already read" guard lie. One budget now: pages size to it, the cap equals it.
{
  const { configureAppState } = await import('../../src/services/appState.js');
  const para = (i) => `Section ${i}: ${'details about models, costs, on-device use and cloud trade-offs. '.repeat(5)}`;
  const doc = { id: 'docR2', type: 'document', title: 'Models', assistantId: 'A', roomId: 'Rr2', content: Array.from({ length: 129 }, (_, i) => para(i + 1)).join('\n') };
  configureAppState({ getState: () => ({ notebook: { artifacts: [doc], folders: [] } }), dispatch: () => {} });
  const artInj = (await import('../../src/services/context/injectors/artifacts.js')).default;
  const { inferContextWindow } = await import('../../src/services/llm/types.js');
  assert.equal(inferContextWindow('llama-3.3-70b-versatile'), 128000);
  assert.equal(inferContextWindow('some-new-model'), 32768, 'unknown hosted models are no longer treated as 4k');

  const readChars = 10000;   // a small model: the document (~42k) does NOT fit in one read
  const ctx = { assistant: { id: 'A' }, roomId: 'Rr2', readChars };
  const seen = [];
  let n = 0;
  const provider = {
    async generate({ messages }) {
      n += 1;
      const last = messages[messages.length - 1];
      if (last?.role === 'tool') seen.push(last.content);
      if (n === 1) return { text: '', toolCalls: [{ id: 'a', name: 'read_artifact', args: { id: 'docR2' } }], usage: {} };
      if (n === 2) return { text: '', toolCalls: [{ id: 'b', name: 'read_artifact', args: { id: 'docR2', from_line: 1 } }], usage: {} };
      if (n === 3) {
        const next = /from_line=(\d+)/.exec(seen[0])[1];
        return { text: '', toolCalls: [{ id: 'c', name: 'read_artifact', args: { id: 'docR2', from_line: +next } }], usage: {} };
      }
      return { text: 'Done.', toolCalls: [], usage: {} };
    },
  };
  await runAgent({ provider, messages: [{ role: 'user', content: 'read it' }], maxTokens: 300, tools: artInj.tools(ctx), toolResultChars: readChars });
  assert(seen[0].length <= readChars, `the first page fits the budget (${seen[0].length} ≤ ${readChars})`);
  assert(!/cut here/.test(seen[0]), 'nothing cut behind the model\'s back');
  const lastShown = Math.max(...[...seen[0].matchAll(/^(\d+)\|/gm)].map(m => +m[1]));
  const guard = /already read lines 1–(\d+)/.exec(seen[1]);
  assert(guard, 'the repeat read is pointed back');
  assert.equal(+guard[1], lastShown, `the guard claims exactly what the model SAW (lines 1–${lastShown})`);
  const nextFirst = Math.min(...[...seen[2].matchAll(/^(\d+)\|/gm)].map(m => +m[1]));
  assert.equal(nextFirst, lastShown + 1, 'continuing picks up at the next line — no gap');
  ok(`one budget: pages fit the cap (no hidden cut), the guard claims exactly lines 1–${lastShown} (what was seen), the next read continues at ${lastShown + 1}`);
}

// ── Your test: two scripts, a workflow passing a value from one to the other ─
{
  const wfInj = (await import('../../src/services/context/injectors/workflows.js')).default;
  const eng = await import('../../src/services/workflows/engine.js');
  const sb = await import('../../src/services/exec/sandbox.js');
  const art = [];
  const { configureAppState } = await import('../../src/services/appState.js');
  configureAppState({ getState: () => ({ notebook: { artifacts: art, folders: [] }, connections: { connections: [] } }), dispatch: (a) => { if (a.type === 'notebook/addArtifact') art.push(a.payload); } });
  // a stand-in sandbox host with the page's require() semantics
  sb.attachSandboxHost({ reset() {}, post(raw) {
    const m = JSON.parse(raw); const out = [];
    const con = { log: (...a) => out.push(a.join(' ')) };
    const cache = {};
    const req = (p) => { const k = p.replace(/^\.\//, ''); const path = m.files[k] != null ? k : `${k}.js`; if (cache[path]) return cache[path].exports; const mod = { exports: {} }; cache[path] = mod; new Function('module', 'exports', 'require', 'console', m.files[path])(mod, mod.exports, req, con); return mod.exports; };
    Promise.resolve().then(async () => {
      try { await new (Object.getPrototypeOf(async function () {}).constructor)('console', 'files', 'require', m.code)(con, m.files, req); sb.onSandboxMessage(JSON.stringify({ id: m.id, exit: 0, stdout: out.join('\n') })); }
      catch (e) { sb.onSandboxMessage(JSON.stringify({ id: m.id, exit: 1, stdout: out.join('\n'), stderr: e.message })); }
    });
  } });
  sb.onSandboxMessage(JSON.stringify({ ready: true }));   // the page's handshake
  const ctx = { assistant: { id: 'A', name: 'Vexy' }, roomId: 'Rscripts' };   // NO Commands
  const T = Object.fromEntries(wfInj.tools(ctx).map(t => [t.name, t]));
  assert.match(await T.create_workspace.run({ name: 'Scripts' }), /Created workspace/);
  assert.match(await T.write_file.run({ workspace: 'Scripts', path: 'make_value.js', content: 'module.exports = () => 6 * 7;' }), /Wrote make_value\.js/);
  assert.match(await T.write_file.run({ workspace: 'Scripts', path: 'use_value.js', content: 'module.exports = (v) => `double is ${Number(v) * 2}`;' }), /Wrote use_value\.js/);
  // A long file in parts: write, then append — each result a receipt with the size.
  assert.match(await T.write_file.run({ workspace: 'Scripts', path: 'long.js', content: 'const a = 1;\n' }), /Wrote long\.js.*\(13 characters\)/s);
  assert.match(await T.write_file.run({ workspace: 'Scripts', path: 'long.js', content: 'const b = 2;\n', append: true }), /Appended 13 characters; the file now has 26 characters/);
  assert.match(await T.write_file.run({ workspace: 'Scripts', path: 'long.js', content: '' }), /Nothing arrived in content/);
  assert.match(await T.create_workflow.run({ title: 'Value chain', workspace: 'Scripts', steps: [
    { name: 'Make', lang: 'js', command: "console.log(require('./make_value')())" },
    { name: 'Use', lang: 'js', command: "console.log(require('./use_value')('{{prev.stdout}}'))" },
  ] }), /Saved workflow "Value chain"/);
  const wfArt = art.find(a => a.type === 'workflow');
  const r = await eng.runWorkflow(wfArt, { trigger: 'manual' });
  assert.equal(r.status, 'ok', r.summary);
  assert.deepEqual(r.steps.map(x => x.stdout), ['42', 'double is 84'], 'script 2 used the value from script 1');
  // a machine step without Commands is refused, with the reason
  assert.match(await T.run_script.run({ lang: 'sh', code: 'ls' }, { signal: null }), /needs Commands/);
  sb.detachSandboxHost();
  ok('no Commands needed: create_workspace + write_file two scripts, create_workflow, run → "42" then "double is 84"; a machine step is refused with the reason');
}

// ── Small talk is not researched ───────────────────────────────────────────
{
  for (const t of ['hi', 'Hello!', 'привет', 'thanks', 'ok', 'yes', 'Спасибо', 'merci']) {
    assert.equal(worthLookingUp(t), false, t);
  }
  // "search wiki" asks for the web tools, not the local manual: skipping the
  // lookup there is right too.
  for (const t of ['how do I add a provider?', 'tell me about the sentinel islands', 'what is this']) {
    assert.equal(worthLookingUp(t), true, t);
  }
  ok('greetings and one-word replies skip the lookup; real questions do not');
}

// ── Markdown tables ────────────────────────────────────────────────────────
{
  const blocks = parseMd('Intro\n\n| Country | Currency |\n|---|---:|\n| Chile | CLP |\n| Peru | PEN |\n\nAfter');
  const table = blocks.find(b => b.type === 'table');
  assert.deepEqual(table.head, ['Country', 'Currency']);
  assert.deepEqual(table.rows, [['Chile', 'CLP'], ['Peru', 'PEN']]);
  assert.deepEqual(table.align, ['left', 'right']);
  assert.deepEqual(blocks.map(b => b.type), ['p', 'table', 'p']);
  ok('markdown pipe tables parse (head, rows, alignment) instead of rendering as literal pipes');
}
console.log('\nALL CONTEXT TESTS PASSED');
