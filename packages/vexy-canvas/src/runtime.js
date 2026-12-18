/**
 * The APP-SIDE runtime (a script, injected into the isolated page that runs
 * an app's logic). It never draws: it sends the scene to the engine and gets
 * events back. Exposed as `window.vexy.ui` (and `ui` / `h` globals):
 *
 *   ui.app(initialState, view)   view(state, set) → a tree; set(changes) re-renders
 *   ui.render(tree)              send a whole scene
 *   ui.patch([{ id, ...props }]) change nodes (batched until the next tick)
 *   ui.tween(id, props, ms, ease)
 *   ui.loop(fn(dtSeconds))       a game loop (~60 / s); ui.stop()
 *   ui.size                      { w, h } of the canvas; ui.onSize(fn)
 *   ui.features                  the nodes this engine draws (round 123: 'path') — check before using a newer one
 *   h(type, props, ...children)  a node: h('text', { text: 'Hi', size: 20 })
 *   ui.sound(name | spec | 'file.mp3')   a sound effect: 'tap' 'pop' 'coin'
 *                                'jump' 'hit' 'laser' 'win' 'lose' 'click',
 *                                { freq, to, wave, ms, vol, noise }, or a file
 *   ui.music(song | false, opts) a looping tune: 'C4 E4 G4 - G4:2 …' (a note,
 *                                '-' a rest, ':n' beats), or { tracks: [...] };
 *                                opts { bpm, wave, vol, loop }; false stops
 *   ui.volume(0..1) / ui.mute(bool)
 *
 * Handlers (onTap, onDrag, onChange) are functions here; they cross as
 * tokens and come back as events. Errors are reported with file and line.
 */
export const RUNTIME_JS = String.raw`(function(){
if (window.vexy && window.vexy.ui) return;
var post = function(m){ m.vexyUi = 1; window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
var fns = {}, seq = 0, pending = [], timer = null;
function token(f){ for (var k in fns) if (fns[k] === f) return k; seq += 1; var k2 = 'h' + seq; fns[k2] = f; return k2; }
function plain(v){
  if (typeof v === 'function') return token(v);
  if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) if (v[i] != null && v[i] !== false) a.push(plain(v[i])); return a; }
  if (v && typeof v === 'object') { var o = {}; for (var k in v) if (v[k] !== undefined) o[k] = plain(v[k]); return o; }
  return v;
}
function flush(){ timer = null; if (pending.length) { post({ kind: 'patch', ops: pending }); pending = []; } }
function h(type, props){
  var n = { type: type }; var p = props || {};
  for (var k in p) n[k] = p[k];
  var kids = [];
  for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (Array.isArray(c)) kids = kids.concat(c); else if (c != null && c !== false) kids.push(c); }
  if (kids.length) n.children = (n.children || []).concat(kids);
  return n;
}
var sizeFns = [], loopFn = null, loopId = null, last = 0, appState = null, appView = null, renderQueued = false;
var ui = {
  size: { w: 0, h: 0 },
  // What this engine can draw (round 123: 'path'). An app checks before using a newer node, and keeps
  // working on an older Vexyline (which has no ui.features at all).
  features: ['view', 'text', 'input', 'circle', 'image', 'sprite', 'scroll', 'line', 'path'],
  render: function(tree){ fns = {}; post({ kind: 'render', tree: plain(tree) }); },
  patch: function(ops){ pending = pending.concat(plain(ops)); if (!timer) timer = setTimeout(flush, 0); },
  tween: function(id, props, ms, ease){ post({ kind: 'tween', id: id, props: props, ms: ms || 300, ease: ease || 'out' }); },
  loop: function(fn){
    loopFn = fn; last = Date.now();
    if (loopId) return;
    loopId = setInterval(function(){ var now = Date.now(); var dt = Math.min(0.1, (now - last) / 1000); last = now; try { loopFn && loopFn(dt); } catch (e) { report(e); } flush(); }, 16);
  },
  stop: function(){ if (loopId) clearInterval(loopId); loopId = null; loopFn = null; },
  onSize: function(fn){ sizeFns.push(fn); },
  app: function(initial, view){
    appState = initial || {}; appView = view;
    var draw = function(){ renderQueued = false; try { ui.render(appView(appState, set)); } catch (e) { report(e); } };
    var set = function(ch){ appState = Object.assign({}, appState, typeof ch === 'function' ? ch(appState) : ch); if (!renderQueued) { renderQueued = true; setTimeout(draw, 0); } };
    ui.rerender = function(){ set({}); };
    draw();
    return set;
  },
};
// ── Sound (Web Audio, synthesised: no files needed) ──
var AC = null, master = null, muted = false, vol = 0.8, song = null;
function ac(){
  if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); master = AC.createGain(); master.gain.value = vol; master.connect(AC.destination); }
  if (AC.state === 'suspended' && AC.resume) AC.resume();
  return AC;
}
var PRESETS = {
  tap: { freq: 660, ms: 50, wave: 'sine', vol: 0.4 },
  click: { freq: 1200, ms: 25, wave: 'square', vol: 0.2 },
  pop: { freq: 420, to: 900, ms: 90, wave: 'sine', vol: 0.5 },
  coin: [{ freq: 988, ms: 70, wave: 'square', vol: 0.3 }, { freq: 1319, ms: 160, wave: 'square', vol: 0.3, at: 70 }],
  jump: { freq: 300, to: 700, ms: 160, wave: 'square', vol: 0.3 },
  hit: { ms: 140, noise: true, vol: 0.5 },
  laser: { freq: 1400, to: 200, ms: 180, wave: 'sawtooth', vol: 0.25 },
  win: [{ freq: 523, ms: 110, wave: 'triangle' }, { freq: 659, ms: 110, wave: 'triangle', at: 110 }, { freq: 784, ms: 110, wave: 'triangle', at: 220 }, { freq: 1047, ms: 300, wave: 'triangle', at: 330 }],
  lose: [{ freq: 392, ms: 160, wave: 'triangle' }, { freq: 330, ms: 160, wave: 'triangle', at: 170 }, { freq: 262, to: 200, ms: 400, wave: 'triangle', at: 340 }],
};
function tone(o, t0){
  var c = ac(); if (!c || muted) return;
  var t = t0 + (o.at || 0) / 1000, d = Math.max(0.01, (o.ms || 120) / 1000), g = c.createGain(), v = o.vol == null ? 0.4 : o.vol;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.01, d / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  g.connect(master);
  var src;
  if (o.noise) {
    var len = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
    for (var i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    src = c.createBufferSource(); src.buffer = buf;
  } else {
    src = c.createOscillator(); src.type = o.wave || 'square';
    src.frequency.setValueAtTime(o.freq || 440, t);
    if (o.to) src.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + d);
  }
  src.connect(g); src.start(t); src.stop(t + d + 0.02);
}
var NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function hz(n){
  var m = /^([a-g])([#b]?)(\d)$/i.exec(n); if (!m) return null;
  var k = NOTE[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12;
  return 440 * Math.pow(2, (k - 69) / 12);
}
function parseTrack(tr){
  var steps = typeof tr === 'string' ? tr.trim().split(/\s+/) : (tr || []);
  return steps.map(function(s){ var p = String(s).split(':'); return { f: p[0] === '-' ? null : hz(p[0]), beats: +p[1] || 1 }; });
}
function playSong(spec, opts){
  if (song) { clearTimeout(song.timer); song = null; }
  if (spec === false || spec == null) return;
  var o = opts || {}, tracks = (typeof spec === 'object' && !Array.isArray(spec) && spec.tracks ? spec.tracks : [spec]).map(parseTrack);
  var beat = 60 / (o.bpm || spec.bpm || 120), loop = o.loop !== false;
  var lens = tracks.map(function(t){ return t.reduce(function(a, n){ return a + n.beats; }, 0); });
  var bar = Math.max.apply(null, lens.concat([1])) * beat;
  var s = { timer: null };
  song = s;
  var schedule = function(start){
    if (song !== s) return;
    tracks.forEach(function(t, ti){
      var at = 0;
      t.forEach(function(n){
        if (n.f) tone({ freq: n.f, ms: n.beats * beat * 1000 * 0.9, wave: (o.waves && o.waves[ti]) || o.wave || (ti ? 'triangle' : 'square'), vol: (o.vol == null ? 0.15 : o.vol) }, start + at);
        at += n.beats * beat;
      });
    });
    if (loop) s.timer = setTimeout(function(){ schedule(start + bar); }, Math.max(50, (start + bar - AC.currentTime) * 1000 - 200));
  };
  var c = ac(); if (!c) return;
  schedule(c.currentTime + 0.05);
}
ui.sound = function(what){
  try {
    if (typeof what === 'string' && /\.(mp3|wav|ogg|m4a)$/i.test(what)) { if (!muted) { var a = new Audio(what); a.volume = vol; a.play().catch(function(){}); } return; }
    var spec = typeof what === 'string' ? PRESETS[what] : what;
    if (!spec) return;
    var c = ac(); if (!c) return;
    var list = Array.isArray(spec) ? spec : [spec];
    for (var i = 0; i < list.length; i++) tone(list[i], c.currentTime + 0.005);
  } catch (e) { /* sound never breaks the app */ }
};
ui.music = function(spec, opts){ try { playSong(spec, opts); } catch (e) { report(e); } };
// A browser lets audio start only from a real touch: the web host calls this on pointerdown.
ui.__unlock = function(){ try { ac(); } catch (e) {} };
ui.volume = function(v){ vol = Math.max(0, Math.min(1, +v || 0)); if (master) master.gain.value = vol; };
ui.mute = function(m){ muted = m !== false; if (master) master.gain.value = muted ? 0 : vol; };
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function(){ if (!AC) return; if (document.hidden) AC.suspend && AC.suspend(); else AC.resume && AC.resume(); });

function report(e){
  var s = String((e && e.stack) || e || 'Error');
  var m = /(@app\/[^\s:)]+|[\w./-]+\.js):(\d+)/.exec(s);
  post({ kind: 'error', message: String((e && e.message) || e), file: m ? m[1] : null, line: m ? +m[2] : null });
}
window.addEventListener('error', function(e){ report(e.error || { message: e.message, stack: (e.filename || '') + ':' + (e.lineno || '') }); });
window.addEventListener('unhandledrejection', function(e){ report(e.reason); });
// From the host: events, the canvas size, text typed in a field.
window.__vexyUi = function(m){
  try {
    if (m.kind === 'size') { ui.size = { w: m.w, h: m.h }; for (var i = 0; i < sizeFns.length; i++) sizeFns[i](ui.size); if (appView && ui.rerender) ui.rerender(); return; }
    if (m.kind === 'event' && fns[m.handler]) { fns[m.handler](m.event); flush(); }
  } catch (e) { report(e); }
};
window.vexy = window.vexy || {};
window.vexy.ui = ui; window.ui = ui; window.h = h;
post({ kind: 'ready' });
})();`;
