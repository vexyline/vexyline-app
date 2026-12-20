/**
 * vexy-canvas core: layout (the documented subset), text wrapping, hit
 * testing, taps / drags / scroll, inputs, tweens, patches, the display list,
 * and the app-side runtime (in a fake page).
 */
import assert from 'node:assert/strict';
import { createEngine, wrapText, layout } from '../../packages/vexy-canvas/src/index.js';
import { RUNTIME_JS } from '../../packages/vexy-canvas/src/runtime.js';

const ok = (m) => console.log('  ✓', m);
// A monospace measure: 0.5 × size per character.
const measureText = (t, s) => ({ width: String(t).length * (s.size || 15) * 0.5, height: (s.size || 15) * 1.3 });

{
  assert.deepEqual(wrapText('one two three four', 40, { size: 10 }, measureText), ['one two', 'three', 'four']);
  assert.deepEqual(wrapText('abcdefghij', 25, { size: 10 }, measureText), ['abcde', 'fghij'], 'a long word is cut');
  assert.deepEqual(wrapText('one two three four', 40, { size: 10 }, measureText, 2), ['one two', 'three…'], 'lines cap with an ellipsis');
  assert.deepEqual(wrapText('a\n\nb', 100, { size: 10 }, measureText), ['a', '', 'b'], 'blank lines kept');

  const env = { measureText };
  const tree = {
    type: 'view', padding: 10, gap: 6, children: [
      { id: 'title', type: 'text', text: 'Hello', size: 20 },
      { id: 'row', type: 'view', direction: 'row', gap: 4, children: [
        { id: 'a', type: 'view', width: 50, height: 30 },
        { id: 'b', type: 'view', flex: 1, height: 30 },
        { id: 'c', type: 'view', flex: 2, height: 30 },
      ] },
      { id: 'centered', type: 'view', width: 100, height: 20, align: 'center' },
      { id: 'abs', type: 'view', x: 5, y: 7, width: 10, height: 10 },
    ],
  };
  layout(tree, 300, 500, env);
  const find = (id, n = tree) => (n.id === id ? n : (n.children || []).map(c => find(id, c)).find(Boolean));
  assert.deepEqual(find('title').$, { x: 10, y: 10, w: 280, h: 26 }, 'text stretches; height = lines × lineHeight');
  assert.deepEqual(find('row').$, { x: 10, y: 42, w: 280, h: 30 });
  assert.equal(find('a').$.w, 50);
  assert.equal(Math.round(find('b').$.w), 74, 'flex 1 of what is left: (280 − 50 − 2 gaps of 4) ÷ 3');
  assert.equal(Math.round(find('c').$.w), 148);
  assert.equal(find('c').$.x, find('b').$.x + find('b').$.w + 4);
  assert.deepEqual(find('centered').$, { x: 100, y: 78, w: 100, h: 20 }, 'align: center on the cross axis');
  assert.deepEqual(find('abs').$, { x: 15, y: 17, w: 10, h: 10 }, 'absolute: inside the padding box, out of the flow');

  const j = { type: 'view', height: 100, justify: 'between', children: [{ id: 'p', type: 'view', height: 10 }, { id: 'q', type: 'view', height: 10 }] };
  layout(j, 100, 100, env);
  assert.equal(j.children[1].$.y, 90, 'justify: between');
  ok('layout: padding, gap, row/column, flex shares, align, justify, absolute; text wraps with a measure');
}

{
  const eng = createEngine({ measureText });
  eng.setSize(300, 400);
  eng.render({ type: 'view', padding: 10, gap: 10, children: [
    { id: 'btn', type: 'view', height: 40, fill: '#0a84ff', pressedFill: '#00000022', radius: 8, onTap: 'h1', children: [{ type: 'text', text: 'Go', color: '#fff', align: 'center' }] },
    { id: 'name', type: 'input', placeholder: 'Your name', onChange: 'h2' },
    { id: 'list', type: 'scroll', height: 100, children: Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, type: 'view', height: 30, onTap: `t${i}` })) },
    { id: 'knob', type: 'circle', r: 10, onDrag: 'h3' },
  ] });
  const f = eng.frame(0);
  assert.equal(f.changed, true);
  assert(f.list.some(o => o.op === 'rect' && o.fill === '#0a84ff'), 'the button is drawn');
  assert(f.list.some(o => o.op === 'text' && o.text === 'Go'));
  assert(f.list.some(o => o.op === 'text' && o.text === 'Your name' && o.color === '#8e8e93'), 'an empty input shows its placeholder');
  assert(f.list.some(o => o.op === 'save' && o.clip), 'a scroll clips');
  assert.equal(eng.frame(16).changed, false, 'nothing changed → no new list');

  // a tap
  eng.pointer('down', 50, 20, 100);
  assert.deepEqual(eng.pointer('up', 52, 21, 180).map(e => [e.type, e.id, e.handler]), [['tap', 'btn', 'h1']]);
  // moving too far is not a tap
  eng.pointer('down', 50, 20, 200); eng.pointer('move', 50, 60, 220);
  assert.deepEqual(eng.pointer('up', 50, 60, 240), []);
  // an input: a tap focuses it (the host puts its own field there)
  const r = eng.nodeRect('name');
  eng.pointer('down', r.x + 5, r.y + 5, 300);
  const fo = eng.pointer('up', r.x + 5, r.y + 5, 330);
  assert.equal(fo[0].type, 'focus');
  assert.deepEqual(fo[0].rect, r);
  assert.equal(eng.focused, 'name');
  assert.deepEqual(eng.setText('name', 'Ada'), { type: 'change', id: 'name', handler: 'h2', value: 'Ada' });
  eng.blur();
  assert(eng.frame(400).list.some(o => o.op === 'text' && o.text === 'Ada'), 'typed text is drawn when the field closes');
  // scroll: drag up moves the content, taps inside still hit the right row
  const lr = eng.nodeRect('list');
  eng.pointer('down', 100, lr.y + 50, 500);
  eng.pointer('move', 100, lr.y + 20, 516);
  eng.pointer('move', 100, lr.y - 10, 532);
  eng.pointer('up', 100, lr.y - 10, 548);
  eng.frame(560);
  assert(eng.node('list').$scroll > 0, 'the list scrolled');
  const momentumBefore = eng.node('list').$scroll;
  eng.frame(600);
  assert(eng.node('list').$scroll >= momentumBefore, 'momentum carries on');
  for (let t = 600; t < 5000; t += 16) eng.frame(t);
  const top = eng.node('list').$scroll;
  assert(top <= 20 * 30 - 100, 'never past the end');
  eng.pointer('down', 100, lr.y + 5, 6000);
  const hitRow = eng.pointer('up', 100, lr.y + 5, 6050)[0];
  assert.equal(hitRow.handler, `t${Math.floor((top + 5) / 30)}`, 'a tap in a scrolled list hits the row under the finger');
  // drag
  const k = eng.nodeRect('knob');
  assert.equal(eng.pointer('down', k.x + 5, k.y + 5, 7000)[0].phase, 'start');
  const mv = eng.pointer('move', k.x + 25, k.y + 5, 7016)[0];
  assert.deepEqual([mv.type, mv.phase, mv.dx, mv.dy], ['drag', 'move', 20, 0]);
  assert.equal(eng.pointer('up', k.x + 25, k.y + 5, 7032)[0].phase, 'end');
  ok('engine: display list, no work when nothing changed, taps, slop, inputs focus / text, scroll with momentum and clamping, hits in a scrolled list, drags');
}

{
  const eng = createEngine({ measureText });
  eng.setSize(200, 200);
  eng.render({ type: 'view', children: [{ id: 's', type: 'sprite', x: 0, y: 0, w: 10, h: 10, fill: '#000000' }] });
  eng.frame(0);
  eng.tween('s', { x: 100, fill: '#ffffff', opacity: 0.5 }, 100, 'linear');
  eng.frame(1000); eng.frame(1050);
  const mid = eng.node('s');
  assert(Math.abs(mid.x - 50) < 1, `tween halfway: ${mid.x}`);
  assert.equal(mid.fill, '#808080ff');
  const end = eng.frame(1200);
  assert.equal(eng.node('s').x, 100);
  assert.equal(end.animating, true);
  assert.equal(eng.frame(1300).animating, false, 'done');
  eng.patch([{ id: 's', x: 20, rotate: 0.5 }]);
  const l = eng.frame(1400).list;
  assert(l.some(o => o.op === 'save' && o.transform?.rotate === 0.5), 'rotation → a transform');
  eng.patch([{ id: 's', remove: true }]);
  assert.equal(eng.frame(1500).list.length, 0, 'removed');
  ok('engine: tweens (numbers, colours, opacity), patches, transforms, removal');
}

{
  // Sound: synthesised with Web Audio — presets, specs, a looping tune, mute.
  const made = [];
  class Node0 { connect() {} }
  class Param { setValueAtTime() {} exponentialRampToValueAtTime() {} set value(v) { this.v = v; } get value() { return this.v; } }
  class Osc extends Node0 { constructor() { super(); this.frequency = new Param(); } start(t) { made.push({ t, type: this.type }); } stop() {} }
  class Gain extends Node0 { constructor() { super(); this.gain = new Param(); } }
  class AC { constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 8000; this.destination = new Node0(); }
    createGain() { return new Gain(); } createOscillator() { return new Osc(); }
    createBuffer(n, len) { return { getChannelData: () => new Float32Array(len) }; } createBufferSource() { const o = new Osc(); return o; } }
  const win = { ReactNativeWebView: { postMessage() {} }, addEventListener() {}, AudioContext: AC };
  const timers = [];
  new Function('window', 'setTimeout', 'setInterval', 'clearInterval', 'clearTimeout', RUNTIME_JS)(win, (f, ms) => { timers.push(f); return timers.length; }, setInterval, clearInterval, () => {});
  win.ui.sound('coin');
  assert.equal(made.length, 2, 'coin = two tones');
  win.ui.sound({ freq: 300, to: 600, ms: 100, wave: 'sine' });
  win.ui.sound('hit');
  assert.equal(made.length, 4);
  win.ui.music({ tracks: ['C4 E4 - G4:2', 'C3:4'] }, { bpm: 120 });
  assert.equal(made.length, 4 + 3 + 1, 'one bar scheduled: 3 notes + 1 bass (rests skipped)');
  assert.equal(timers.length, 1, 'the next bar is scheduled (looping)');
  win.ui.mute(true);
  win.ui.sound('tap');
  assert.equal(made.length, 8, 'muted: nothing plays');
  win.ui.music(false);
  ok('sound: ui.sound presets / specs, ui.music loops a multi-voice tune, ui.mute');
}

{
  // The runtime in a fake page: scene and patches go out, events come back.
  const sent = [];
  const listeners = {};
  const win = {
    ReactNativeWebView: { postMessage: m => sent.push(JSON.parse(m)) },
    addEventListener: (k, f) => { listeners[k] = f; },
  };
  new Function('window', 'setTimeout', 'setInterval', 'clearInterval', RUNTIME_JS)(win, setTimeout, setInterval, clearInterval);
  assert.equal(sent[0].kind, 'ready');
  const set = win.ui.app({ n: 0 }, (s, upd) => win.h('view', { padding: 8 },
    win.h('text', { id: 'label', text: `Count ${s.n}` }),
    win.h('view', { id: 'plus', onTap: () => upd({ n: s.n + 1 }) }, null, false)));
  void set;
  const first = sent.find(m => m.kind === 'render');
  assert.equal(first.tree.children[0].text, 'Count 0');
  const tok = first.tree.children[1].onTap;
  assert.match(tok, /^h\d+$/, 'functions cross as tokens');
  assert.equal(first.tree.children[1].children, undefined, 'null / false children dropped');
  win.__vexyUi({ kind: 'event', handler: tok, event: { type: 'tap' } });
  await new Promise(r => setTimeout(r, 5));
  const second = sent.filter(m => m.kind === 'render')[1];
  assert.equal(second.tree.children[0].text, 'Count 1', 'an event re-renders with the new state');
  win.ui.patch([{ id: 'label', text: 'x' }]); win.ui.patch([{ id: 'label', color: '#f00' }]);
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(sent.filter(m => m.kind === 'patch').pop().ops, [{ id: 'label', text: 'x' }, { id: 'label', color: '#f00' }], 'patches are batched');
  win.__vexyUi({ kind: 'event', handler: 'nope', event: {} });
  win.__vexyUi({ kind: 'size', w: 320, h: 500 });
  assert.deepEqual(win.ui.size, { w: 320, h: 500 });
  ok('runtime: app(state, view) renders, handlers as tokens, events re-render, patches batched, size');
}

{
  // A new canvas app: it builds as a canvas page, its scaffold renders, the engine lays it out.
  const { buildAppHtml, scaffoldCanvasFiles } = await import('../../src/services/apps/buildApp.js');
  const { checkApp } = await import('../../src/services/apps/inspect.js');
  const files = scaffoldCanvasFiles('Tapper');
  const b = buildAppHtml(files);
  assert.equal(b.engine, 'canvas');
  assert(b.html.indexOf('window.vexy.ui = ui') < b.html.indexOf('type="importmap"'), 'the runtime comes before the modules');
  assert.equal(checkApp(files).ok, true, checkApp(files).problems.join('; '));
  assert.equal(buildAppHtml({ 'index.html': '<p>' }).engine, 'web');

  const sent = [];
  const win = { ReactNativeWebView: { postMessage: m => sent.push(JSON.parse(m)) }, addEventListener: () => {} };
  new Function('window', 'setTimeout', 'setInterval', 'clearInterval', RUNTIME_JS)(win, setTimeout, setInterval, clearInterval);
  const main = files['src/main.js'].replace(/^import .*$/m, "const colors = { bg: '#000', fg: '#fff', muted: '#999', accent: '#0a84ff' };");
  new Function('ui', 'h', 'window', main)(win.ui, win.h, win);
  const tree = sent.find(m => m.kind === 'render').tree;
  const eng = createEngine({ measureText });
  eng.setSize(360, 640);
  eng.render(tree);
  const { list } = eng.frame(0);
  assert(list.some(o => o.op === 'text' && o.text === 'Tapped 0 times'));
  const btn = list.find(o => o.op === 'rect' && o.fill === '#0a84ff');
  assert(btn && Math.abs(btn.x + btn.w / 2 - 180) < 1, 'the button is centred');
  eng.pointer('down', btn.x + 10, btn.y + 10, 0);
  const ev = eng.pointer('up', btn.x + 10, btn.y + 10, 50)[0];
  win.__vexyUi({ kind: 'event', handler: ev.handler, event: ev });
  await new Promise(r => setTimeout(r, 5));
  assert.equal(sent.filter(m => m.kind === 'render').pop().tree.children[1].text, 'Tapped 1 times', 'a tap on the canvas reaches the app and it redraws');
  ok('canvas apps: built with the runtime first, the scaffold checks clean, renders, lays out centred, and a tap round-trips');
}

{
  // Templates: each checks clean; the canvas ones run in the runtime and draw.
  const { TEMPLATES } = await import('../../src/services/apps/templates.js');
  const { checkApp } = await import('../../src/services/apps/inspect.js');
  const { buildAppHtml } = await import('../../src/services/apps/buildApp.js');
  for (const [name, make] of Object.entries(TEMPLATES)) {
    const files = make('Test');
    const c = checkApp(files);
    assert.equal(c.ok, true, `${name}: ${c.problems.join('; ')}`);
    // Round 157: the card maker is a web page (and a tool) like synth.
    assert.equal(buildAppHtml(files).engine, name === 'synth' || name === 'card' ? 'web' : name === 'bevy' ? 'bevy' : 'canvas', name);
  }
  // Run a canvas template's modules: inline the @app imports into one script.
  const runTemplate = (files) => {
    const sent = [];
    const win = { ReactNativeWebView: { postMessage: m => sent.push(JSON.parse(m)) }, addEventListener: () => {} };
    new Function('window', 'setTimeout', 'setInterval', 'clearInterval', RUNTIME_JS)(win, setTimeout, setInterval, clearInterval);
    const order = ['src/theme.js', ...Object.keys(files).filter(p => p.startsWith('src/lib/')).sort(), 'src/main.js'];
    const code = order.map(p => files[p].replace(/^import .*$/gm, '').replace(/^export (const|function|let) /gm, '$1 ').replace(/^export /gm, '')).join('\n');
    new Function('ui', 'h', 'window', code)(win.ui, win.h, win);
    return { sent, win };
  };
  const board = runTemplate(TEMPLATES.board('Chess'));
  const tree = board.sent.find(m => m.kind === 'render').tree;
  const eng = createEngine({ measureText });
  eng.setSize(360, 640);
  eng.render(tree);
  const list = eng.frame(0).list;
  assert.equal(list.filter(o => o.op === 'text' && /[♚♛♜♝♞♟]/.test(o.text)).length, 32, 'the board draws 32 pieces');
  const game = runTemplate(TEMPLATES.game('Catch'));
  game.win.__vexyUi({ kind: 'size', w: 360, h: 640 });
  await new Promise(r => setTimeout(r, 60));
  game.win.ui.stop();
  assert(game.sent.some(m => m.kind === 'render'), 'the game renders once it knows its size');
  assert(game.sent.some(m => m.kind === 'patch' && m.ops.some(o => o.id === 'dot')), 'and then patches what moves');
  ok('templates: game, board, synth check clean; the board draws 32 pieces; the game renders on size and patches per tick');
}

// ── Skia drawing never trusts the app's numbers ────────────────────────────
{
  const { drawList, fontFor } = await import('../../src/engine/skiaDraw.js');
  globalThis.__skiaRecord = [];
  const pic = drawList([
    { op: 'save', clip: { x: 0, y: 0, w: 100, h: 100, r: 4 } },
    { op: 'rect', x: NaN, y: undefined, w: -5, h: 20, r: Infinity, fill: '#ff0000' },
    { op: 'text', text: undefined, x: 1, y: 2, size: NaN },
    { op: 'text', text: 'a long label here', x: 1, y: 2, size: 10, maxW: 20 },
    null,
    { op: 'restore' }, { op: 'restore' }, { op: 'restore' },   // more restores than saves
    { op: 'save' },                                              // and a save never restored
    { op: 'image', src: 42, x: 0, y: 0, w: 10, h: 10 },
  ], NaN, 300);
  const rec = globalThis.__skiaRecord;
  globalThis.__skiaRecord = null;
  assert(pic && pic.recorded > 0);
  const saves = rec.filter(r => r[0] === 'save').length;
  const restores = rec.filter(r => r[0] === 'restore').length;
  assert.equal(saves, restores, 'saves and restores balance whatever the list says');
  const rr = rec.find(r => r[0] === 'drawRRect')[1];
  assert(Number.isFinite(rr.x) && Number.isFinite(rr.y) && rr.width === 0 && Number.isFinite(rr.rx), 'NaN / negative / Infinity become safe numbers');
  const texts = rec.filter(r => r[0] === 'drawText');
  assert.equal(texts.length, 1, 'empty text is skipped');
  assert(texts[0][1].length < 'a long label here'.length && texts[0][1].length >= 1, 'long text is fitted');
  assert.equal(fontFor(NaN).size, 15);
  assert.equal(fontFor(99999).size, 400);
  ok('skia drawing: bad numbers, empty text and unbalanced save/restore from an app never reach Skia');
}
