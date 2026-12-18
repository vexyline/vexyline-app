/**
 * Round 30 C1–C5: the coding system — data shapes (so entries are inserted,
 * not files rewritten), project context cards (the assistant's own notes,
 * by id), plan steps that name their context and how they are checked, and
 * "done" that says verified or not tested.
 */
import assert from 'node:assert/strict';
import { fileShapes, describeShape } from '../../src/services/map/shape.js';
import { parseCard, writeCard, readCard, listCards, cardPath, CARD_MAX } from '../../src/services/context/projectCards.js';
import { planStep, taskContextText } from '../../src/services/context/injectors/continuation.js';

const ok = (m) => console.log('  ✓', m);

// ── data shapes ──
{
  const js = [
    '// characters to practise',
    'export const CHARACTERS = [',
    "  { char: '你', pinyin: 'nǐ', meaning: \"you, it's\", strokes: [1, 2] },",
    "  { char: '好', pinyin: 'hǎo', meaning: 'good', strokes: [3] }, // a comment, with { braces }",
    "  { char: '我', pinyin: 'wǒ', meaning: 'I', strokes: [], note: `tpl ${1}` },",
    '];',
    'const tiny = { a: 1 };',
    'module.exports.LEVELS = 3;',
  ].join('\n');
  const [s] = fileShapes('src/data/characters.js', js);
  assert.equal(s.name, 'CHARACTERS'); assert.equal(s.kind, 'array'); assert.equal(s.count, 3);
  assert.deepEqual(s.keys, ['char', 'pinyin', 'meaning', 'strokes', 'note?']);
  assert.equal(s.firstLine, 3); assert.equal(s.lastLine, 5); assert.equal(s.endLine, 6);
  assert.match(describeShape(s), /add new items after line 5/);
  assert.equal(fileShapes('x.js', js).length, 1, 'a tiny object is not listed');
  const json = '{\n  "levels": [\n    { "id": 1, "name": "a" },\n    { "id": 2, "name": "b" },\n    { "id": 3 }\n  ]\n}';
  const [j] = fileShapes('levels.json', json);
  assert.equal(j.kind, 'object');
  const arr = fileShapes('list.json', '[\n {"a":1,"b":2},\n {"a":3,"b":4},\n {"a":5,"b":6}\n]')[0];
  assert.deepEqual([arr.count, arr.keys, arr.lastLine], [3, ['a', 'b'], 4]);
  ok('data shapes: lists with their item keys (? = some), first/last item lines — strings, comments and templates skipped');
}

// ── context cards ──
{
  const files = new Map();
  const write = async (ws, path, text) => { files.set(`${ws}|${path}`, text); return { changed: true }; };
  const read = async (ws, path) => files.get(`${ws}|${path}`) ?? null;
  const list = (ws) => [...files.keys()].filter(k => k.startsWith(`${ws}|`)).map(k => ({ path: k.split('|')[1] }));
  const r = await writeCard('ws1', { id: 'Data Model', title: 'Where data lives', kind: 'data', body: 'chars: src/data/characters.js · array of {char,pinyin,meaning,strokes}' }, { write });
  assert.equal(r.id, 'data-model'); assert.equal(r.path, '.vexyline/cards/data-model.md');
  assert.deepEqual(listCards('ws1', { list }), ['data-model']);
  const c = await readCard('ws1', 'card:data-model', { read });
  assert.equal(c.title, 'Where data lives'); assert.equal(c.kind, 'data'); assert.match(c.body, /characters\.js/);
  await assert.rejects(writeCard('ws1', { title: 'x', body: 'y'.repeat(CARD_MAX + 1) }, { write }), /at most/);
  await assert.rejects(writeCard('ws1', { title: 'x', body: '  ' }, { write }), /body/);
  assert.equal(parseCard('a', '# T\nkind: testing\nupdated: 2026-10-15T00:00:00Z\n\nbody here').body, 'body here');
  assert.equal(cardPath('card:Arch!'), '.vexyline/cards/arch.md');
  ok('context cards: saved in the workspace by id (.vexyline/cards/<id>.md), read back by card:<id>, bounded size');

  // A plan step names its context and its check; task_context loads them.
  const step = { ...planStep({ name: 'Add 20 characters', files: ['src/data/characters.js'], context: ['card:data-model', 'art_1', 'ref_9'], check: 'check_app + count = 23' }), seq: 0 };
  assert.deepEqual(step.context, ['card:data-model', 'art_1', 'ref_9']);
  assert.equal(step.check, 'check_app + count = 23');
  files.set('ws1|src/data/characters.js', 'export const CHARACTERS = [];');
  const text = await taskContextText({ workspaceId: 'ws1', constraints: [] }, step, { read, entryText: async id => (id === 'art_1' ? 'Stroke order notes (document)\nfirst stroke…' : null) });
  assert.match(text, /\[card:data-model\] Where data lives \(data\)/);
  assert.match(text, /\[art_1\] Stroke order notes/);
  assert.match(text, /\[ref_9\] a saved result: recall_ref/);
  assert.match(text, /Check it by: check_app \+ count = 23/);
  assert.match(text, /src\/data\/characters\.js · 1 lines/);
  ok('plan steps name their context (cards, entries, saved results) and their check; task_context loads exactly that');
}

// ── C6: the typed boundary of a drawn app's scene ──
{
  const { validateTree, formatDiagnostic } = await import('../../packages/vexy-canvas/src/validate.js');
  const { sceneProblems, smokeOk } = await import('../../src/services/apps/smoke.js');
  const { createEngine } = await import('../../packages/vexy-canvas/src/engine.js');
  // text: undefined crosses the bridge as a MISSING prop (undefined is dropped).
  const scene = { type: 'view', id: 'root', fill: '#fff', children: [
    { type: 'text', id: 'title', size: 20 },
    { type: 'text', text: 'ok', color: 42 },
    { type: 'sprite', id: 'hero', w: 'big' },
    { type: 'button', text: 'x' },
  ] };
  const ds = validateTree(scene);
  const by = (prop) => ds.find(d => d.property === prop);
  assert.equal(by('text').component, 'text#title'); assert.equal(by('text').path, 'view#root > text#title');
  assert.equal(by('text').received, 'undefined'); assert.match(by('text').expected, /string/);
  assert.equal(by('color').received, 'number 42');
  assert.ok(ds.some(d => d.property === 'w' && d.component === 'sprite#hero'));
  assert.ok(ds.some(d => d.property === 'src' && d.component === 'sprite#hero'));
  assert.ok(ds.some(d => d.property === 'type' && d.received === '"button"'));
  const txt = formatDiagnostic(by('text'), { engine: 'canvas', contract: 'vexy-canvas 1' });
  for (const k of ['Engine:', 'Component: text#title', 'Property: text', 'Received: undefined', 'Expected:', 'Suggested fix:']) assert.ok(txt.includes(k), k);
  assert.deepEqual(validateTree({ type: 'view', children: [{ type: 'text', text: 'Hi', size: 18, color: '#111' }] }), []);
  // The engine keeps drawing, and reports.
  const eng = createEngine({ measureText: (t, st) => ({ width: String(t).length * st.size * 0.5, height: st.size }) });
  eng.setSize(300, 300);
  eng.render(scene);
  assert.ok(eng.problems.length >= 4);
  assert.ok(eng.frame(0).list.length > 0, 'the rest of the scene is still drawn');
  eng.patch([{ id: 'title', text: 'Fixed' }]);
  assert.ok(!eng.problems.some(d => d.component === 'text#title'), 'a patch that fixes a node clears its problem');
  // check_app: scene problems mean NOT VERIFIED.
  const lines = sceneProblems(JSON.stringify(scene));
  assert.ok(lines[0].startsWith('view#root > text#title: text is undefined'));
  assert.equal(smokeOk({ ran: true, errors: [], scenes: 1, sceneProblems: lines }, 'canvas'), false);
  assert.equal(smokeOk({ ran: true, errors: [], scenes: 1, sceneProblems: [] }, 'canvas'), true);
  ok('typed scene boundary: each bad prop reported with component, path, received, expected, fix; drawing goes on; check_app fails on it');
}

// ── C7: README links between an app's .md pages ──
{
  const { resolveMdLink, readmePath } = await import('../../src/components/notebook/app/AppReadme.js');
  assert.equal(resolveMdLink('README.md', 'docs/guide.md'), 'docs/guide.md');
  assert.equal(resolveMdLink('docs/guide.md', './more.md#part'), 'docs/more.md');
  assert.equal(resolveMdLink('docs/guide.md', '../README.md'), 'README.md');
  assert.equal(resolveMdLink('README.md', '../../etc/x.md'), null, 'never outside the project');
  assert.equal(resolveMdLink('README.md', 'https://example.com/a.md'), null);
  assert.equal(resolveMdLink('README.md', 'entry:art_1'), null);
  assert.equal(resolveMdLink('README.md', 'image.png'), null);
  assert.equal(readmePath([{ path: 'src/a.js' }, { path: 'Readme.md' }]), 'Readme.md');
  ok('an app README\'s links to its other .md pages resolve inside the project (and never outside it)');
}

// ── round 31 L2: a drawn app's text reaches Skia with a font family ──
{
  const { fontQuery, measureText, drawList } = await import('../../src/engine/skiaDraw.js');
  assert.equal(typeof fontQuery(15, 'bold', undefined).fontFamily, 'string');
  assert.equal(fontQuery(15, 'heavy').fontWeight, 'normal');
  assert.equal(fontQuery(15, 600).fontWeight, '600');
  assert.equal(fontQuery(NaN).fontSize, 15);
  assert.ok(measureText('Hi', { size: 20 }).width > 0, 'measuring text without a family works (it threw on phones)');
  globalThis.__skiaRecord = [];
  drawList([{ op: 'text', x: 1, y: 2, text: 'Score: 3', size: 18, color: '#fff' }], 100, 100);
  assert.ok(globalThis.__skiaRecord.some(c => c[0] === 'drawText' && c[1] === 'Score: 3'));
  globalThis.__skiaRecord = null;
  ok('drawn apps: fonts are always asked for with a family, a known weight and a sane size (the "value is undefined, expected string" crash)');
}

// ── round 32 A2 / A3: "Writing …" at the START; a cut write keeps what arrived ──
{
  const { partialString, salvageWrite } = await import('../../src/services/context/partialArgs.js');
  assert.deepEqual(partialString('{"path":"src/a.js","content":"x\\ny', 'path'), { value: 'src/a.js', complete: true });
  assert.deepEqual(partialString('{"path":"src/a', 'path'), { value: 'src/a', complete: false });
  assert.equal(partialString('{"content":"a\\"b\\u00e9', 'content').value, 'a"bé');
  const body = Array.from({ length: 40 }, (_, i) => `line ${i} of the file`).join('\n');
  const raw = JSON.stringify({ workspace_id: 'ws1', path: 'src/big.js', content: body }).slice(0, -30);   // cut before the end
  const kept = salvageWrite(raw);
  assert.equal(kept.path, 'src/big.js'); assert.equal(kept.workspaceId, 'ws1'); assert.ok(kept.content.endsWith('\n'));
  assert.ok(body.startsWith(kept.content) && kept.content.length > 500);
  assert.equal(salvageWrite('{"path":"a.js","content":"tiny'), null, 'too little to keep');

  const { runAgent } = await import('../../src/services/context/agent.js');
  const writes = []; const activity = [];
  const tool = { name: 'write_file', description: 'w', parameters: { type: 'object' }, activity: (a) => `Writing ${a?.path || 'a file'}`, run: async (a) => { writes.push(a); return `Wrote ${a.path}`; } };
  let round = 0; let told = '';
  const provider = {
    async generate({ messages }, { onToolDelta }) {
      round += 1;
      if (round === 1) {
        onToolDelta?.(0, 'write_file', '{"workspace_id":"ws1","path":"src/b');
        assert.equal(activity.length, 0, 'not before the path is whole');
        onToolDelta?.(0, 'write_file', '{"workspace_id":"ws1","path":"src/big.js","content":"line');
        assert.equal(activity.at(-1), 'Writing src/big.js', 'shown as the write starts');
        return { toolCalls: [{ id: 'w1', name: 'write_file', args: { __cut: true, __chars: raw.length, __raw: raw } }], text: '', stopReason: 'length', usage: {} };
      }
      told = messages.filter(m => m.role === 'tool').map(m => m.content).join('\n');
      return { text: 'ok', toolCalls: [], usage: {} };
    },
  };
  const out = await runAgent({ provider, messages: [{ role: 'user', content: 'write it' }], tools: [tool], maxTokens: 100, onActivity: (a) => activity.push(a) });
  assert.equal(out.text, 'ok');
  assert.equal(round, 2, 'no second attempt at the whole file');
  assert.equal(writes.length, 1); assert.equal(writes[0].content, kept.content); assert.equal(writes[0].workspace_id, 'ws1');
  assert.match(told, /WAS CUT/); assert.match(told, /append: true/);
  ok('tool steps show when a call starts streaming; a write_file cut by the length limit keeps its whole lines and the model continues with append');
}

// ── App icons: check_app measures the drawing; skill branches ─────────────
{
  const { iconProblem, checkApp } = await import('../../src/services/apps/inspect.js');
  assert.match(iconProblem('<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/></svg>'), /covers only 25%/);
  assert.equal(iconProblem('<svg viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>'), null);
  assert.match(iconProblem('<svg><path d="M2 2"/></svg>'), /no viewBox/);
  const c = checkApp({ 'index.html': '<html><body></body></html>', 'icon.svg': '<svg viewBox="0 0 24 24"><rect x="10" y="10" width="4" height="4"/></svg>' });
  assert(c.problems.some(p => p.startsWith('icon.svg: the drawing covers only')));
  const { allSkills, branchesOf, findSkill } = await import('../../src/services/skills/guides.js');
  const apps = findSkill('Building apps');
  const parts = branchesOf(apps, allSkills()).map(s => s.title);
  assert(parts.includes('App sound') && parts.includes('App networking'));
  assert.equal(findSkill('App sound').parent, 'Building apps');
  ok('check_app says when icon.svg is drawn too small; Building apps has its parts (App sound, App networking)');
}

// ── grep over a workspace ──────────────────────────────────────────────────
{
  const { grepWorkspace, grepText, globToRegex } = await import('../../src/services/workspace/grep.js');
  const files = { 'src/a.js': 'import x from "y";\nexport function play() {\n  return 1;\n}\n', 'src/b.ts': 'const play = 2;\n', 'img.png': 'PNG', 'README.md': 'How to play' };
  const list = () => Object.keys(files).map(p => ({ path: p, size: files[p].length }));
  const read = async (_, p) => files[p];
  const r = await grepWorkspace('w', { pattern: 'play', glob: 'src/**/*.{js,ts}', context: 1, read, list });
  assert.equal(r.hits.length, 2);
  assert.deepEqual(r.hits.map(h => `${h.path}:${h.line}`), ['src/a.js:2', 'src/b.ts:1']);
  assert.match(grepText(r, { pattern: 'play' }), /> 2 {2}export function play/);
  assert(globToRegex('*.md').test('docs/x.md') && !globToRegex('src/').test('lib/src/a'));
  assert.match((await grepWorkspace('w', { pattern: '(', read, list })).error, /Bad pattern/);
  ok('grep: regex over workspace files, globbed, with numbered context lines');
}

console.log('\nALL CODING TESTS PASSED');
