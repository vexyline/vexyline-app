/*
 * VEXYLINE WEB FILES (round 65): answers https://<site>/__vxfs/<path> with the file the app keeps in
 * IndexedDB ('vexyline-files' / 'files'), so pictures, videos and recordings load by URL like on the
 * phone. A file written a moment ago may not be in IndexedDB yet: then the page that wrote it is
 * asked (it has every file in memory). Ranges are answered for <video>/<audio> seeking.
 */
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', svg: 'image/svg+xml',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4a: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
  wasm: 'application/wasm', pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8', json: 'application/json', html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript' };

/*
 * Round 142 — THE APP OPENS WITHOUT A CONNECTION, and a second visit starts from disk: this worker also
 * keeps the app's own files (only this site's, only plain GETs — never anything with an account in it).
 *  - files named by their content (/_expo/static/…, /assets/…<md5>.…, /locales/<code>.<hash>.json) are
 *    answered from the keep at once;
 *  - the page itself and the files that keep their name (canvaskit.wasm, fonts, preload.js) are asked
 *    for from the network first, as before (the browser's own cache still applies), and the kept copy
 *    is used only when there is no connection — so an update is never held back by the keep;
 *  - when the worker starts, and whenever the page names a new bundle (an update), everything that
 *    version uses is kept (its chunks, the database's worker and wasm, icons, sounds: ~3 MB beside the
 *    bundle — languages only when used) and whatever no longer belongs to it is let go.
 * Opening a room address with no connection gives the kept page; the app works on what it has.
 */
// Round 190: a new keep — the old one could hold the app's PAGE under a script's name (below).
const SHELL = 'vx-shell-2';
const HASHED = /^\/(?:_expo\/static\/.+-[0-9a-f]{16,}\.\w+|assets\/.+\.[0-9a-f]{32}\.\w+|locales\/[a-z-]+\.[0-9a-f]{12}\.json)$/;
const PLAIN = /^\/(?:canvaskit\.wasm|locales\/preload\.js|fonts\/[\w.-]+\.ttf|favicon\.ico)$/;
const LOCALE = /^\/locales\/[a-z-]+\.[0-9a-f]{12}\.json$/;
const SCRIPT = /^\/_expo\/static\/js\/.+\.js$/;

function shellKind(request) {
  if (request.method !== 'GET' || request.headers.get('range')) return null;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__vxfs/')) return null;
  // The app's own addresses (/, /rooms/…) — not its other pages (sign-in, call window: never kept).
  if (request.mode === 'navigate') return /\.\w+$/.test(url.pathname) ? null : 'page';
  if (url.search) return null;
  if (HASHED.test(url.pathname)) return 'hashed';
  if (PLAIN.test(url.pathname)) return 'plain';
  return null;
}

/** Only a whole, plain answer from this site is kept. */
const keepable = (res) => !!res && res.ok && res.status === 200 && res.type === 'basic' && !res.redirected;

/*
 * Round 190 — A FILE THAT IS NOT THERE IS NOT THE PAGE. The server answers a missing file with the app's
 * page (so /rooms/… addresses work), and the browser kept that page under the file's name for a year (its
 * name says it never changes). A tab still open on the version before asked for a screen of that version:
 * it got the page instead, and the call screen spun. A file (never the page itself) that comes back as a
 * page is asked for once more past the browser's cache, and if it is still the page, it is a 404 — the
 * screen says what happened and offers Reload.
 */
const isPage = (res) => /^text\/html\b/i.test(res?.headers?.get('content-type') || '');
const notThere = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
/** A file from the network, with an answer in time (a hung request left the screen spinning for good). */
const FETCH_MS = 30000;
function fetchInTime(request, init) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), FETCH_MS) : null;
  return fetch(request, { ...(init || {}), ...(ctl ? { signal: ctl.signal } : {}) }).finally(() => clearTimeout(timer));
}
async function fileFromNetwork(request) {
  let res = await fetchInTime(request);
  if (isPage(res)) res = await fetchInTime(request, { cache: 'reload' });
  return isPage(res) ? notThere() : res;
}

/** The bundle(s) a page starts. */
const bundlesOf = (html) => [...html.matchAll(/<script[^>]+src="(\/_expo\/static\/js\/[^"?#]+\.js)"/g)].map((m) => m[1]).sort().join(' ');

/** Keeps what the version this page starts uses, and lets go of what it does not. */
async function keepVersion(cache, html) {
  const want = new Set();
  const scripts = [];
  let whole = true;
  const take = (p) => { if (!HASHED.test(p) && !PLAIN.test(p)) return; if (!want.has(p) && SCRIPT.test(p)) scripts.push(p); want.add(p); };
  for (const m of html.matchAll(/(?:src|href)="(\/[^"?#]+)"/g)) take(m[1]);
  // The bundle names its chunks, the database's worker, icons, sounds and wasm; a chunk can name more.
  // Round 163: each screen is a file of its own on the web now (~55 files) — all of them are read.
  for (let i = 0; i < scripts.length && i < 120; i++) {
    let res = await cache.match(scripts[i]);
    if (!res) { res = await fetch(scripts[i]).catch(() => null); if (!keepable(res) || isPage(res)) { whole = false; continue; } await cache.put(scripts[i], res.clone()); }
    for (const m of (await res.text()).matchAll(/["'](\/(?:_expo|assets|locales)\/[^"'\s?#]+)["']/g)) take(m[1]);
  }
  for (const p of want) {
    if (LOCALE.test(p) || (await cache.match(p))) continue; // a language is kept when it is used
    try { const res = await fetch(p); if (keepable(res) && !isPage(res)) await cache.put(p, res); } catch { /* kept on its next use */ }
  }
  if (!whole) return; // not all of it could be read: nothing is let go on a guess
  for (const old of await cache.keys()) {
    const p = new URL(old.url).pathname;
    if (HASHED.test(p) && !want.has(p)) await cache.delete(old);
  }
}

/** The page is kept under one key: any app address opens it when there is no connection. When it names
 *  a different bundle than the kept one, the app was updated: its files are kept, the old ones go. */
async function keepPage(res) {
  const cache = await caches.open(SHELL);
  const before = await cache.match('/');
  const html = await res.clone().text();
  await cache.put('/', res);
  if (!before || bundlesOf(await before.text()) !== bundlesOf(html)) await keepVersion(cache, html);
}

async function answer(event, kind) {
  const { request } = event;
  const cache = await caches.open(SHELL);
  if (kind === 'hashed') {
    const hit = await cache.match(request);
    if (hit && !isPage(hit)) return hit;
    if (hit) await cache.delete(request);
    const res = await fileFromNetwork(request);
    if (keepable(res)) event.waitUntil(cache.put(request, res.clone()).catch(() => {}));
    return res;
  }
  try {
    const res = kind === 'page' ? await fetch(request) : await fileFromNetwork(request);
    if (keepable(res)) event.waitUntil((kind === 'page' ? keepPage(res.clone()) : cache.put(request, res.clone())).catch(() => {}));
    return res;
  } catch (err) {
    const hit = await cache.match(kind === 'page' ? '/' : request);
    if (hit) return hit;
    throw err;
  }
}

/** The page names what it loaded once it has drawn (src/platform/web/file-system.js): the files its
 *  first visit fetched before this worker was there (fonts, for one). */
async function keepLoaded(paths) {
  const cache = await caches.open(SHELL);
  for (const p of paths.slice(0, 200)) {
    if (typeof p !== 'string' || !(HASHED.test(p) || PLAIN.test(p)) || (await cache.match(p))) continue;
    try { const res = await fetch(p); if (keepable(res) && !isPage(res)) await cache.put(p, res); } catch { /* kept on its next use */ }
  }
}
self.addEventListener('message', (e) => {
  if (e.data?.type === 'vx-keep' && Array.isArray(e.data.paths)) e.waitUntil(keepLoaded(e.data.paths).catch(() => {}));
  // Round 194: a page that loaded without this worker (a hard reload) asks to be taken now.
  if (e.data?.type === 'vx-claim') e.waitUntil(self.clients.claim().catch(() => {}));
});

// On install the page and its version are kept at once (mostly from the browser's cache: the page that
// installs this has just loaded them) — so even the next visit can be without a connection.
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(fetch('/').then((res) => (keepable(res) ? keepPage(res) : null)).catch(() => {}));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('vx-shell-') && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));

function fromDb(path) {
  return new Promise((resolve) => {
    const r = indexedDB.open('vexyline-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onerror = () => resolve(null);
    r.onsuccess = () => {
      try {
        const g = r.result.transaction('files', 'readonly').objectStore('files').get(path);
        g.onsuccess = () => resolve(g.result ? g.result.data : null);
        g.onerror = () => resolve(null);
      } catch { resolve(null); }
    };
  });
}

async function fromPage(path, clientId) {
  const list = clientId ? [await self.clients.get(clientId)].filter(Boolean) : await self.clients.matchAll({ type: 'window' });
  for (const c of list.concat(await self.clients.matchAll({ type: 'window' }))) {
    const data = await new Promise((resolve) => {
      const ch = new MessageChannel();
      const timer = setTimeout(() => resolve(null), 3000);
      ch.port1.onmessage = (m) => { clearTimeout(timer); resolve(m.data && m.data.data); };
      c.postMessage({ type: 'vxfs-get', path }, [ch.port2]);
    });
    if (data) return data;
  }
  return null;
}

self.addEventListener('fetch', (event) => {
  const kind = shellKind(event.request);
  if (kind) { event.respondWith(answer(event, kind)); return; }
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/__vxfs/')) return;
  event.respondWith((async () => {
    const path = decodeURIComponent(url.pathname.slice('/__vxfs'.length));
    const data = (await fromDb(path)) || (await fromPage(path, event.clientId));
    if (!data) return new Response('Not found', { status: 404 });
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const ext = (path.split('.').pop() || '').toLowerCase();
    // The site is cross-origin isolated (COEP credentialless): a page or worker from here must say so
    // too, and every file may be used by this site's pages (round 88: a game page here was refused).
    const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
      'Cross-Origin-Embedder-Policy': 'credentialless', 'Cross-Origin-Resource-Policy': 'same-origin' };
    const range = /bytes=(\d*)-(\d*)/.exec(event.request.headers.get('range') || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : Math.max(0, bytes.length - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
      return new Response(bytes.slice(start, end + 1), { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Content-Length': String(end - start + 1) } });
    }
    return new Response(bytes, { status: 200, headers: { ...headers, 'Content-Length': String(bytes.length) } });
  })());
});
