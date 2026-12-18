/**
 * The code index and the code graph built from it.
 *
 *  1. The JS port matches the Rust core byte for byte on the shared
 *     fixtures (rust/vexyline-core/tests/conformance.rs checks the other side).
 *  2. A multi-file, multi-language project: calls resolve across files
 *     through imports, re-exports and namespaces; code_context returns one
 *     symbol's source, its resolved dependencies and its callers; an edit
 *     reports which callers it may affect; a rename leaves an honest
 *     "unresolved import" instead of a guess.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { indexCodeJs, indexCode } from '../../src/services/core/codeIndex/index.js';
import { buildProjectMap } from '../../src/services/map/builders/project.js';
import { saveMap, open } from '../../src/db/maps.js';
import { writeFile } from '../../src/services/workspace/storage.js';
import { configureAppState } from '../../src/services/appState.js';
import mapsInjector from '../../src/services/context/injectors/maps.js';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();   // npm scripts run from the repo root (this file is bundled into .out/)
configureAppState({ getState: () => ({ notebook: { artifacts: [] }, rooms: { rooms: [] }, contacts: { contacts: [] }, connections: { connections: [] } }), dispatch: () => {} });

// ── 1. Conformance with the Rust core ────────────────────────────────────────
{
  const dir = path.join(root, 'tests/fixtures/code-index');
  const names = fs.readdirSync(dir).filter(f => !f.endsWith('.json'));
  assert(names.length >= 4);
  for (const name of names) {
    const rel = `tests/fixtures/code-index/${name}`;
    const expected = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
    const got = indexCodeJs(rel, fs.readFileSync(path.join(dir, name), 'utf8'));
    assert.deepEqual(got, expected, `${name}: the JS port must match the Rust core (npm run rust:fixtures regenerates)`);
  }
  const viaDispatcher = await indexCode('x.ts', 'export const a = 1;');
  assert.equal(viaDispatcher.engine, 'js', 'no native module in Node: the JS port answers');
  assert.equal(indexCodeJs('notes.txt', 'hello').language, 'unknown');
  ok(`JS port ≡ Rust core on ${names.length} fixtures (JSX text, templates, regex, TS types, CommonJS, Python indentation, Rust impls/use trees, UTF-8 offsets)`);
}

// ── 2. A project, mapped and navigated ───────────────────────────────────────
const files = [
  { path: 'package.json', text: JSON.stringify({ name: 'shop', scripts: { test: 'node t.js' } }) },
  { path: 'src/api/client.js', text: "/** HTTP client. */\nexport async function request(url) {\n  return fetch(url);\n}\nexport function fetchUser(id) {\n  return request(`/users/${id}`);\n}\n" },
  { path: 'src/api/index.js', text: "export * from './client';\nexport { default as Cache } from './cache';\n" },
  { path: 'src/api/cache.js', text: "export default class Cache {\n  get(k) { return this.read(k); }\n  read(k) { return k; }\n}\n" },
  { path: 'src/store.js', text: "import * as api from './api/client';\nimport { Cache } from './api';\n\nconst cache = new Cache();\n\nexport class Store {\n  async load(id) {\n    const user = await api.fetchUser(id);\n    return this.keep(user);\n  }\n  keep(x) { return cache.get(x); }\n}\n" },
  { path: 'src/App.jsx', text: "import React from 'react';\nimport { Store } from './store';\nimport { fetchUser } from './api';\n\nexport default function App() {\n  const store = new Store();\n  const go = () => fetchUser(1);\n  return <Screen onPress={go} store={store} />;\n}\nfunction Screen() { return null; }\n" },
  { path: 'py/shop/__init__.py', text: '' },
  { path: 'py/shop/db.py', text: 'def connect(url):\n    return url\n' },
  { path: 'py/shop/service.py', text: 'from .db import connect\n\nclass Service:\n    def run(self):\n        return connect("x")\n' },
  { path: 'crate/src/lib.rs', text: 'mod util;\nuse crate::util::check;\n\npub fn run() -> bool { check(1) }\n' },
  { path: 'crate/src/util.rs', text: '/// Checks a value.\npub fn check(v: u8) -> bool { v > 0 }\n' },
];
const built = buildProjectMap({ mapId: 'map_shop', workspaceId: 'ws_shop', name: 'shop', files });
files.forEach(f => writeFile('ws_shop', f.path, f.text));
await saveMap(built);
const tools = Object.fromEntries(mapsInjector.tools({ assistant: { id: 'eng' }, roomId: null, readChars: 9000 }).map(t => [t.name, t]));
const call = async (name, args) => { const r = await tools[name].run(args); return typeof r === 'string' ? r : r.content; };

{
  const load = await open('map_shop:sym:src/store.js#Store.load');
  assert.equal(load.node.type, 'method');
  assert.equal(load.node.lineFrom, 7); assert.equal(load.node.lineTo, 10);
  assert(load.outgoing.some(r => r.relation === 'calls' && r.node.id === 'map_shop:export:src/api/client.js#fetchUser'), 'namespace call api.fetchUser → the export of client.js');
  assert(load.outgoing.some(r => r.relation === 'calls' && r.node.id === 'map_shop:sym:src/store.js#Store.keep'), 'this.keep → the method');
  const cls = await open('map_shop:sym:src/store.js#Store');
  assert.deepEqual(cls.children.map(c => c.title).sort(), ['keep', 'load'], 'class contains its methods');
  ok('graph: methods inside classes, exact ranges, namespace and this-calls resolved');
}

{
  const ctxOut = await call('code_context', { name: 'Store.load' });
  assert.match(ctxOut, /^method Store\.load — src\/store\.js:7-10/);
  assert.match(ctxOut, /inside: class Store/);
  assert.match(ctxOut, /── source ──\n7\|   async load\(id\) \{\n8\|     const user = await api\.fetchUser\(id\);/);
  assert.match(ctxOut, /calls function fetchUser — src\/api\/client\.js:5-7 · export function fetchUser\(id\)/, 'resolved across files to the definition');
  assert.match(ctxOut, /calls method Store\.keep — src\/store\.js:11/);
  assert(!/request\(url\)/.test(ctxOut.split('── depends on ──')[0]), 'other functions\' bodies are not included');

  const fu = await call('code_context', { name: 'fetchUser' });
  assert.match(fu, /calls function request — src\/api\/client\.js:2-4/);
  assert.match(fu, /── used by \(\d+\) ──[\s\S]*method Store\.load/);
  assert.match(fu, /function App\.go — src\/App\.jsx:7/, 'a caller through the `export *` barrel is found');

  const cache = await call('code_context', { node: 'map_shop:sym:src/api/cache.js#Cache' });
  assert.match(cache, /── contains ──\nmethod Cache\.get[\s\S]*method Cache\.read/);
  assert.match(cache, /referenced in variable cache — src\/store\.js:4|called in variable cache — src\/store\.js:4/, 'default export re-exported under another name, then instantiated');

  const py = await call('code_context', { name: 'Service.run' });
  assert.match(py, /calls function connect — py\/shop\/db\.py:1-2 · def connect\(url\)/);
  const rs = await call('code_context', { name: 'run', path: 'crate/src/lib.rs' });
  assert.match(rs, /calls function check — crate\/src\/util\.rs:2 · pub fn check\(v: u8\) -> bool/);
  assert.match(await call('code_context', { name: 'run' }), /defined in 2 places — pass node/);
  ok('code_context: one symbol\'s source + resolved dependencies (barrels, default re-exports, Python packages, Rust modules) + callers');
}

{
  const res = await call('edit_file', { map: 'map_shop', path: 'src/api/client.js', edits: [
    { from_line: 5, expect: 'export function fetchUser(id) {', replace: 'export function fetchUser(id, opts) {' },
  ] });
  assert.match(res, /Check these callers if a signature or behaviour changed:\nfunction fetchUser is used by: .*Store\.load \(src\/store\.js:7\)/);
  assert.match(res, /App\.go \(src\/App\.jsx:7\)/);

  await call('edit_file', { map: 'map_shop', path: 'src/api/client.js', edits: [
    { from_line: 5, expect: 'export function fetchUser(id, opts) {', replace: 'export function loadUser(id, opts) {' },
  ] });
  const after = await call('code_context', { name: 'Store.load' });
  assert.match(after, /── unresolved imports ──\nfetchUser: src\/api\/client\.js has no export "fetchUser" \(renamed or removed\?\)/);
  ok('edit_file names the callers an edit may break; a rename leaves an explicit unresolved import, not a guess');
}

// ── 3. Workspaces without a map (created by an assistant, or mapped by an older indexer)
{
  const { ensureProjectMap, isCurrentProjectMap } = await import('../../src/services/map/index.js');
  const { listMaps } = await import('../../src/db/maps.js');
  writeFile('ws_plain', 'app/main.py', 'from .util import helper\n\ndef run():\n    return helper()\n');
  writeFile('ws_plain', 'app/util.py', 'def helper():\n    return 1\n');
  writeFile('ws_plain', 'app/__init__.py', '');
  configureAppState({ getState: () => ({ notebook: { artifacts: [{ id: 'art_ws_plain', type: 'workspace', workspaceId: 'ws_plain', title: 'Plain' }] }, rooms: { rooms: [] }, contacts: { contacts: [] }, connections: { connections: [] } }), dispatch: () => {} });
  const plainTools = Object.fromEntries(mapsInjector.tools({ assistant: { id: 'eng' }, roomId: null, readChars: 9000, continuation: { workspaceId: 'ws_plain' } }).map(t => [t.name, t]));
  const read = await plainTools.read_file.run({ path: 'app/main.py' });
  const readText = typeof read === 'string' ? read : read.content;
  assert(!/No project is mapped/.test(readText), 'no stale "upload a .zip" message');
  assert.match(readText, /def run\(\):/, 'the workspace is mapped on first use and the file is read');
  const [m] = await listMaps({ kind: 'project', scopeId: 'ws_plain' });
  assert(isCurrentProjectMap(m));
  const cc = await plainTools.code_context.run({ name: 'run' });
  assert.match(typeof cc === 'string' ? cc : cc.content, /calls function helper — app\/util\.py:1-2/);

  // A map from an older indexer is rebuilt on demand.
  await saveMap({ map: { ...m, meta: { ...m.meta, indexContract: 1 } }, nodes: [], edges: [] });
  const again = await ensureProjectMap({ id: 'ws_plain', name: 'Plain' });
  assert(isCurrentProjectMap(again));
  ok('a workspace with no map (or an old one) is mapped on first use: read_file and code_context just work');
}

console.log('\nALL CODE INDEX TESTS PASSED');
