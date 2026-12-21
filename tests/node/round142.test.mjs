/**
 * Round 142 — the long run goes on (18 Dec): the web app opens without a connection. Its service worker
 * (public/vxfs-sw.js, until now only the Library's file URLs) keeps the app's own files: content-named
 * ones from the keep at once, the page and plain-named ones network first (the kept copy only offline);
 * a new bundle in the page (an update) keeps that version's files and lets the old ones go.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');
const ORIGIN = 'https://app.example';

function world(files) {
  const store = new Map();
  const key = (r) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname + (new URL(typeof r === 'string' ? r : r.url, ORIGIN).search);
  const cache = {
    match: async (r) => (store.has(key(r)) ? store.get(key(r)).clone() : undefined),
    put: async (r, res) => { store.set(key(r), res); },
    keys: async () => [...store.keys()].map((k) => ({ url: ORIGIN + k })),
    delete: async (r) => store.delete(key(r.url ? r.url : r)),
  };
  const net = { online: true, asked: [] };
  const mk = (body, path) => { const r = new Response(body, { status: 200 }); Object.defineProperty(r, 'type', { value: 'basic' }); Object.defineProperty(r, 'url', { value: ORIGIN + path }); return r; };
  const fetchFn = async (r) => {
    const path = new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname;
    net.asked.push(path);
    if (!net.online) throw new TypeError('Failed to fetch');
    const body = files[path] ?? (path.includes('.') ? null : files['/']);
    if (body == null) return new Response('no', { status: 404 });
    return mk(body, path);
  };
  const handlers = {};
  const self = { location: { origin: ORIGIN }, addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => [], get: async () => null } };
  // Round 190: the keep is vx-shell-2 now — every older one goes (all of them are noted).
  const caches = { open: async () => cache, keys: async () => ['vx-shell-0', 'vx-shell-1'], delete: async (k) => { (caches.droppedAll ||= []).push(k); caches.dropped = k; } };
  new Function('self', 'caches', 'fetch', 'Request', 'Response', 'indexedDB', src('public/vxfs-sw.js'))(self, caches, fetchFn, Request, Response, null);
  const fire = async (type, data = {}) => {
    const waits = []; let answer;
    const e = { ...data, waitUntil: (p) => waits.push(p), respondWith: (p) => { answer = p; } };
    handlers[type](e);
    const res = answer ? await answer.catch((err) => err) : undefined;
    await Promise.all(waits); await Promise.all(waits); // waits started inside waits
    return res;
  };
  const get = (path, mode = 'cors') => fire('fetch', { request: { url: ORIGIN + path, method: 'GET', mode, headers: new Headers() }, clientId: '' });
  return { store, net, fire, get, caches };
}

const page = (bundle) => `<html><head><script src="/locales/preload.js"></script><link rel="preload" href="/canvaskit.wasm"></head><body><script src="/_expo/static/js/web/${bundle}" defer></script></body></html>`;
const H1 = 'index-' + 'a'.repeat(32) + '.js', H2 = 'index-' + 'b'.repeat(32) + '.js', CHUNK = 'index-' + 'c'.repeat(32) + '.js', WORKER = 'worker-' + 'd'.repeat(32) + '.js';
const WASM = '/assets/node_modules/expo-sqlite/web/wa-sqlite/wa-sqlite.' + 'e'.repeat(32) + '.wasm';
const SOUND = '/assets/assets/sounds/call_ring.' + 'f'.repeat(32) + '.mp3';
const files = {
  '/': page(H1),
  [`/_expo/static/js/web/${H1}`]: `x("/_expo/static/js/web/${CHUNK}");w("/_expo/static/js/web/${WORKER}");s("${SOUND}");l("/locales/ru.0123456789ab.json")`,
  [`/_expo/static/js/web/${H2}`]: `x("/_expo/static/js/web/${CHUNK}");w("/_expo/static/js/web/${WORKER}");l("/locales/ru.ba9876543210.json")`,
  [`/_expo/static/js/web/${CHUNK}`]: 'chunk', [`/_expo/static/js/web/${WORKER}`]: `wasm("${WASM}")`, [WASM]: 'wasm', [SOUND]: 'mp3',
  '/canvaskit.wasm': 'ck', '/locales/preload.js': 'pre', '/locales/ru.0123456789ab.json': '{"a":1}', '/locales/ru.ba9876543210.json': '{"a":2}',
};

{
  const w = world(files);
  await w.fire('install');
  const kept = [...w.store.keys()].sort();
  for (const p of ['/', '/canvaskit.wasm', '/locales/preload.js', `/_expo/static/js/web/${H1}`, `/_expo/static/js/web/${CHUNK}`, `/_expo/static/js/web/${WORKER}`, WASM, SOUND]) assert.ok(kept.includes(p), `kept on install: ${p}`);
  assert.ok(!kept.includes('/locales/ru.0123456789ab.json'), 'a language is kept only when it is used');
  await w.fire('activate');
  assert.ok(w.caches.droppedAll.includes('vx-shell-0'), 'an older keep goes');
  ok('installing keeps the page and everything its version uses: bundle, chunks, the database worker and its wasm, sounds (not every language)');

  // Online: the page and plain files come from the network (an update is never held back) …
  w.net.asked = [];
  let res = await w.get('/rooms/abc', 'navigate');
  assert.equal(await res.text(), page(H1)); assert.deepEqual(w.net.asked, ['/rooms/abc']);
  // … content-named files from the keep, without asking.
  w.net.asked = [];
  res = await w.get(`/_expo/static/js/web/${H1}`);
  assert.match(await res.text(), /worker-d+\.js/); assert.deepEqual(w.net.asked, [], 'a content-named file is answered from the keep');
  res = await w.get('/locales/ru.0123456789ab.json');
  assert.equal(await res.text(), '{"a":1}'); assert.ok(w.store.has('/locales/ru.0123456789ab.json'), 'the language, once used, is kept');

  // Offline: any app address opens the kept page; plain files from the keep.
  w.net.online = false;
  res = await w.get('/rooms/xyz', 'navigate');
  assert.equal(await res.text(), page(H1), 'a room address opens with no connection');
  assert.equal(await (await w.get('/canvaskit.wasm')).text(), 'ck');
  ok('online the page is always fresh and content-named files come from the keep; offline any app address opens from it');

  // An update: the page names a new bundle → that version is kept, the old bundle, sound and language go.
  w.net.online = true;
  files['/'] = page(H2);
  await w.get('/', 'navigate');
  const after = [...w.store.keys()];
  assert.ok(after.includes(`/_expo/static/js/web/${H2}`));
  assert.ok(!after.includes(`/_expo/static/js/web/${H1}`), 'the old bundle is let go');
  assert.ok(!after.includes(SOUND), 'a file the new version no longer names is let go');
  assert.ok(!after.includes('/locales/ru.0123456789ab.json'), 'the old language file is let go');
  assert.ok(after.includes(`/_expo/static/js/web/${CHUNK}`) && after.includes(WASM), 'what the new version still uses stays');
  ok('an update (a new bundle in the page) keeps the new version and lets the old files go — the keep does not grow');

  // Never kept: other sites, other methods, ranges, queries, the Library's files, sign-in pages.
  w.net.asked = [];
  const none = [
    { url: 'https://cloud.example/v1/x', method: 'GET', mode: 'cors', headers: new Headers() },
    { url: ORIGIN + '/v1/rooms', method: 'GET', mode: 'cors', headers: new Headers() },
    { url: ORIGIN + `/_expo/static/js/web/${H2}`, method: 'POST', mode: 'cors', headers: new Headers() },
    { url: ORIGIN + '/canvaskit.wasm', method: 'GET', mode: 'cors', headers: new Headers({ range: 'bytes=0-9' }) },
    { url: ORIGIN + '/canvaskit.wasm?x=1', method: 'GET', mode: 'cors', headers: new Headers() },
    { url: ORIGIN + '/sso.html', method: 'GET', mode: 'navigate', headers: new Headers() },
  ];
  const n0 = w.store.size;
  for (const request of none) assert.equal(await w.fire('fetch', { request, clientId: '' }), undefined, `left to the browser: ${request.url}`);
  assert.equal(w.store.size, n0);
  ok('only this site\'s own app files are kept — never other sites, API calls, POSTs, ranges, queries or the sign-in page');
}

{
  // A broken read of the bundle lets nothing go on a guess.
  const w = world({ ...files, '/': page(H1) });
  await w.fire('install');
  const n = w.store.size;
  delete files[`/_expo/static/js/web/${H2}`];
  files['/'] = page(H2);
  await w.get('/', 'navigate');
  assert.ok(w.store.has(`/_expo/static/js/web/${H1}`) && w.store.size >= n, 'nothing let go when the new bundle could not be read');
  ok('when the new version cannot be read whole, nothing is let go');
}

{
  const f = src('src/platform/web/file-system.js');
  assert.match(f, /performance\.getEntriesByType\('resource'\)/);
  assert.match(f, /u\.origin === location\.origin && !u\.search/);
  assert.match(f, /postMessage\(\{ type: 'vx-keep'/);
  const sw = src('public/vxfs-sw.js');
  assert.match(sw, /if \(e\.data\?\.type === 'vx-keep' && Array\.isArray\(e\.data\.paths\)\)/);
  assert.match(sw, /typeof p !== 'string' \|\| !\(HASHED\.test\(p\) \|\| PLAIN\.test\(p\)\)/, 'only app file names are taken from the page');
  ok('the first visit tells the worker what it loaded before the worker was there (fonts) — only app file names are taken');
}
