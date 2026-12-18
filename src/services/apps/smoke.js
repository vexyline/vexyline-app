/**
 * SMOKE RUN — does the app actually come up? (check_app, the chess report:
 * "the board appears" was claimed, never seen.)
 *
 * The built page runs in the in-app sandbox's browser (services/exec/sandbox)
 * inside a same-origin iframe, phone-sized, with a stand-in window.vexy (no
 * real data reachable). After a short wait it reports what is on the page
 * and every error: uncaught errors, rejected promises, console.error, and for
 * a canvas app the scenes its logic sent.
 *
 *   smokeApp(html, { engine, waitMs }) →
 *     { ran: true, errors: [..], elements, text, canvases, scenes, ms }
 *     | { ran: false, why }
 */
import { runInSandbox, sandboxAvailable } from '../exec/sandbox';
import { validateTree } from '../../../packages/vexy-canvas/src/validate';

const GUARD = `<script>
// Round 77: storage in memory where the sandbox has none (a React app that saves state failed here).
(function () { function mk() { var m = {}; return { getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; }, setItem: function (k, v) { m[String(k)] = String(v); }, removeItem: function (k) { delete m[String(k)]; }, clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; }, get length() { return Object.keys(m).length; } }; }
  ['localStorage', 'sessionStorage'].forEach(function (n) { var ok = false; try { ok = !!window[n] && (window[n].getItem('__vx'), true); } catch (e) { ok = false; } if (!ok) { try { Object.defineProperty(window, n, { value: mk(), configurable: true }); } catch (e) {} } }); })();
window.__smoke = { errors: [], scenes: 0 };
window.addEventListener('error', function (e) { __smoke.errors.push((e.message || 'Error') + (e.lineno ? ' (line ' + e.lineno + ')' : '')); });
window.addEventListener('unhandledrejection', function (e) { var r = e.reason; __smoke.errors.push('Unhandled: ' + (r && (r.message || r) || 'rejection')); });
(function () { var ce = console.error; console.error = function () { try { __smoke.errors.push([].map.call(arguments, function (a) { return a && a.message ? a.message : String(a); }).join(' ').slice(0, 300)); } catch (e) {} if (ce) ce.apply(console, arguments); }; })();
window.ReactNativeWebView = { postMessage: function (s) { try { var m = JSON.parse(s); if (m.vexyUi && m.kind === 'render') { __smoke.scenes++; try { var j = JSON.stringify(m.tree); if (j.length < 400000) __smoke.scene = j; } catch (e) {} } if (m.vexyUi && m.kind === 'error') __smoke.errors.push(m.message + (m.file ? ' (' + m.file + (m.line ? ':' + m.line : '') + ')' : '')); } catch (e) {} } };
// Round 125: the report by message too — on the web the sandbox has an origin of its own and the page
// it runs one of its own as well, so the runner cannot read this page directly.
window.addEventListener('message', function (e) { var d = e.data; if (!d || !d.__smokeAsk) return;
  if (d.__smokeAsk === 'size') { try { if (window.__vexyUi) window.__vexyUi({ kind: 'size', w: 390, h: 780 }); } catch (x) {} return; }
  var b = document.body; var r = { errors: (__smoke.errors || []).slice(0, 12), scenes: __smoke.scenes || 0, scene: __smoke.scene || null,
    elements: b ? b.querySelectorAll('*').length : 0, canvases: b ? b.querySelectorAll('canvas').length : 0, text: b ? String(b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 160) : '' };
  try { e.source.postMessage({ __smokeReport: r }, '*'); } catch (x) {} });
var nil = function () { return Promise.resolve(null); };
window.vexy = { version: 1, theme: { dark: false, colors: { bg: '#ffffff', fg: '#111111', muted: '#666666', accent: '#0a84ff', border: '#dddddd', card: '#f4f4f4' } },
  storage: { get: nil, set: function () { return Promise.resolve(true); }, remove: function () { return Promise.resolve(true); }, keys: function () { return Promise.resolve([]); } },
  notify: nil, ask: nil, runWorkflow: nil, pickFile: nil, saveFile: nil,
  screen: { full: false, edgeToEdge: false, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
  app: { info: function () { return Promise.resolve({ id: 'smoke', title: 'smoke' }); }, stats: function () { return Promise.resolve({ launches: 1, totalSeconds: 0 }); } } };
<\/script>`;

/** The sandbox code (runs as an async function with `files`). */
const RUNNER = `
const html = files['__app.html'];
const wait = Number(files['__wait'] || 2500);
const t0 = Date.now();
const f = document.createElement('iframe');
f.setAttribute('sandbox', 'allow-scripts allow-same-origin');
f.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px;height:780px;border:0';
document.body.appendChild(f);
f.srcdoc = html;
await new Promise(function (r) { f.onload = r; setTimeout(r, wait); });
let direct = false;
try { direct = !!f.contentDocument; } catch (e) { direct = false; }
if (direct) { try { if (f.contentWindow.__vexyUi) f.contentWindow.__vexyUi({ kind: 'size', w: 390, h: 780 }); } catch (e) {} }
else f.contentWindow.postMessage({ __smokeAsk: 'size' }, '*');
await new Promise(function (r) { setTimeout(r, Math.min(1500, wait)); });
let out;
if (direct) {
  try {
    const w = f.contentWindow; const d = f.contentDocument; const b = d && d.body;
    out = { ran: true, errors: (w.__smoke && w.__smoke.errors || []).slice(0, 12), scenes: w.__smoke ? w.__smoke.scenes : 0, scene: w.__smoke ? w.__smoke.scene || null : null,
      elements: b ? b.querySelectorAll('*').length : 0, canvases: b ? b.querySelectorAll('canvas').length : 0,
      text: b ? String(b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 160) : '', ms: Date.now() - t0 };
  } catch (e) { out = { ran: false, why: 'could not read the page: ' + (e && e.message || e) }; }
} else {
  // The page has an origin of its own (the web sandbox): it reports by message.
  const r = await new Promise(function (res) {
    const on = function (e) { if (e.source === f.contentWindow && e.data && e.data.__smokeReport) { window.removeEventListener('message', on); res(e.data.__smokeReport); } };
    window.addEventListener('message', on);
    f.contentWindow.postMessage({ __smokeAsk: 'report' }, '*');
    setTimeout(function () { window.removeEventListener('message', on); res(null); }, 3000);
  });
  out = r ? Object.assign({ ran: true }, r, { ms: Date.now() - t0 }) : { ran: false, why: 'the page did not answer (it may have frozen)' };
}
f.remove();
return JSON.stringify(out);
`;

export function withGuard(html) {
  const h = String(html || '');
  return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, m => `${m}\n${GUARD}`) : `${GUARD}\n${h}`;
}

export async function smokeApp(html, { waitMs = 2500 } = {}) {
  if (!sandboxAvailable()) return { ran: false, why: 'the in-app sandbox is not running' };
  const r = await runInSandbox({ lang: 'js', code: RUNNER, files: { '__app.html': withGuard(html), __wait: String(waitMs) }, timeoutMs: waitMs + 8000 });
  if (!r.ok) return { ran: false, why: (r.stderr || 'the run failed').slice(0, 300) };
  let out;
  try { out = JSON.parse(String(r.stdout || '').trim().split('\n').pop()); } catch { return { ran: false, why: 'no result from the run' }; }
  // A drawn app: its last scene through the typed boundary (vexy-canvas validate.js).
  out.sceneProblems = sceneProblems(out.scene);
  delete out.scene;
  return out;
}

/** The scene an app sent, checked node by node → short lines (component · property · received · expected). */
export function sceneProblems(sceneJson) {
  if (!sceneJson) return [];
  let tree;
  try { tree = JSON.parse(sceneJson); } catch { return []; }
  return validateTree(tree).slice(0, 10).map(d => `${d.path}: ${d.property} is ${d.received}, expected ${d.expected}`);
}

/** One line (or a few) for the assistant. */
export function smokeText(s, engine = 'web') {
  if (!s?.ran) return `Not run (${s?.why || 'unknown'}) — say it is untested.`;
  const shown = engine === 'canvas'
    ? (s.scenes ? `its logic sent ${s.scenes} scene(s)` : 'its logic sent NO scene (nothing would be drawn)')
    : (s.elements > 1 || s.canvases ? `${s.elements} element(s)${s.canvases ? `, ${s.canvases} canvas` : ''}${s.text ? `, text "${s.text.slice(0, 80)}"` : ''}` : 'an EMPTY page (nothing rendered)');
  const errs = s.errors?.length ? ` ${s.errors.length} runtime error(s):\n- ${s.errors.join('\n- ')}` : ' No runtime errors.';
  const scene = s.sceneProblems?.length ? `\nScene problems (fix each — component path, property, what it got):\n- ${s.sceneProblems.join('\n- ')}` : engine === 'canvas' && s.scenes ? ' Scene valid.' : '';
  // Launch ≠ works: say what this run did NOT cover.
  return `Ran it for ${Math.round((s.ms || 0) / 100) / 10} s: ${shown}.${errs}${scene} Not covered by this run: taps, drags, typing, later screens — say so unless you tested them another way.`;
}

/** Did it come up? (rendered something and no errors) */
export const smokeOk = (s, engine = 'web') => !!s?.ran && !s.errors?.length && !s.sceneProblems?.length && (engine === 'canvas' ? s.scenes > 0 : (s.elements > 1 || s.canvases > 0));
