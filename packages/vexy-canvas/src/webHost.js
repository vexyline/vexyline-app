/**
 * The WEB HOST of a drawn app (round 31 L3): what the phone does with Skia,
 * done in a plain browser with a <canvas> — so a drawn app exported as one
 * .html page runs anywhere (it was a blank page: its logic sent scenes to a
 * host that was not there).
 *
 * Bundled into src/generated/canvasWebHost.js (scripts/build-canvas-web.js)
 * and put before the app's runtime by appPage.standalonePage(). Inside the
 * app (a React Native web view is there) it does nothing.
 *
 *   scenes in (render / patch / tween) → the engine → a display list →
 *   Canvas 2D; pointer events → the engine → handlers back to the app;
 *   an input field → a real <input> over it; window.vexy: storage in
 *   localStorage, the rest answers politely (no notes, no workflows here).
 */
import { arrowHead } from './util';
import { createEngine } from './engine';

(function webHost() {
  if (typeof window === 'undefined' || window.ReactNativeWebView) return;
  const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;touch-action:none;display:block';
  const ctx = canvas.getContext('2d');
  const fontCss = (st) => `${st.weight === 'bold' ? 'bold' : (st.weight || 'normal')} ${st.size || 15}px ${st.family ? `"${st.family}", ` : ''}system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const measureText = (text, st) => { ctx.font = fontCss(st); return { width: ctx.measureText(String(text)).width, height: (st.size || 15) * 1.3 }; };
  const eng = createEngine({ measureText });
  const images = new Map();
  const paths = new Map();   // SVG path data → Path2D
  let ready = false;
  let lastList = null;
  let raf = 0;
  const send = (m) => { try { if (window.__vexyUi) window.__vexyUi(m); } catch (e) { console.error(e); } };

  const n = (v) => (Number.isFinite(+v) ? +v : 0);
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(n(x), n(y), Math.max(0, n(w)), Math.max(0, n(h)), Math.max(0, n(r)));
    else ctx.rect(n(x), n(y), Math.max(0, n(w)), Math.max(0, n(h)));
  }
  function image(src) {
    let im = images.get(src);
    if (!im) { im = new Image(); im.onload = () => { if (lastList) draw(lastList); }; im.src = src; images.set(src, im); }
    return im.complete && im.naturalWidth ? im : null;
  }
  function draw(list) {
    const { w, h } = eng.size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let depth = 0;
    for (const o of list || []) {
      try {
        ctx.globalAlpha = o.alpha ?? 1;
        switch (o.op) {
          case 'save':
            ctx.save(); depth += 1;
            if (o.transform) {
              const t = o.transform;
              ctx.translate(n(t.cx), n(t.cy));
              if (n(t.rotate)) ctx.rotate(n(t.rotate));
              if (t.scale != null && n(t.scale) !== 1) ctx.scale(n(t.scale), n(t.scale));
              ctx.translate(-n(t.cx), -n(t.cy));
            }
            if (o.clip) { rr(o.clip.x, o.clip.y, o.clip.w, o.clip.h, o.clip.r); ctx.clip(); }
            break;
          case 'restore': if (depth > 0) { ctx.restore(); depth -= 1; } break;
          case 'rect':
            rr(o.x, o.y, o.w, o.h, o.r);
            if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
            if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeWidth || 1; ctx.stroke(); }
            break;
          case 'line': {
            const [ax, ay, bx, by] = [n(o.x1), n(o.y1), n(o.x2), n(o.y2)];
            ctx.strokeStyle = o.color; ctx.fillStyle = o.color; ctx.lineWidth = o.width || 2; ctx.lineCap = 'round';
            ctx.setLineDash(o.dash ? [o.dash, o.dash] : []);
            const hd = arrowHead(ax, ay, bx, by, o.width || 2);
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(o.arrow ? hd.bx : bx, o.arrow ? hd.by : by); ctx.stroke();
            ctx.setLineDash([]);
            if (o.arrow) { ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(hd.lx, hd.ly); ctx.lineTo(hd.rx, hd.ry); ctx.closePath(); ctx.fill(); }
            break;
          }
          case 'path': {
            // Round 123: SVG path data, scaled from its view box to the node (Path2D, cached).
            let p = paths.get(o.d);
            if (!p) { try { p = new Path2D(o.d); } catch { p = null; } paths.set(o.d, p); if (paths.size > 500) paths.delete(paths.keys().next().value); }
            if (!p) break;
            ctx.save();
            ctx.translate(n(o.x), n(o.y)); ctx.scale(n(o.w) / (o.vw || 100), n(o.h) / (o.vh || 100));
            if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(p); }
            if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeWidth || 1; ctx.lineJoin = o.join || 'round'; ctx.lineCap = 'round'; ctx.stroke(p); }
            ctx.restore();
            break;
          }
          case 'circle':
            ctx.beginPath(); ctx.arc(n(o.cx), n(o.cy), Math.max(0, n(o.r)), 0, Math.PI * 2);
            if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
            if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeWidth || 1; ctx.stroke(); }
            break;
          case 'text': {
            let text = o.text == null ? '' : String(o.text);
            if (!text) break;
            ctx.font = fontCss({ size: o.size, weight: o.weight, family: o.family });
            if (n(o.maxW) > 0) while (text.length > 1 && ctx.measureText(text).width > o.maxW) text = text.slice(0, -1);
            ctx.fillStyle = o.color || '#111';
            ctx.fillText(text, n(o.x), n(o.y));
            break;
          }
          case 'image': {
            const im = typeof o.src === 'string' && o.src ? image(o.src) : null;
            if (!im) { rr(o.x, o.y, o.w, o.h, o.radius); ctx.fillStyle = '#88888833'; ctx.fill(); break; }
            ctx.save();
            if (o.radius) { rr(o.x, o.y, o.w, o.h, o.radius); ctx.clip(); }
            let sx = 0; let sy = 0; let sw = im.naturalWidth; let sh = im.naturalHeight;
            if (o.fit === 'cover') { const k = Math.max(o.w / sw, o.h / sh); const cw = o.w / k; const ch = o.h / k; sx = (sw - cw) / 2; sy = (sh - ch) / 2; sw = cw; sh = ch; }
            ctx.drawImage(im, sx, sy, sw, sh, n(o.x), n(o.y), n(o.w), n(o.h));
            ctx.restore();
            break;
          }
          default: break;
        }
      } catch (e) { /* one bad item is skipped, never the frame */ }
    }
    while (depth-- > 0) ctx.restore();
    ctx.globalAlpha = 1;
  }

  function frame() {
    raf = 0;
    let f;
    try { f = eng.frame(performance.now()); } catch (e) { showError(String(e && e.message || e)); return; }
    if (f.changed) { lastList = f.list; draw(f.list); }
    if (f.animating) schedule();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }

  function resize() {
    const w = window.innerWidth; const h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    eng.setSize(w, h);
    if (ready) send({ kind: 'size', w, h });
    if (lastList) draw(lastList);
    schedule();
  }

  let errBox = null;
  function showError(text) {
    if (!errBox) { errBox = document.createElement('div'); errBox.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;padding:10px;border:1px solid #d33;border-radius:12px;background:#fff;color:#111;font:13px system-ui;white-space:pre-wrap;z-index:9'; document.body.appendChild(errBox); }
    errBox.textContent = text;
  }

  // The text field: a real <input> over the engine's input.
  let field = null;
  function openField(ev) {
    closeField();
    field = document.createElement('input');
    field.type = ev.secure ? 'password' : 'text';
    field.value = ev.value || ''; field.placeholder = ev.placeholder || '';
    const r = ev.rect;
    field.style.cssText = `position:fixed;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;font-size:${ev.size || 15}px;padding:0 12px;box-sizing:border-box;border:2px solid #0a84ff;border-radius:10px;outline:none;z-index:5`;
    field.oninput = () => dispatch([eng.setText(ev.id, field.value)]);
    field.onblur = () => closeField();
    field.onkeydown = (e) => { if (e.key === 'Enter') field.blur(); };
    document.body.appendChild(field);
    setTimeout(() => field && field.focus(), 0);
  }
  function closeField() { if (!field) return; const f = field; field = null; f.remove(); eng.blur(); schedule(); }

  function dispatch(events) {
    for (const ev of events || []) {
      if (!ev) continue;
      if (ev.type === 'focus') { openField(ev); continue; }
      if (ev.handler) send({ kind: 'event', handler: ev.handler, event: ev });
    }
    schedule();
  }
  const pos = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener('pointerdown', (e) => { window.vexy?.ui?.__unlock?.(); canvas.setPointerCapture?.(e.pointerId); const [x, y] = pos(e); dispatch(eng.pointer('down', x, y, performance.now())); });
  canvas.addEventListener('pointermove', (e) => { if (!e.buttons && e.pointerType === 'mouse') return; const [x, y] = pos(e); dispatch(eng.pointer('move', x, y, performance.now())); });
  canvas.addEventListener('pointerup', (e) => { const [x, y] = pos(e); dispatch(eng.pointer('up', x, y, performance.now())); });

  // What the app's runtime posts (it thinks it is in the app's web view).
  window.ReactNativeWebView = {
    postMessage(s) {
      let m; try { m = JSON.parse(s); } catch { return; }
      if (m.vexyUi) {
        if (m.kind === 'ready') { ready = true; send({ kind: 'size', w: eng.size.w, h: eng.size.h }); return; }
        if (m.kind === 'error') { showError(`${m.file ? `${m.file}${m.line ? `:${m.line}` : ''}\n` : ''}${m.message}`); return; }
        try {
          if (m.kind === 'render') { eng.render(m.tree); if (errBox) { errBox.remove(); errBox = null; } }
          else if (m.kind === 'patch') eng.patch(m.ops);
          else if (m.kind === 'tween') eng.tween(m.id, m.props || {}, m.ms, m.ease);
          const p = eng.problems || [];
          if (p.length) console.warn('[scene]', p.map(d => `${d.path}: ${d.property} is ${d.received}, expected ${d.expected}`).join('\n'));
        } catch (e) { showError(`The app sent a scene the engine could not use: ${e && e.message || e}`); }
        schedule();
        return;
      }
      if (m.vexy) answer(m);
    },
  };

  // window.vexy outside Vexyline: storage in this browser, the rest politely empty.
  const store = (k) => `vexy:${location.pathname}:${k}`;
  function answer(m) {
    const a = m.args || [];
    let value = null;
    try {
      if (m.method === 'storage.get') value = JSON.parse(localStorage.getItem(store(a[0])) || 'null');
      else if (m.method === 'storage.set') { localStorage.setItem(store(a[0]), JSON.stringify(a[1] ?? null)); value = true; }
      else if (m.method === 'storage.remove') { localStorage.removeItem(store(a[0])); value = true; }
      else if (m.method === 'storage.keys') value = Object.keys(localStorage).filter(k => k.startsWith(store(''))).map(k => k.slice(store('').length));
      else if (m.method === 'notify') console.log('[vexy]', a[0]);
    } catch { value = null; }
    setTimeout(() => window.__vexyReply && window.__vexyReply(m.id, true, value), 0);
  }
  if (!window.vexy) {
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const call = (method) => (...args) => new Promise((res) => { const id = `w${Math.random().toString(36).slice(2)}`; const prev = window.__vexyReply; window.__vexyReply = (i, ok, v) => { if (i === id) { window.__vexyReply = prev; res(v); } else if (prev) prev(i, ok, v); }; answer({ id, method, args }); });
    window.vexy = {
      version: 1, outside: true,
      theme: { dark, colors: dark ? { bg: '#0c0c0f', fg: '#f0efe8', muted: '#9a9aa5', accent: '#00e5a0', border: '#2a2a33', card: '#16161c' } : { bg: '#ffffff', fg: '#111111', muted: '#666666', accent: '#0a84ff', border: '#dddddd', card: '#f4f4f4' } },
      storage: { get: call('storage.get'), set: call('storage.set'), remove: call('storage.remove'), keys: call('storage.keys') },
      notify: call('notify'), ask: async () => null, runWorkflow: async () => null, pickFile: async () => null, saveFile: async () => null,
      screen: { full: true, edgeToEdge: false, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
      app: { info: async () => ({ id: 'web', title: document.title }), stats: async () => ({ launches: 1, totalSeconds: 0 }) },
    };
  }

  const mount = () => {
    if (!document.body) return;
    document.body.style.margin = '0';
    document.body.appendChild(canvas);
    resize();
  };
  window.addEventListener('resize', resize);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
}());
