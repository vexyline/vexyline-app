/*
 * VEXYLINE WEB FILES (round 65): answers https://<site>/__vxfs/<path> with the file the app keeps in
 * IndexedDB ('vexyline-files' / 'files'), so pictures, videos and recordings load by URL like on the
 * phone. A file written a moment ago may not be in IndexedDB yet: then the page that wrote it is
 * asked (it has every file in memory). Ranges are answered for <video>/<audio> seeking.
 */
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', svg: 'image/svg+xml',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4a: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
  wasm: 'application/wasm', pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8', json: 'application/json', html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript' };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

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
