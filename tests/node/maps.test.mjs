/**
 * The map engine and the diff engine: a real zip, mapped and navigated;
 * reliable line edits with guards and exact undo; Notebook and conversation
 * maps; the vision step's compressed perspective.
 */
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { applyEdits, revertEdits, numbered } from '../../src/services/edit/textEdits.js';
import { unpackProject } from '../../src/services/workspace/importZip.js';
import { buildProjectMap } from '../../src/services/map/builders/project.js';
import { buildConversationMap } from '../../src/services/map/builders/conversation.js';
import { saveMap, overview, find, open, pathTo, rowsOf } from '../../src/db/maps.js';
import { syncNotebook } from '../../src/services/map/index.js';
import { configureAppState } from '../../src/services/appState.js';
import { writeFile, readFile } from '../../src/services/workspace/storage.js';
import mapsInjector from '../../src/services/context/injectors/maps.js';
import { perspectiveOf } from '../../src/services/vision/describe.js';

const ok = (m) => console.log('  ✓', m);

// ── Diff engine ─────────────────────────────────────────────────────────────
{
  const src = 'a\nb\nc\nd\ne';
  let r = applyEdits(src, [{ from_line: 2, replace: 'B' }, { from_line: 4, to_line: 5, replace: 'D\nE\nF' }]);
  assert.equal(r.text, 'a\nB\nc\nD\nE\nF');
  assert.equal(revertEdits(r.text, r.applied).text, src);
  assert.equal(applyEdits(src, [{ after_line: 0, insert: 'top' }, { after_line: 5, insert: 'end' }]).text, 'top\na\nb\nc\nd\ne\nend');
  const del = applyEdits(src, [{ from_line: 2, to_line: 3, replace: '' }]);
  assert.equal(del.text, 'a\nd\ne'); assert.equal(revertEdits(del.text, del.applied).text, src);
  const ins = applyEdits(src, [{ after_line: 2, insert: 'x1\nx2' }]);
  assert.equal(revertEdits(ins.text, ins.applied).text, src);
  assert.equal(applyEdits('one\r\ntwo\r\n', [{ from_line: 1, replace: 'ONE' }]).text, 'ONE\r\ntwo\r\n');
  ok('diff engine: replace, insert (top/bottom/middle), delete, several at once, CRLF kept; every one undoes exactly');

  const stale = applyEdits(src, [{ from_line: 2, expect: 'something else', replace: 'B' }]);
  assert.equal(stale.text, src); assert.match(stale.rejected[0].error, /changed since it was read/); assert.match(stale.rejected[0].current, /^2\| b/);
  const overlap = applyEdits(src, [{ from_line: 2, to_line: 3, replace: 'X' }, { from_line: 3, replace: 'Y' }]);
  assert.equal(overlap.text, src); assert.match(overlap.rejected[0].error, /overlaps/);
  const partly = applyEdits(src, [{ from_line: 1, replace: 'A' }, { from_line: 99, replace: 'Z' }]);
  assert.equal(partly.text, src, 'all or nothing');
  const ambiguous = applyEdits('x\nx', [{ find: 'x', replace: 'y' }]);
  assert.match(ambiguous.rejected[0].error, /more than once/);
  ok('guards: stale line (with the current text shown), overlap, out of range, ambiguous find — nothing applied, all or nothing');

  const big = Array.from({ length: 500 }, (_, i) => `line ${i + 1}`).join('\n');
  const e = applyEdits(big, [{ from_line: 250, replace: 'CHANGED' }]);
  assert.equal(e.hunks.length, 1);
  assert.match(e.hunks[0], /^248\| line 248\n249\| line 249\n250\| CHANGED\n251\| line 251\n252\| line 252$/);
  assert(e.hunks[0].length < 100, 'the model gets a few lines back, not 500');
  assert.match(numbered(big, { from: 10, to: 12 }).text, /^10\| line 10\n11\| line 11\n12\| line 12$/);
  ok('economy: an edit in a 500-line file returns a 5-line hunk; reads return only the asked lines');
}

// ── A real zip, unpacked and mapped ─────────────────────────────────────────
const zip = zipSync({
  'vexyline/package.json': strToU8(JSON.stringify({ name: 'vexyline', description: 'A chat app', scripts: { start: 'expo start', test: 'node tests/run.mjs' } })),
  'vexyline/src/index.js': strToU8("/** App entry: wires the store and the navigator. */\nimport React from 'react';\nimport { makeStore } from './store';\nimport { helper } from './utils/helper';\n\nexport default function App() {\n  return makeStore(helper());\n}\n"),
  'vexyline/src/store/index.js': strToU8("// The redux store.\nexport function makeStore(x) {\n  return { x };\n}\nexport const reducer = (s) => s;\n"),
  'vexyline/src/utils/helper.ts': strToU8("export const helper = () => 42;\nexport class Parser {}\n"),
  'vexyline/README.md': strToU8("# Vexyline\n\nA multilingual chat app.\n\n## Setup\n\nRun it.\n"),
  'vexyline/backend/main.rs': strToU8("use tokio::net;\nmod db;\npub async fn serve() {}\nstruct Config {}\n"),
  'vexyline/node_modules/react/index.js': strToU8('module.exports = {};'),
  'vexyline/assets/icon.png': new Uint8Array([137, 80, 78, 71, 0, 0, 0]),
});
const { files, skipped } = unpackProject(zip);
{
  const paths = files.map(f => f.path).sort();
  assert.deepEqual(paths, ['README.md', 'backend/main.rs', 'package.json', 'src/index.js', 'src/store/index.js', 'src/utils/helper.ts']);
  assert(skipped.some(p => /node_modules/.test(p)) && skipped.some(p => /icon\.png/.test(p)));
  ok('zip: top folder stripped; dependencies and binaries skipped and listed');
}

const built = buildProjectMap({ mapId: 'map_ws1', workspaceId: 'ws1', name: 'vexyline', files, skipped });
files.forEach(f => writeFile('ws1', f.path, f.text));
await saveMap(built);
{
  const o = await overview('map_ws1');
  assert.equal(o.map.title, 'vexyline');
  assert.match(o.map.summary, /A chat app · 6 files/);
  assert(o.counts.file === 6 && o.counts.function >= 4 && o.counts.class === 2 && o.counts.script === 2);
  // Calls are resolved through imports where possible, by name otherwise; the limitation says so.
  assert(o.map.meta.limitations.some(l => /linked BY NAME/.test(l)));
  assert(o.top.some(n => n.title === 'src/') && o.top.some(n => n.title === 'npm run test'));

  const store = await find('map_ws1', 'makeStore');
  const fn = store.find(n => n.type === 'function');
  assert.equal(fn.contentRef, 'src/store/index.js'); assert.equal(fn.lineFrom, 2);
  assert.deepEqual((await pathTo(fn.id)).map(n => n.title), ['vexyline', 'src/', 'src/store/', 'src/store/index.js']);

  const entry = await open('map_ws1:file:src/index.js');
  assert.match(entry.node.summary, /App entry: wires the store/);
  const imps = entry.outgoing.filter(r => r.relation === 'imports').map(r => r.node.title).sort();
  assert.deepEqual(imps, ['src/store/index.js', 'src/utils/helper.ts'], 'relative imports resolved to files, extensions and index included');
  assert(entry.outgoing.some(r => r.relation === 'uses' && r.node.title === 'react'));
  const rust = await open('map_ws1:file:backend/main.rs');
  assert(rust.children.some(n => n.title === 'serve') && rust.children.some(n => n.title === 'Config'));
  assert(rust.outgoing.some(r => r.node.title === 'tokio'));
  ok('project map: summary from package.json, files/functions/classes/scripts/packages, imports resolved, path to root, Rust parsed');
}

// ── Navigating and editing through the tools (what an assistant does) ──────
// Map tools return { content, trail }: the model reads content, the user sees the trail.
const callTool = async (t, args) => { const r = await t.run(args); return typeof r === 'string' ? r : r.content; };
const tools = Object.fromEntries(mapsInjector.tools({ assistant: { id: 'eng' }, roomId: null }).map(t => [t.name, t]));
{
  const ov = await callTool(tools.map_overview, { map: 'map_ws1' });
  assert(ov.split('\n').length < 30, 'an overview is short');
  const hits = await callTool(tools.map_find, { map: 'map_ws1', query: 'helper', type: 'function' });
  assert.match(hits, /function helper \(lines 1-1\) — function in src\/utils\/helper\.ts/);
  const node = await callTool(tools.map_open, { node: 'map_ws1:file:src/index.js' });
  assert.match(node, /→ imports: file src\/store\/index\.js/);
  const read = await callTool(tools.read_file, { map: 'map_ws1', path: 'src/store/index.js', from_line: 2, to_line: 3 });
  assert.match(read, /^src\/store\/index\.js \(lines 2-3 of 6\) · workspace_id=\w+ · revision r_[0-9a-f]{12}\n2\| export function makeStore\(x\) \{\n3\|   return \{ x \};\n\[… more: read_file from_line=4\]$/);
  ok('tools: overview → find → open → read exact lines');
}

// ── Code relations through shared names ────────────────────────────────────
{
  const sym = await callTool(tools.map_symbol, { name: 'makeStore' });
  assert.match(sym, /defined in:\nfunction makeStore .*src\/store\/index\.js/);
  assert.match(sym, /called from:\nfunction App/, 'App (in src/index.js) calls makeStore');
  const helper = await callTool(tools.map_symbol, { name: 'helper' });
  assert.match(helper, /called from:\nfunction App/);
  const rel = await callTool(tools.map_related, { node: 'map_ws1:sym:src/index.js#App', hops: 2, relations: ['calls', 'defines'] });
  assert.match(rel, /2· →calls ←defines function makeStore/);
  assert.match(rel, /2· →calls ←defines function helper/);
  ok('code relations: defines/calls through term nodes — "who calls makeStore", "what does App reach"');
}

// ── Incremental: an edit touches ONLY that file's rows ─────────────────────
{
  const before = await rowsOf('map_ws1');
  await new Promise(r => setTimeout(r, 15));   // distinct timestamps
  const edited = await callTool(tools.edit_file, { map: 'map_ws1', path: 'src/store/index.js', edits: [
    { from_line: 2, expect: 'export function makeStore(x) {', replace: 'export function buildStore(x) {' },
  ] });
  assert.match(edited, /1 change\(s\) to src\/store\/index\.js · workspace_id=\w+ · revision r_\w+ → r_\w+ · change set cs_\w+ · \+1 −1 lines\. Now:\n1\| \/\/ The redux store\.\n2\| export function buildStore\(x\) \{/);
  const after = await rowsOf('map_ws1');
  const beforeById = new Map(before.map(r => [r.id, r]));
  const touched = after.filter(r => !beforeById.has(r.id) || beforeById.get(r.id).updated_at !== r.updated_at);
  assert(touched.length > 0);
  assert(touched.every(r => r.owner === 'src/store/index.js'), `only the edited file's rows change: ${JSON.stringify(touched.map(r => r.owner))}`);
  const others = after.filter(r => r.owner && r.owner !== 'src/store/index.js');
  assert(others.every(r => beforeById.get(r.id)?.updated_at === r.updated_at), 'other files are not rewritten');

  assert.match(await callTool(tools.map_symbol, { name: 'buildStore' }), /defined in:\nfunction buildStore/);
  const stale = await callTool(tools.map_symbol, { name: 'makeStore' });
  assert.match(stale, /called from:\nfunction App/);
  assert.match(stale, /no definition found/);
  assert(!/defined in/.test(stale));

  const refused = await callTool(tools.edit_file, { map: 'map_ws1', path: 'src/store/index.js', edits: [{ from_line: 2, expect: 'export function makeStore(x) {', replace: 'nope' }] });
  assert.match(refused, /Nothing changed:\n- line 2 has changed since it was read/);
  assert.match(await callTool(tools.undo_file_edit, { map: 'map_ws1', path: 'src/store/index.js' }), /Undone in src\/store\/index\.js/);
  assert.equal(await readFile('ws1', 'src/store/index.js'), files.find(f => f.path === 'src/store/index.js').text);
  assert.match(await callTool(tools.map_symbol, { name: 'makeStore' }), /defined in:\nfunction makeStore/, 'undo re-maps the file too');
  assert.match(await callTool(tools.read_file, { map: 'map_ws1', path: '../../etc/passwd' }).catch(e => e.detail), /outside the workspace/);
  ok(`incremental: the edit rewrote ${touched.length} rows, all owned by the edited file; rename tracked (old name: caller, no definition); undo exact; ../ refused`);
}

// ── Across maps: Notebook sections and conversations meet the code ─────────
{
  const artifacts = [
    { id: 'a1', type: 'report', title: 'Store design', content: '# Store\n\nThe `makeStore` function builds the redux store.\n\n# Later\n\nPersistence ideas.', createdAt: '2026-09-20', roomId: 'R1', assistantId: 'det', access: { mode: 'all' } },
    { id: 'a2', type: 'summary', title: 'Shopping', content: 'milk bread eggs', createdAt: '2026-09-22' },
  ];
  const rooms = [{ id: 'R1', title: 'Chile trip' }];
  configureAppState({ getState: () => ({ notebook: { artifacts }, rooms: { rooms }, contacts: { contacts: [{ id: 'det', name: 'Detective', type: 'assistant' }] } }), dispatch: () => {} });
  const first = await syncNotebook();
  assert.equal(first.changed, 2);
  const a1 = await open('map_notebook:artifact:a1');
  assert.deepEqual(a1.children.map(c => c.title).sort(), ['Later', 'Store']);
  assert(a1.incoming.some(r => r.relation === 'produced' && r.node.title === 'Chile trip'));

  const sym = await callTool(tools.map_symbol, { name: 'makeStore' });
  assert.match(sym, /mentioned in:\n(.*\n)*section Store/, 'the Notebook section and the code meet at the same name');

  const rowsBefore = await rowsOf('map_notebook');
  await new Promise(r => setTimeout(r, 15));
  artifacts[1] = { ...artifacts[1], content: 'milk bread eggs and `helper` notes' };
  assert.deepEqual(await syncNotebook(), { changed: 1, removed: 0 });
  const prev = new Map(rowsBefore.map(r => [r.id, r]));
  const rowsAfter = await rowsOf('map_notebook');
  assert(rowsAfter.filter(r => r.owner === 'a1').every(r => prev.get(r.id)?.updated_at === r.updated_at), 'a1 untouched');
  artifacts.splice(1, 1);
  assert.deepEqual(await syncNotebook(), { changed: 0, removed: 1 });

  const conv = buildConversationMap({ room: { id: 'R2', title: 'Refactor' }, messages: [
    { id: 'q1', role: 'user', originalText: 'Why does `makeStore` take x?' },
    { id: 'r1', role: 'assistant', originalText: 'It wraps x; see the store file.' },
    { id: 'p1', role: 'user', originalText: 'a private aside', ephemeral: true },
  ] });
  await saveMap(conv);
  const pathOut = await callTool(tools.map_path, { from: 'map_conv_R2:question:q1', to: 'map_ws1:file:src/store/index.js' });
  assert.match(pathOut, /→mentions term makeStore/);
  assert.match(pathOut, /←defines function makeStore/);
  assert.match(pathOut, /←contains file src\/store\/index\.js/);
  assert.equal((await find('map_conv_R2', 'aside')).length, 0, 'private asides never enter a map');
  ok('across maps: a Notebook section and a conversation question meet the code at the same name; Notebook updates only changed entries');
}

// ── Relations stated in a document, traversed ─────────────────────────────
{
  const doc = [
    '# Currents',
    'The [[Humboldt Current]] runs north along the coast.',
    'Humboldt Current --cools--> Chilean coast',
    'Humboldt Current --feeds--> Anchoveta fishery',
    '# Economy',
    'Anchoveta fishery --supplies--> Fishmeal exports',
    'Fishmeal exports --depend_on--> [[El Niño]]',
    'El Niño --weakens--> Humboldt Current',
  ].join('\n');
  configureAppState({ getState: () => ({ notebook: { artifacts: [{ id: 'eco', type: 'report', title: 'Chile ecology', content: doc, createdAt: '2026-09-24', access: { mode: 'all' } }] }, rooms: { rooms: [] }, contacts: { contacts: [] } }), dispatch: () => {} });
  await syncNotebook();
  const hum = await callTool(tools.map_symbol, { name: 'Humboldt Current' });
  assert.match(hum, /stated relations:/);
  assert.match(hum, /Humboldt Current --cools--> Chilean coast/);
  assert.match(hum, /Humboldt Current --feeds--> Anchoveta fishery/);
  assert.match(hum, /El Niño --weakens--> Humboldt Current/);
  assert.match(hum, /stated in:\nsection Currents/);
  // Multi-hop: from the current to the exports it ultimately supports.
  const rel = await callTool(tools.map_related, { node: 'term:humboldtcurrent', hops: 2, relations: ['feeds', 'supplies'] });
  assert.match(rel, /1· →feeds term Anchoveta fishery/);
  assert.match(rel, /2· →feeds →supplies term Fishmeal exports/);
  // A chain between two concepts through stated relations.
  const path = await callTool(tools.map_path, { from: 'term:elniño', to: 'term:fishmealexports' });
  assert.match(path, /El Niño/);
  assert.match(path, /Fishmeal exports/);
  const full = await tools.map_symbol.run({ name: 'Humboldt Current' });
  assert(full.trail.steps.some(x => x.relation === 'cools' && x.title === 'Chilean coast'), 'the trail records the relations walked');
  ok('stated relations in a document ("A --cools--> B", [[links]]) are traversed: usage, 2-hop chains, paths; the trail is recorded');
}

// ── Vision: a compressed perspective, not the assistant's instructions ────
{
  const chef = {
    name: 'Chef', description: 'Cooks with what you have',
    systemPrompt: 'A very long system prompt '.repeat(50),
    blueprint: { goals: ['ingredients and allergens', 'recipes', 'cooking times', 'wine'] },
  };
  const p = perspectiveOf(chef);
  assert.equal(p, 'Chef — Cooks with what you have (cares about: ingredients and allergens; recipes; cooking times)');
  assert(p.length <= 220 && !/system prompt/.test(p));
  ok(`vision perspective: "${p}" — one line, no instructions`);
}
// ── map_find straight away sees NEW Notebook entries (the map is refreshed first) ─
{
  const { configureAppState } = await import('../../src/services/appState.js');
  const arts = [
    { id: 'wfnote1', type: 'document', title: 'Workflow test with JavaScript scripts', content: 'The Value chain workflow calls make_value.js then use_value.js.', createdAt: new Date().toISOString(), assistantId: 'A' },
    { id: 'wfnote2', type: 'document', title: 'Another workflow plan', content: 'A workflow from a different assistant.', createdAt: new Date().toISOString(), assistantId: 'OTHER', roomId: 'R-other' },
  ];
  configureAppState({ getState: () => ({ notebook: { artifacts: arts, folders: [] }, rooms: { rooms: [] }, contacts: { contacts: [] } }), dispatch: () => {} });
  const mapsInj = (await import('../../src/services/context/injectors/maps.js')).default;
  const tools = mapsInj.tools({ assistant: { id: 'A' }, roomId: null });
  const find = tools.find(t => t.name === 'map_find');
  const out = await find.run({ map: 'map_notebook', query: 'workflow' }, {});
  const text = String(out?.content || out);
  assert.match(text, /Workflow test with JavaScript scripts/, 'a new entry is found by map_find WITHOUT map_overview first');
  assert(!/Another workflow plan/.test(text), "another assistant's entry stays hidden (access rules)");
  assert.match(text, /1 more match.*not allowed to see/, '— but the model is TOLD it exists, and how the user can share it');
  console.log('  ✓ map tools refresh the Notebook map first; hidden matches are counted and explained instead of "nothing matches"');
}

// ── The Notebook graph view: shape (entries + shared terms) and a bounded layout ─
{
  const { configureAppState } = await import('../../src/services/appState.js');
  const arts = [
    { id: 'g1', type: 'report', title: 'Humboldt Current', content: 'The Humboldt Current cools the coast of Chile.', createdAt: '2026-01-01', assistantId: 'A' },
    { id: 'g2', type: 'report', title: 'Fog in Valparaíso', content: 'Fog forms where the Humboldt Current meets warm air over Chile.', createdAt: '2026-01-02', assistantId: 'A' },
    { id: 'g3', type: 'report', title: 'Unrelated', content: 'Sourdough starter notes.', createdAt: '2026-01-03', assistantId: 'A' },
  ];
  configureAppState({ getState: () => ({ notebook: { artifacts: arts, folders: [] }, rooms: { rooms: [] }, contacts: { contacts: [] } }), dispatch: () => {} });
  const { syncNotebook } = await import('../../src/services/map/index.js');
  await syncNotebook();
  const { graphOf } = await import('../../src/db/maps.js');
  const g = await graphOf('map_notebook');
  const { shape, layout, MAX_NODES } = await import('../../src/features/notebook/graphLayout.js');
  const sh = shape(g, ['g1', 'g2', 'g3']);
  const titles = sh.nodes.map(n => n.title);
  assert(titles.includes('Humboldt Current') && titles.includes('Fog in Valparaíso'), 'the entries are there');
  // TOPICS link entries: "Humboldt Current" (and "Chile") appear in both notes.
  const topic = sh.nodes.find(n => n.type === 'term' && /humboldt current/i.test(n.title));
  assert(topic, 'the shared TOPIC "Humboldt Current" is a node');
  const linked = sh.links.filter(l => l.a === topic.id || l.b === topic.id).map(l => (l.a === topic.id ? l.b : l.a));
  assert(linked.includes('map_notebook:artifact:g1') && linked.includes('map_notebook:artifact:g2'), '— linking both notes about it');
  assert(!linked.includes('map_notebook:artifact:g3'), '— and not the unrelated one');
  assert(!sh.nodes.some(n => n.type === 'term' && /^(current|coast|forms)$/i.test(n.title)), 'weak single-word keywords draw no links');
  const { find } = await import('../../src/db/maps.js');
  const hits = await find('map_notebook', 'Humboldt');
  assert(hits.some(h => /humboldt current/i.test(h.title)), 'searching the Notebook finds the topic');
  const onlyOne = shape(g, ['g1']);
  assert(!onlyOne.nodes.some(n => n.type !== 'artifact'), 'filtered to one entry: no linking nodes (a node used once links nothing)');
  const pos = layout(sh);
  assert(sh.nodes.every(n => Number.isFinite(pos.get(n.id)?.x) && Number.isFinite(pos.get(n.id)?.y)), 'every node gets a position');
  const big = { nodes: Array.from({ length: MAX_NODES }, (_, i) => ({ id: `n${i}` })), links: Array.from({ length: MAX_NODES }, (_, i) => ({ a: `n${i}`, b: `n${(i * 7) % MAX_NODES}` })) };
  const t0 = Date.now(); layout(big); const ms = Date.now() - t0;
  assert(ms < 3000, `the layout of ${MAX_NODES} nodes stays bounded (${ms} ms here)`);
  {
    // Many section nodes before an entry node: a plain LIMIT over all nodes
    // dropped entries (an open folder's graph came out empty).
    const { saveMap } = await import('../../src/db/maps.js');
    const secs = Array.from({ length: 900 }, (_, k) => ({ id: `big:s${k}`, type: 'section', title: `S${k}`, owner: 'bigA' }));
    await saveMap({ map: { id: 'map_big', kind: 'notebook' }, nodes: [...secs, { id: 'big:entry', type: 'artifact', title: 'Late entry', owner: 'bigZ', contentRef: 'bigZ' }], edges: [] });
    const gb = await graphOf('map_big', { limit: 800 });
    assert(gb.nodes.some(n => n.id === 'big:entry'), 'every entry node is in the graph, whatever the limit');
    assert.equal(shape(gb, ['bigZ']).nodes.length, 1, '— and a folder holding only it shows it');
  }
  console.log(`  ✓ topics: "Humboldt Current" links the two notes about it (not the third), found by searching the Notebook; filters respected; layout of ${MAX_NODES} nodes in ${ms} ms`);
}

// ── The graph is cached: the second opening is instant ─────────────────────
{
  const { configureAppState } = await import('../../src/services/appState.js');
  const arts = [
    { id: 'c1', type: 'report', title: 'Atacama', content: 'The Atacama Desert is dry.', createdAt: '2026-01-01', assistantId: 'A' },
    { id: 'c2', type: 'report', title: 'Salt flats', content: 'Salt flats lie in the Atacama Desert.', createdAt: '2026-01-02', assistantId: 'A' },
  ];
  configureAppState({ getState: () => ({ notebook: { artifacts: arts, folders: [] }, rooms: { rooms: [] }, contacts: { contacts: [] } }), dispatch: () => {} });
  const g = await import('../../src/services/notebookGraph.js');
  assert.equal(g.cachedNotebookGraph(arts, ['c1', 'c2']), null, 'nothing cached before the first build');
  await g.warmNotebookGraph(arts);
  const hit = g.cachedNotebookGraph(arts, ['c1', 'c2']);
  assert(hit && hit.nodes.length >= 2, 'after warming (when the Notebook opens) the graph is ready instantly');
  // Tapping finds a node through the grid, not through per-node handlers.
  const someId = hit.nodes[0].id; const p = hit.pos.get(someId);
  assert.equal(g.nodeAt(hit, p.x + 3, p.y - 2), someId, 'a tap next to a node selects it');
  assert.equal(g.nodeAt(hit, -500, -500), null, 'a tap on empty space selects nothing');
  // Layout: hundreds of nodes in well under a second; a warm start barely moves anything.
  const { layout } = await import('../../src/features/notebook/graphLayout.js');
  const N = 300; const nodes = [...Array(N)].map((_, i) => ({ id: `n${i}` }));
  const links = [...Array(600)].map((_, i) => ({ a: `n${i % N}`, b: `n${(i * 7 + 3) % N}` }));
  let t0 = Date.now(); const cold = layout({ nodes, links });
  assert(Date.now() - t0 < 1500, `cold layout of ${N} nodes took ${Date.now() - t0} ms`);
  t0 = Date.now(); const warm = layout({ nodes, links }, { prev: cold });
  assert(Date.now() - t0 < 200, 'a warm start is a few steps');
  const moved = Math.max(...nodes.map(n => Math.hypot(warm.get(n.id).x - cold.get(n.id).x, warm.get(n.id).y - cold.get(n.id).y)));
  assert(moved < 120, `a warm start keeps nodes in place (max move ${Math.round(moved)})`);
  // Bit-identical to the Rust core (rust/vexyline-core/src/graph.rs) on the shared fixture.
  const fs = await import('node:fs');
  const input = fs.readFileSync('tests/fixtures/graph-layout.txt', 'utf8').split('\n');
  const fxNodes = []; const fxLinks = []; const fxPrev = new Map();
  for (const line of input) {
    const f = line.split('\t');
    if (f[0] === 'N') { fxNodes.push({ id: f[1] }); if (f.length >= 4) fxPrev.set(f[1], { x: Number(f[2]), y: Number(f[3]) }); }
    if (f[0] === 'L') fxLinks.push({ a: f[1], b: f[2] });
  }
  const jsPos = layout({ nodes: fxNodes, links: fxLinks }, { width: 2400, height: 2400, prev: fxPrev });
  const rustOut = fs.readFileSync('tests/fixtures/graph-layout.out', 'utf8').trim().split('\n');
  for (const line of rustOut) {
    const [id, x, y] = line.split('\t');
    assert.equal(jsPos.get(id).x, Number(x), `x of ${id} equals the Rust core's`);
    assert.equal(jsPos.get(id).y, Number(y), `y of ${id} equals the Rust core's`);
  }
  // Notebook term extraction: the JS original equals the Rust core's output.
  const { proseTerms, proseTermsBatch } = await import('../../src/services/map/terms.js');
  const termIn = fs.readFileSync('tests/fixtures/terms.txt', 'utf8').split('\u001e').map(e => { const i = e.indexOf('\u001f'); return [e.slice(i + 1), Number(e.slice(0, i))]; });
  const termOut = fs.readFileSync('tests/fixtures/terms.out', 'utf8').split('\u001e');
  termIn.forEach(([t, k], i) => {
    assert.equal(proseTerms(t, { keywords: k }).map(x => `${x.name}\u001f${x.confidence}`).join('\u001d'), termOut[i], `terms of fixture ${i} equal the Rust core's`);
  });
  // A workflow is linked to its workspace's entry (inside the Notebook map).
  const { artifactGraph } = await import('../../src/services/map/builders/notebook.js');
  const wf = artifactGraph({ artifact: { id: 'wf1', type: 'workflow', title: 'Deploy', content: '# Deploy\nWorkspace ID: ws_9\n\n## Steps\n1. Build — `npm run build`' }, workspaceEntries: new Map([['ws_9', 'art_ws_9']]) });
  assert(wf.edges.some(e => e.relation === 'runs_in' && e.target.endsWith(':artifact:art_ws_9')), 'workflow ─runs_in→ its workspace entry');
  // …and the GRAPH shows that link (shape keeps entry↔entry edges).
  const { shape: shapeFn } = await import('../../src/features/notebook/graphLayout.js');
  const wsG = artifactGraph({ artifact: { id: 'art_ws_9', type: 'workspace', title: 'Blur tools', workspaceId: 'ws_9', content: 'Tools' }, workspaceEntries: new Map([['ws_9', 'art_ws_9']]) });
  const both = { nodes: [...wsG.nodes, ...wf.nodes].map(n => ({ owner: null, ...n })), edges: [...wsG.edges, ...wf.edges] };
  const shaped = shapeFn(both, ['art_ws_9', 'wf1']);
  const ids = new Set(shaped.nodes.map(n => n.id));
  assert(shaped.links.some(l => ids.has(l.a) && ids.has(l.b) && [l.a, l.b].some(x => x.endsWith(':artifact:wf1')) && [l.a, l.b].some(x => x.endsWith(':artifact:art_ws_9'))),
    `the graph links the workflow to its workspace (links: ${JSON.stringify(shaped.links)})`);
  const byName = artifactGraph({ artifact: { id: 'wf2', type: 'workflow', title: 'Named', content: '# Named\nWorkspace: Blur Tools\n\n## 1. Go\n```sh\nls\n```' },
    workspaceEntries: new Map([['ws_9', 'art_ws_9']]), workspaceByName: new Map([['blur tools', 'ws_9']]) });
  assert(byName.edges.some(e => e.relation === 'runs_in' && e.target.endsWith(':artifact:art_ws_9')), 'a workflow that names its workspace links too');
  // Snapshot rendering: the drawn snapshot + its transform lands every point
  // exactly where the live camera puts it (React Native scales around the centre).
  const { relativeTransform, snapshotGeometry, placeLabels, screenRadius } = await import('../../src/features/notebook/graphSnapshot.js');
  const geoArea = { mx: 180, my: 280, w3: 720, h3: 1120 };
  for (const [cam, snapCam] of [[{ k: 2.5, ox: -400, oy: 120 }, { k: 0.8, ox: 30, oy: -60 }], [{ k: 0.3, ox: 90, oy: 40 }, { k: 1.7, ox: -500, oy: -900 }]]) {
    const t = relativeTransform(cam, snapCam, geoArea);
    for (const wp of [{ x: 0, y: 0 }, { x: 1234, y: 567 }, { x: 2000, y: 80 }]) {
      const L = { x: snapCam.ox + snapCam.k * wp.x + geoArea.mx, y: snapCam.oy + snapCam.k * wp.y + geoArea.my };
      const cx = geoArea.w3 / 2; const cy = geoArea.h3 / 2;
      const sx = -geoArea.mx + t.tx + cx + t.scale * (L.x - cx); const sy = -geoArea.my + t.ty + cy + t.scale * (L.y - cy);
      assert(Math.abs(sx - (cam.ox + cam.k * wp.x)) < 1e-6 && Math.abs(sy - (cam.oy + cam.k * wp.y)) < 1e-6, 'snapshot + transform = live camera');
    }
  }
  // Culling, fixed on-screen sizes, labels that never overlap.
  const bigN = 600; const bigNodes = [...Array(bigN)].map((_, i) => ({ id: `b${i}`, type: i % 3 ? 'term' : 'artifact', title: `Node number ${i}` }));
  const bigPos = new Map(bigNodes.map((n, i) => [n.id, { x: (i % 30) * 80, y: Math.floor(i / 30) * 80 }]));
  const bigDrawn = { nodes: bigNodes, links: [], pos: bigPos, degree: new Map(bigNodes.map((n, i) => [n.id, i % 7])), neighbors: new Map(), byId: new Map(bigNodes.map(n => [n.id, n])) };
  const view = snapshotGeometry(bigDrawn, { k: 2, ox: -200, oy: -200 }, { w: 360, h: 560, mx: 180, my: 280, colorOf: () => '#fff' });
  assert(view.drawnNodes < bigN / 3, `only the visible region is drawn (${view.drawnNodes} of ${bigN})`);
  assert(view.labels.length > 0 && view.labels.length <= 40);
  const boxes = view.labels.map(l => ({ x0: l.x, x1: l.x + Math.min(220, 7 * l.text.length + 6), y0: l.y - 8, y1: l.y + 8 }));
  assert(boxes.every((a, i) => boxes.every((b, j) => i === j || a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0)), 'labels never overlap');
  assert(screenRadius(bigDrawn, bigNodes[0]) <= 13, 'dots keep a fixed on-screen size at any zoom');
  assert.equal(placeLabels([{ x: 0, y: 0, text: 'a' }, { x: 2, y: 1, text: 'b' }, { x: 2, y: 1, text: 'c', force: true }]).length, 2, 'collisions dropped, forced label kept');
  const batch = await proseTermsBatch(termIn.slice(0, 2));
  assert.deepEqual(batch[0], proseTerms(termIn[0][0], { keywords: termIn[0][1] }), 'the batch (JS fallback in Node) gives the same terms');
  assert(hit.nodes.some(n => /atacama desert/i.test(n.title)), '— with the shared topic');
  assert(hit.neighbors instanceof Map && hit.degree instanceof Map, '— and neighbours/degrees for focusing');
  const changed = [...arts, { id: 'c3', type: 'report', title: 'New', content: 'x', createdAt: '2026-01-03' }];
  assert.equal(g.cachedNotebookGraph(changed, ['c1', 'c2', 'c3']), null, 'a changed Notebook is rebuilt, not served stale');
  console.log('  ✓ graph cache: warmed in the background, instant on open, rebuilt when the Notebook changes');
}

console.log('\nALL MAP TESTS PASSED');
