/**
 * APPS AS TOOLS (round 157 — "this generator is an app … I ask some assistant that have access to this
 * artifact app to generate such card with some text and it just uses this app"). An app says what it can do
 * for an assistant:
 *
 *   vexy.actions.define('make_card', {
 *     description: 'Draw a card with a headline',
 *     parameters: { type: 'object', properties: { headline: { type: 'string' } }, required: ['headline'] },
 *   }, async (args) => { draw(canvas, args); return { image: canvas, title: args.headline }; });
 *
 * An assistant with access to the app (use_app) runs it OFF SCREEN — in the in-app sandbox's browser, like
 * check_app, with a stand-in window.vexy (no data of the person's reachable, storage in memory) — calls the
 * action, and gets back what it returned: a picture (a canvas, a Blob or a data: URL — saved to the Library and
 * shown on the reply), text, or JSON. The app itself is not changed and nothing is opened on screen.
 *
 *   appActionsIn(html)            pure: the action names a page declares (for list_apps; no run)
 *   listAppActions(html)          → { ok, actions: [{ name, description, parameters }] } | { ok:false, why }
 *   runAppAction(html, name, args) → { ok, image?: { b64, ext, width?, height? }, text?, data?, title? } | { ok:false, why }
 */
import { runInSandbox, sandboxAvailable } from '../exec/sandbox';

export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_TEXT = 8000;

// Inside the app's page: the actions registry, a stand-in window.vexy (as check_app's), and the answers.
const GUARD = `<script>
(function () { function mk() { var m = {}; return { getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; }, setItem: function (k, v) { m[String(k)] = String(v); }, removeItem: function (k) { delete m[String(k)]; }, clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; }, get length() { return Object.keys(m).length; } }; }
  ['localStorage', 'sessionStorage'].forEach(function (n) { var ok = false; try { ok = !!window[n] && (window[n].getItem('__vx'), true); } catch (e) { ok = false; } if (!ok) { try { Object.defineProperty(window, n, { value: mk(), configurable: true }); } catch (e) {} } }); })();
var __acts = {}, __errs = [];
window.addEventListener('error', function (e) { __errs.push((e.message || 'Error') + (e.lineno ? ' (line ' + e.lineno + ')' : '')); });
window.addEventListener('unhandledrejection', function (e) { var r = e.reason; __errs.push('Unhandled: ' + (r && (r.message || r) || 'rejection')); });
var nil = function () { return Promise.resolve(null); };
var mem = {};
window.vexy = { version: 1, offscreen: true,
  theme: { dark: true, colors: { bg: '#0c0c0f', fg: '#f0efe8', muted: '#9a9a9a', accent: '#9b8cff', border: '#2a2a30', card: '#16161b' } },
  storage: { get: function (k) { return Promise.resolve(Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null); }, set: function (k, v) { mem[k] = v; return Promise.resolve(true); },
    remove: function (k) { delete mem[k]; return Promise.resolve(true); }, keys: function () { return Promise.resolve(Object.keys(mem)); }, share: nil, accept: nil },
  notify: nil, ask: nil, runWorkflow: nil, pickFile: nil, saveFile: nil,
  screen: { full: false, edgeToEdge: false, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
  app: { info: function () { return Promise.resolve({ id: 'offscreen', title: 'offscreen' }); }, stats: function () { return Promise.resolve({ launches: 0, totalSeconds: 0 }); } },
  user: { me: nil }, board: { result: nil, top: nil },
  net: { join: nil, send: nil, peers: function () { return Promise.resolve([]); }, leave: nil, on: function () { return function () {}; }, drain: function () { return []; }, drainJson: function () { return '[]'; } },
  actions: {
    define: function (name, spec, fn) { if (typeof spec === 'function') { fn = spec; spec = {}; } if (typeof name === 'string' && /^[A-Za-z][\\w-]{0,40}$/.test(name) && typeof fn === 'function') __acts[name] = { spec: spec || {}, fn: fn }; },
    list: function () { return Object.keys(__acts); }
  } };
// Round 160: the page has an origin of its own — storage in memory, so an app that saves state still runs.
(function () { function mk() { var m = {}; return { getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; }, setItem: function (k, v) { m[String(k)] = String(v); }, removeItem: function (k) { delete m[String(k)]; }, clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; }, get length() { return Object.keys(m).length; } }; }
  ['localStorage', 'sessionStorage'].forEach(function (n) { var ok = false; try { ok = !!window[n] && (window[n].getItem('__vx'), true); } catch (e) { ok = false; } if (!ok) { try { Object.defineProperty(window, n, { value: mk(), configurable: true }); } catch (e) {} } }); })();
window.ReactNativeWebView = { postMessage: function () {} };
function dataUrlOf(blob) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(String(r.result || '')); }; r.onerror = function () { res(''); }; r.readAsDataURL(blob); }); }
async function img(x) {
  if (!x) return null;
  if (typeof x === 'string') return /^data:image\\/(png|jpeg|webp);base64,/.test(x) ? x : null;
  if (x.tagName === 'CANVAS') return x.toDataURL('image/png');
  if (typeof OffscreenCanvas !== 'undefined' && x instanceof OffscreenCanvas) return dataUrlOf(await x.convertToBlob({ type: 'image/png' }));
  if (typeof Blob !== 'undefined' && x instanceof Blob) return dataUrlOf(x);
  if (x.tagName === 'IMG' && x.complete) { var c = document.createElement('canvas'); c.width = x.naturalWidth; c.height = x.naturalHeight; c.getContext('2d').drawImage(x, 0, 0); return c.toDataURL('image/png'); }
  return null;
}
async function norm(r) {
  var out = {};
  var direct = await img(r);
  if (direct) { out.image = direct; return out; }
  if (typeof r === 'string') { out.text = r; return out; }
  if (r && typeof r === 'object') {
    var i = await img(r.image || r.canvas || r.blob);
    if (i) out.image = i;
    if (r.text != null) out.text = String(r.text);
    if (r.title != null) out.title = String(r.title).slice(0, 120);
    if (r.data !== undefined) out.data = r.data;
    if (!i && r.text == null && r.data === undefined) { var c = {}; for (var k in r) if (k !== 'image' && k !== 'canvas' && k !== 'blob') c[k] = r[k]; out.data = c; }
    return out;
  }
  if (r !== undefined) out.data = r;
  return out;
}
function until(test, ms) { return new Promise(function (res) { var t0 = Date.now(); (function tick() { if (test() || Date.now() - t0 > ms) res(); else setTimeout(tick, 60); })(); }); }
window.addEventListener('message', async function (e) {
  var d = e.data; if (!d || !d.__act) return;
  var reply = function (x) { try { e.source.postMessage({ __actReply: x }, '*'); } catch (err) {} };
  await until(function () { return Object.keys(__acts).length > 0 && (d.__act === 'list' || __acts[d.name]); }, 4000);
  if (d.__act === 'list') { reply({ ok: true, actions: Object.keys(__acts).map(function (n) { var s = __acts[n].spec || {}; return { name: n, description: String(s.description || '').slice(0, 500), parameters: s.parameters || null }; }), errors: __errs.slice(0, 5) }); return; }
  var a = __acts[d.name];
  if (!a) { reply({ ok: false, why: 'no action "' + d.name + '"', actions: Object.keys(__acts), errors: __errs.slice(0, 5) }); return; }
  try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 3000); })]); } catch (err) {}
  try { var r = await a.fn(d.args || {}); var o = await norm(r); o.ok = true; reply(o); }
  catch (err) { reply({ ok: false, why: String(err && err.message || err).slice(0, 400), errors: __errs.slice(0, 5) }); }
});
<\/script>`;

/** The page with the actions registry before anything of its own. */
export function withActions(html) {
  const h = String(html || '');
  return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, m => `${m}\n${GUARD}`) : `${GUARD}\n${h}`;
}

// In the sandbox's browser: the page in an off-screen frame of the size asked, one question, its answer.
const RUNNER = `
const html = files['__app.html'];
const ask = JSON.parse(files['__ask']);
const f = document.createElement('iframe');
f.setAttribute('sandbox', 'allow-scripts');   // round 160: an origin of its own — never the sandbox page's
f.style.cssText = 'position:fixed;left:-20000px;top:0;border:0;width:' + (ask.w || 1280) + 'px;height:' + (ask.h || 900) + 'px';
document.body.appendChild(f);
f.srcdoc = html;
await new Promise(function (r) { f.onload = r; setTimeout(r, 6000); });
const out = await new Promise(function (res) {
  const on = function (e) { if (e.source === f.contentWindow && e.data && e.data.__actReply) { window.removeEventListener('message', on); res(e.data.__actReply); } };
  window.addEventListener('message', on);
  f.contentWindow.postMessage({ __act: ask.kind, name: ask.name || null, args: ask.args || {} }, '*');
  setTimeout(function () { window.removeEventListener('message', on); res({ ok: false, why: 'the app did not answer in ' + Math.round((ask.timeoutMs || 20000) / 1000) + ' s' }); }, ask.timeoutMs || 20000);
});
f.remove();
return JSON.stringify(out);
`;

async function ask(html, q, timeoutMs) {
  if (!sandboxAvailable()) return { ok: false, why: 'the in-app sandbox is not running' };
  const r = await runInSandbox({ lang: 'js', code: RUNNER, files: { '__app.html': withActions(html), __ask: JSON.stringify({ ...q, timeoutMs }) }, timeoutMs: timeoutMs + 12000 });
  if (!r.ok) return { ok: false, why: String(r.stderr || 'the run failed').slice(0, 300) };
  try { return JSON.parse(String(r.stdout || '').trim().split('\n').pop()); } catch { return { ok: false, why: 'no answer from the run' }; }
}

/** The action names a page declares — read from its text, nothing run. Pure — tested. */
export function appActionsIn(html) {
  const out = [];
  const re = /actions\s*\.\s*define\s*\(\s*(['"`])([A-Za-z][\w-]{0,40})\1/g;
  let m;
  while ((m = re.exec(String(html || ''))) && out.length < 20) if (!out.includes(m[2])) out.push(m[2]);
  return out;
}

export async function listAppActions(html, { timeoutMs = 15000 } = {}) {
  const r = await ask(html, { kind: 'list' }, timeoutMs);
  if (!r?.ok) return { ok: false, why: r?.why || 'no answer' };
  return { ok: true, actions: Array.isArray(r.actions) ? r.actions.slice(0, 20) : [], errors: r.errors || [] };
}

/** What an action answered → checked and sized for the assistant. Pure — tested. */
export function actionResult(r) {
  if (!r || typeof r !== 'object') return { ok: false, why: 'no answer' };
  if (!r.ok) return { ok: false, why: String(r.why || 'it failed').slice(0, 400), actions: r.actions, errors: r.errors };
  const out = { ok: true };
  if (typeof r.image === 'string') {
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(r.image);
    if (!m) return { ok: false, why: 'the picture it returned is not a PNG, JPEG or WebP' };
    const bytes = Math.floor((m[2].length * 3) / 4);
    if (bytes > MAX_IMAGE_BYTES) return { ok: false, why: `the picture is too big (${Math.round(bytes / 1048576)} MB; at most 12)` };
    out.image = { b64: m[2], ext: m[1] === 'jpeg' ? 'jpg' : m[1], bytes };
  }
  if (r.text != null) out.text = String(r.text).slice(0, MAX_TEXT);
  if (r.title != null) out.title = String(r.title).slice(0, 120);
  if (r.data !== undefined) {
    let j = '';
    try { j = JSON.stringify(r.data); } catch { j = ''; }
    if (j) out.data = j.length > MAX_TEXT ? `${j.slice(0, MAX_TEXT)}…` : j;
  }
  return out;
}

export async function runAppAction(html, name, args = {}, { timeoutMs = 30000, w = 1280, h = 900 } = {}) {
  const r = await ask(html, { kind: 'run', name, args, w, h }, timeoutMs);
  return actionResult(r);
}
