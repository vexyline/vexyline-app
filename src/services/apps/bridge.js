/**
 * THE APP BRIDGE (v1) — what an App entry may ask of Vexyline.
 *
 * In the page: `window.vexy` (injected before the app's own scripts):
 *
 *   vexy.version                       1
 *   vexy.theme                         { dark, colors: { bg, fg, muted, accent, border, card } }
 *   vexy.storage.get(key) / set(key, value) / remove(key) / keys()
 *                                      this app's own small store (JSON values, ≤ 1 MB in all)
 *   vexy.storage.share(key, on = true) lets assistants READ that key (scores, progress, a
 *                                      log…) when the person allows it (the app's settings →
 *                                      "Assistants can read shared data"; on by default)
 *   vexy.storage.accept(key, on = true) lets assistants WRITE that key (round 87): a request
 *                                      the app reads and applies itself ("make it an old library") —
 *                                      data, never code; the same switch as reading turns it off
 *   vexy.notify(text, { detail })      a notice pill in Vexyline
 *   vexy.ask(prompt)                   opens this app's conversation with the prompt in the
 *                                      composer — the person sends it (never sent by itself)
 *   vexy.runWorkflow(name, inputs)     runs a Notebook workflow → { status, summary }
 *   vexy.pickFile({ accept })          the person picks a file → { name, mime, size, dataUrl }
 *   vexy.saveFile(name, text|dataUrl, mime)   the person saves a file (Downloads / Files)
 *   vexy.screen                        { full, edgeToEdge, insets: { top, bottom, left, right } } —
 *                                      kept current; a 'vexyscreen' event on window when it changes.
 *                                      Edge-to-edge apps pad their own content by these insets.
 *   vexy.app.info()                    { id, title, engine }
 *   vexy.app.stats()                   how this app is used on this phone: { launches,
 *                                      firstOpened, lastOpened, totalSeconds } (kept by Vexyline)
 *   vexy.user.me()                     the person on their host: { id, handle, name, host } | null
 *   vexy.net.join / send / on / peers / drain / leave
 *   vexy.board.result({ game, opponent, outcome }) / top({ limit })   the host's leaderboard (round 123)
 *   vexy.locale                        the app's language ('en', 'es', 'ar', …) — round 123
 *                                      play together with the people of a host room —
 *                                      services/apps/appNet.js (round 36 G3)
 *
 * Every call returns a Promise. Outside Vexyline (an app shared as .html)
 * `window.vexy` is absent — apps check `if (window.vexy)` and degrade.
 *
 * PERMISSIONS (per app, artifact.appPermissions): storage, notify, pickFile
 * and saveFile need no grant (the last two are the person's own choice in
 * the picker / save dialog). ask and runWorkflow ask once — "Allow" or
 * "Always allow" — and can be reset on the app's Files tab.
 *
 * Host side: handleAppMessage(raw, ctx) → the reply to inject.
 */
import { File, Directory, Paths } from 'expo-file-system';
import { currentLocale } from '../../i18n';

export const BRIDGE_VERSION = 1;
export const GRANTED_BY_DEFAULT = new Set(['storage', 'notify', 'pickFile', 'saveFile', 'theme', 'app']);
export const NEEDS_GRANT = {
  ask: 'open a conversation with a message ready to send',
  runWorkflow: 'run a workflow from your Library',
  user: 'see your name and @handle on your host',
  net: 'play with people in one of your host conversations (they see your name)',
  board: 'keep your results on the leaderboard of one of your host conversations (others there see your name and rating)',
};
const STORE_MAX = 1024 * 1024;
const FILE_MAX = 15 * 1024 * 1024;

/** The page-side runtime (a string injected before the content loads). */
export function bridgeScript(theme, screen = null) {
  const t = JSON.stringify(theme || {}).replace(/</g, '\\u003c');
  const sc = JSON.stringify(screen || { full: false, edgeToEdge: false, insets: { top: 0, bottom: 0, left: 0, right: 0 } });
  return `(function(){
if (window.vexy) return;
var seq = 0, wait = {};
function call(method, args){
  return new Promise(function(res, rej){
    var id = 'c' + (++seq);
    wait[id] = { res: res, rej: rej };
    window.ReactNativeWebView.postMessage(JSON.stringify({ vexy: 1, id: id, method: method, args: args || [] }));
  });
}
window.__vexyReply = function(id, ok, value){
  var w = wait[id]; if (!w) return; delete wait[id];
  if (ok) w.res(value); else w.rej(new Error(String(value || 'refused')));
};
window.vexy = {
  version: ${BRIDGE_VERSION},
  theme: ${t},
  storage: {
    get: function(k){ return call('storage.get', [k]); },
    set: function(k, v){ return call('storage.set', [k, v]); },
    remove: function(k){ return call('storage.remove', [k]); },
    keys: function(){ return call('storage.keys', []); },
    share: function(k, on){ return call('storage.share', [k, on !== false]); },
    accept: function(k, on){ return call('storage.accept', [k, on !== false]); }
  },
  notify: function(text, o){ return call('notify', [text, o || {}]); },
  ask: function(prompt){ return call('ask', [prompt]); },
  runWorkflow: function(name, inputs){ return call('runWorkflow', [name, inputs || {}]); },
  pickFile: function(o){ return call('pickFile', [o || {}]); },
  saveFile: function(name, data, mime){ return call('saveFile', [name, data, mime || '']); },
  screen: ${sc},
  app: {
    info: function(){ return call('app.info', []); },
    stats: function(){ return call('app.stats', []); }
  },
  user: { me: function(){ return call('user.me', []); } },
  // Round 157: what this app can do for an assistant (use_app runs it off screen); here, on screen, kept only.
  actions: {
    define: function(name, spec, fn){ if (typeof spec === 'function') { fn = spec; spec = {}; } (window.__vexyActions || (window.__vexyActions = {}))[name] = { spec: spec || {}, fn: fn }; },
    list: function(){ return Object.keys(window.__vexyActions || {}); }
  },
  locale: ${JSON.stringify(currentLocale() || 'en')},
  board: {
    result: function(o){ return call('board.result', [o || {}]); },
    top: function(o){ return call('board.top', [o || {}]); }
  },
  net: {
    join: function(ch, o){ return call('net.join', [ch || '', o || {}]); },
    send: function(data, to){ return call('net.send', [data === undefined ? null : data, to || null]); },
    peers: function(){ return call('net.peers', []); },
    leave: function(){ return call('net.leave', []); },
    on: function(type, fn){ var l = on[type] || (on[type] = []); l.push(fn); return function(){ var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; },
    drain: function(){ var o = inbox; inbox = []; return o; },
    drainJson: function(){ return JSON.stringify(window.vexy.net.drain()); }
  }
};
// Events from Vexyline (net messages, peers coming and going): listeners,
// an inbox for game loops (vexy.net.drain), and a 'vexynet' window event.
var on = {}, inbox = [];
window.__vexyEvent = function(type, d){
  var kind = type === 'net.message' ? 'message' : type === 'net.peer' ? 'peer' : null;
  if (!kind) return;
  inbox.push(kind === 'message' ? { type: 'message', from: d.from, data: d.data } : { type: 'peer', peer: d.peer, joined: d.joined });
  if (inbox.length > 512) inbox.shift();
  (on[kind] || []).slice().forEach(function(fn){ try { fn(d); } catch (e) { console.error(e); } });
  try { window.dispatchEvent(new CustomEvent('vexynet', { detail: { type: kind, data: d } })); } catch (e) {}
};
window.__vexyScreen = function(s){ window.vexy.screen = s; try { window.dispatchEvent(new CustomEvent('vexyscreen', { detail: s })); } catch (e) {} };
try { document.documentElement.dataset.vexyTheme = window.vexy.theme.dark ? 'dark' : 'light'; } catch (e) {}
// The app's console (Settings → Developer → Console): errors always, logs too.
var logPost = function(level, args, at){
  try {
    var text = Array.prototype.map.call(args, function(a){ try { return typeof a === 'string' ? a : (a && a.stack) ? a.stack : JSON.stringify(a); } catch (e) { return String(a); } }).join(' ');
    window.ReactNativeWebView.postMessage(JSON.stringify({ vexyLog: 1, level: level, text: text.slice(0, 2000), at: at || null }));
  } catch (e) {}
};
['log', 'info', 'warn', 'error'].forEach(function(level){
  var orig = console[level] ? console[level].bind(console) : function(){};
  console[level] = function(){ logPost(level, arguments); orig.apply(null, arguments); };
});
window.addEventListener('error', function(e){ logPost('error', [e.message || 'Error'], (e.filename || '').replace(/^data:[^,]*,?/, 'module') + (e.lineno ? ':' + e.lineno : '')); });
window.addEventListener('unhandledrejection', function(e){ logPost('error', [e.reason && (e.reason.stack || e.reason.message) || String(e.reason)]); });
true;
})();`;
}

/** Reply → JavaScript to inject (values JSON-encoded, never spliced as code). */
export const replyScript = (id, ok, value) => `window.__vexyReply(${JSON.stringify(String(id))}, ${ok ? 'true' : 'false'}, ${JSON.stringify(value === undefined ? null : value).replace(/</g, '\\u003c')});true;`;

export function themeFor(theme) {
  const c = theme?.colors || {};
  return { dark: !!theme?.dark, colors: { bg: c.bgBase, fg: c.textPrimary, muted: c.textSecondary, accent: c.accent, border: c.border, card: c.bgElevated } };
}

// ── storage: one JSON file per app ─────────────────────────────────────────
const storeFile = (appId) => new File(Paths.document, 'apps', String(appId).replace(/[^\w.-]/g, '_'), 'storage.json');
function readStore(appId) {
  try { const f = storeFile(appId); return f.exists ? JSON.parse(f.textSync() || '{}') : {}; } catch { return {}; }
}
function writeStore(appId, obj) {
  const text = JSON.stringify(obj);
  if (text.length > STORE_MAX) throw new Error(`The app's storage is full (${Math.round(text.length / 1024)} KB of ${STORE_MAX / 1024} KB).`);
  const f = storeFile(appId);
  // One level at a time (a device does not create missing parents).
  for (const d of [new Directory(Paths.document, 'apps'), new Directory(Paths.document, 'apps', String(appId).replace(/[^\w.-]/g, '_'))]) {
    try { if (!d.exists) d.create(); } catch { /* exists */ }
  }
  if (!f.exists) f.create();
  f.write(text);
}
// Keys the app shared with assistants (vexy.storage.share) — kept in the store itself.
const SHARED = '__sharedWithAssistants';
// Keys assistants may WRITE (vexy.storage.accept, round 87).
const ACCEPTS = '__acceptFromAssistants';
const INTERNAL = new Set([SHARED, ACCEPTS]);
export const REQUEST_MAX = 20000;
/**
 * What assistants may read of an app's data: the keys it shared, when the
 * person allows it (artifact.appPermissions.assistantData !== false).
 * → { allowed, data: { key: value }, keys: [all its keys] }
 */
export function readSharedAppData(app) {
  const st = readStore(app?.id);
  const keys = Object.keys(st).filter(k => !INTERNAL.has(k));
  const accepts = [...(st[ACCEPTS] || [])];
  if (app?.appPermissions?.assistantData === false) return { allowed: false, data: {}, keys, accepts: [] };
  const data = {};
  for (const k of st[SHARED] || []) if (k in st) data[k] = st[k];
  return { allowed: true, data, keys, accepts };
}

/**
 * An assistant's request to an app (round 87): only into a key the app ACCEPTS, only when the person
 * lets assistants at its data, JSON of at most REQUEST_MAX characters. The app reads and applies it.
 * → { ok: true } | { ok: false, why }
 */
export function writeAppRequest(app, key, value) {
  const st = readStore(app?.id);
  if (app?.appPermissions?.assistantData === false) return { ok: false, why: 'off' };
  const k = String(key || '');
  if (!k || INTERNAL.has(k) || !(st[ACCEPTS] || []).includes(k)) return { ok: false, why: 'notAccepted' };
  let text;
  try { text = JSON.stringify(value ?? null); } catch { return { ok: false, why: 'notJson' }; }
  if (text.length > REQUEST_MAX) return { ok: false, why: 'tooBig' };
  st[k] = JSON.parse(text);
  writeStore(app.id, st);
  return { ok: true };
}
export function clearAppStorage(appId) { try { const f = storeFile(appId); if (f.exists) f.delete(); } catch { /* gone */ } }

/** The script that updates vexy.screen in a running page. */
export const screenScript = (screen) => `window.__vexyScreen && window.__vexyScreen(${JSON.stringify(screen)});true;`;

// ── usage: kept by Vexyline, readable by the app (vexy.app.stats) ───────────
const statsFile = (appId) => new File(Paths.document, 'apps', String(appId).replace(/[^\w.-]/g, '_'), 'stats.json');
export function readAppStats(appId) {
  try { const f = statsFile(appId); return f.exists ? JSON.parse(f.textSync() || '{}') : {}; } catch { return {}; }
}
/** Started (kind 'start') or stopped after `seconds` (kind 'stop'). */
export function recordAppUse(appId, kind, seconds = 0) {
  try {
    const now = new Date().toISOString();
    const s = { launches: 0, firstOpened: null, lastOpened: null, totalSeconds: 0, ...readAppStats(appId) };
    if (kind === 'start') { s.launches += 1; s.firstOpened = s.firstOpened || now; s.lastOpened = now; }
    if (kind === 'stop') s.totalSeconds = Math.round((s.totalSeconds || 0) + Math.max(0, seconds));
    for (const d of [new Directory(Paths.document, 'apps'), new Directory(Paths.document, 'apps', String(appId).replace(/[^\w.-]/g, '_'))]) {
      try { if (!d.exists) d.create(); } catch { /* exists */ }
    }
    const f = statsFile(appId);
    if (!f.exists) f.create();
    f.write(JSON.stringify(s));
    return s;
  } catch { return null; }
}

/**
 * One message from the page. ctx = {
 *   app (the artifact), granted(method) → bool, confirm(method) → Promise<'once'|'always'|false>,
 *   grant(method), notify(text, detail), ask(prompt), runWorkflow(name, inputs),
 *   pickFile(opts), saveFile(name, data, mime)
 * } — the screen supplies them (UI, navigation, the store).
 * → { id, ok, value } or null (not a bridge message).
 */
export async function handleAppMessage(raw, ctx) {
  let msg;
  try { msg = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
  if (!msg || msg.vexy !== 1 || !msg.id || typeof msg.method !== 'string') return null;
  const { id, method } = msg;
  const args = Array.isArray(msg.args) ? msg.args : [];
  const done = (value) => ({ id, ok: true, value });
  const fail = (why) => ({ id, ok: false, value: String(why) });
  try {
    const group = method.split('.')[0];
    if (!GRANTED_BY_DEFAULT.has(group) && !ctx.granted?.(group)) {
      if (!NEEDS_GRANT[group]) return fail(`Unknown call: ${method}`);
      const answer = await ctx.confirm?.(group);
      if (!answer) return fail('The person did not allow this.');
      if (answer === 'always') ctx.grant?.(group);
      else ctx.grantOnce?.(group);   // allowed while this page runs (not on every call)
    }
    const appId = ctx.app?.id;
    switch (method) {
      case 'storage.get': return done(readStore(appId)[String(args[0])] ?? null);
      case 'storage.keys': return done(Object.keys(readStore(appId)).filter(k => !INTERNAL.has(k)));
      case 'storage.share': {
        const st = readStore(appId); const k = String(args[0] || '');
        if (!k || INTERNAL.has(k)) return fail('Give the key to share.');
        const list = new Set(st[SHARED] || []);
        if (args[1] === false) list.delete(k); else list.add(k);
        st[SHARED] = [...list].slice(0, 50); writeStore(appId, st); return done(true);
      }
      case 'storage.accept': {
        const st = readStore(appId); const k = String(args[0] || '');
        if (!k || INTERNAL.has(k)) return fail('Give the key assistants may write.');
        const list = new Set(st[ACCEPTS] || []);
        if (args[1] === false) list.delete(k); else list.add(k);
        st[ACCEPTS] = [...list].slice(0, 10); writeStore(appId, st); return done(true);
      }
      case 'storage.set': { const s = readStore(appId); s[String(args[0])] = args[1] ?? null; writeStore(appId, s); return done(true); }
      case 'storage.remove': { const s = readStore(appId); delete s[String(args[0])]; writeStore(appId, s); return done(true); }
      case 'notify': ctx.notify?.(String(args[0] || '').slice(0, 200), args[1]?.detail ? String(args[1].detail).slice(0, 600) : null); return done(true);
      case 'ask': {
        const prompt = String(args[0] || '').slice(0, 4000);
        if (!prompt.trim()) return fail('Nothing to ask.');
        return done(await ctx.ask(prompt));
      }
      case 'runWorkflow': return done(await ctx.runWorkflow(String(args[0] || ''), args[1] && typeof args[1] === 'object' ? args[1] : {}));
      case 'pickFile': {
        const f = await ctx.pickFile(args[0] || {});
        if (!f) return done(null);   // cancelled
        if (f.size > FILE_MAX) return fail(`That file is ${Math.round(f.size / 1048576)} MB; apps can take up to ${FILE_MAX / 1048576} MB.`);
        return done(f);
      }
      case 'saveFile': return done(await ctx.saveFile(String(args[0] || 'file'), args[1], String(args[2] || '')));
      case 'app.info': return done({ id: appId || null, title: ctx.app?.title || null, engine: ctx.engine || 'web' });
      case 'app.stats': return done({ launches: 0, firstOpened: null, lastOpened: null, totalSeconds: 0, ...readAppStats(appId) });
      case 'user.me': return done(ctx.net ? await ctx.net.user() : null);
      case 'net.join': if (!ctx.net) return fail('Playing together is not available here.'); return done(await ctx.net.join(args[0], args[1] && typeof args[1] === 'object' ? args[1] : {}));
      case 'net.send': if (!ctx.net) return fail('Join first: vexy.net.join().'); return done(await ctx.net.send(args[0], args[1] || null));
      case 'net.peers': return done(ctx.net ? ctx.net.peers() : []);
      case 'net.leave': return done(ctx.net ? await ctx.net.leave() : true);
      case 'board.result': if (!ctx.net) return fail('Leaderboards are not available here.'); return done(await ctx.net.boardResult(args[0] && typeof args[0] === 'object' ? args[0] : {}));
      case 'board.top': if (!ctx.net) return fail('Leaderboards are not available here.'); return done(await ctx.net.boardTop(args[0] && typeof args[0] === 'object' ? args[0] : {}));
      default: return fail(`Unknown call: ${method}`);
    }
  } catch (e) {
    return fail(e?.message || e);
  }
}
