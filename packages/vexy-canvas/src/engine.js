/**
 * The engine: a scene in, a display list and events out.
 *
 *   const eng = createEngine({ measureText(text, style) → { width, height } })
 *   eng.setSize(w, h)
 *   eng.render(tree)                 replace the scene
 *   eng.patch([{ id, ...props }])    change nodes ({ id, remove: true } removes;
 *                                    { id, children: [...] } replaces children)
 *   eng.tween(id, props, ms, ease)   numbers and colours, frame by frame
 *   eng.frame(now) → { list, changed, animating }
 *   eng.pointer('down'|'move'|'up', x, y, now) → events
 *        { type: 'tap', id, handler }  { type: 'drag', id, handler, dx, dy, x, y, phase }
 *        { type: 'focus', id, rect, value, placeholder } (an input was tapped)
 *   eng.setText(id, value)           the host's text field typed into an input
 *   eng.nodeRect(id) → { x, y, w, h }
 *
 * Handlers are opaque strings (the app runtime maps them to functions), so a
 * scene is plain data and can cross any boundary.
 */
import { layout, lineHeightOf, textStyle } from './layout';
import { lerpColor, isColor, EASES } from './util';
import { validateTree } from './validate';

const TAP_SLOP = 10;
const TAP_MS = 600;

export function createEngine({ measureText }) {
  const env = { measureText };
  let root = null;
  let size = { w: 360, h: 640 };
  let dirty = true;
  let list = [];
  const byId = new Map();
  const tweens = [];
  let auto = 0;
  let press = null;     // { node, x, y, t, moved, scroll }
  let focus = null;
  let debug = { bounds: false };

  const index = (n, parent) => {
    if (!n || typeof n !== 'object') return;
    if (n.id == null) { auto += 1; n.id = `_${auto}`; }
    n.$parent = parent;
    byId.set(String(n.id), n);
    (n.children || []).forEach(c => index(c, n));
  };
  const reindex = () => { byId.clear(); index(root, null); };

  // Problems in the scene the app sent (validate.js), checked on every
  // render / patch — the host shows them in the app's console.
  let problems = [];
  const check = () => { try { problems = root ? validateTree(root) : []; } catch { problems = []; } };

  function render(tree) {
    // Scroll offsets survive a re-render (same ids).
    const keep = new Map();
    byId.forEach((n, id) => { if (n.type === 'scroll' && n.$scroll) keep.set(id, n.$scroll); });
    root = clone(tree);
    reindex();
    keep.forEach((v, id) => { const n = byId.get(id); if (n) n.$scroll = v; });
    check();
    dirty = true;
  }

  function patch(ops) {
    for (const op of ops || []) {
      const n = byId.get(String(op.id));
      if (!n) continue;
      if (op.remove) {
        const p = n.$parent;
        if (p) p.children = (p.children || []).filter(c => c !== n);
        dirty = true; continue;
      }
      for (const [k, v] of Object.entries(op)) {
        if (k === 'id') continue;
        if (k === 'children') { n.children = clone(v); (n.children || []).forEach(c => index(c, n)); }
        else n[k] = v;
      }
      dirty = true;
    }
    reindex();
    // Only what this patch touched (a game patches every frame: the whole
    // tree each time would cost more than the frame).
    if (root) {
      try {
        const touched = (ops || []).map(op => byId.get(String(op.id))).filter(Boolean);
        const found = touched.flatMap(n => validateTree(n));
        // The touched nodes' old problems go (matched by component: type#id),
        // their current ones come in.
        const names = new Set();
        const collect = (n) => { if (!n || typeof n !== 'object') return; names.add(`${n.type || '?'}${n.id != null && !String(n.id).startsWith('_') ? `#${n.id}` : ''}`); (n.children || []).forEach(collect); };
        touched.forEach(collect);
        problems = [...problems.filter(d => !names.has(d.component)), ...found].slice(-40);
      } catch { /* the checker never breaks a frame */ }
    }
  }

  function tween(id, to, ms = 300, ease = 'out') {
    const n = byId.get(String(id));
    if (!n) return;
    const from = {};
    for (const k of Object.keys(to)) from[k] = n[k] ?? (k === 'opacity' || k === 'scale' ? 1 : 0);
    // A new tween of the same props replaces the old one.
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].n === n && Object.keys(to).some(k => k in tweens[i].to)) tweens.splice(i, 1);
    tweens.push({ n, from, to, ms: Math.max(1, ms), t0: null, ease: EASES[ease] || EASES.out });
  }

  function step(now) {
    let moving = false;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      if (tw.t0 == null) tw.t0 = now;
      const k = Math.min(1, (now - tw.t0) / tw.ms);
      const e = tw.ease(k);
      for (const [p, v] of Object.entries(tw.to)) {
        const a = tw.from[p];
        tw.n[p] = isColor(v) ? lerpColor(a, v, e) : a + (v - a) * e;
      }
      dirty = true; moving = true;
      if (k >= 1) tweens.splice(i, 1);
    }
    // Scroll momentum.
    byId.forEach((n) => {
      if (n.type !== 'scroll' || !n.$vel) return;
      if (press?.scroll === n) return;
      const dt = Math.min(48, now - (n.$t || now)) || 16;
      n.$t = now;
      n.$scroll = clampScroll(n, (n.$scroll || 0) - n.$vel * dt);
      n.$vel *= Math.pow(0.995, dt);
      if (Math.abs(n.$vel) < 0.02) n.$vel = 0;
      dirty = true; moving = true;
    });
    return moving;
  }

  const clampScroll = (n, v) => Math.max(0, Math.min(Math.max(0, (n.$content || 0) - (n.$?.h || 0)), v));

  function frame(now = 0) {
    const animating = step(now);
    if (!dirty || !root) return { list, changed: false, animating };
    layout(root, size.w, size.h, env);
    list = [];
    draw(root, list, 1);
    dirty = false;
    return { list, changed: true, animating };
  }

  function draw(n, out, alpha) {
    if (!n || n.visible === false || !n.$) return;
    const { x, y, w, h } = n.$;
    const a = alpha * (n.opacity ?? 1);
    if (a <= 0.001) return;
    const tf = (n.scale != null && n.scale !== 1) || n.rotate;
    const clip = n.type === 'scroll' || n.clip;
    if (tf || clip) out.push({ op: 'save', clip: clip ? { x, y, w, h, r: n.radius || 0 } : null, transform: tf ? { cx: x + w / 2, cy: y + h / 2, scale: n.scale ?? 1, rotate: n.rotate || 0 } : null });
    switch (n.type) {
      case 'text': {
        const lh = lineHeightOf(n);
        const st = textStyle(n);
        const pl = typeof n.padding === 'number' ? n.padding : 0;
        (n.$lines || []).forEach((line, i) => {
          const lw = measureText(line, st).width;
          const tx = n.align === 'center' ? x + (w - lw) / 2 : n.align === 'right' ? x + w - pl - lw : x + pl;
          out.push({ op: 'text', x: tx, y: y + pl + i * lh + lh * 0.78, text: line, size: st.size, weight: st.weight, family: st.family, color: n.color || '#111', alpha: a });
        });
        break;
      }
      case 'line': {
        // Round 122: a straight line, or an arrow (arrow: true — a head at the end): for a board's
        // arrows, a chart's axes, a path drawn in a game.
        const e = n.$ends || { x1: x, y1: y, x2: x + w, y2: y + h };
        out.push({ op: 'line', ...e, color: n.color || n.stroke || '#888', width: n.width ?? n.strokeWidth ?? 2, arrow: !!n.arrow, dash: n.dash || null, alpha: a });
        break;
      }
      // Round 123: a vector shape (SVG path data) — icons, chess pieces, charts — crisp at any size;
      // strokeWidth is in the path's own units (it scales with it).
      case 'path': {
        const [vw, vh] = Array.isArray(n.view) ? n.view : [100, 100];
        out.push({ op: 'path', x, y, w, h, d: String(n.d || ''), vw, vh, fill: n.fill || null, stroke: n.stroke || null, strokeWidth: n.strokeWidth ?? 1, join: n.join || 'round', alpha: a });
        break;
      }
      case 'circle':
        out.push({ op: 'circle', cx: x + w / 2, cy: y + h / 2, r: w / 2, fill: n.fill || n.color || '#888', stroke: n.stroke || null, strokeWidth: n.strokeWidth || 1, alpha: a });
        break;
      case 'image': case 'sprite':
        if (n.src || n.uri) out.push({ op: 'image', x, y, w, h, src: n.src || n.uri, fit: n.fit || 'cover', radius: n.radius || 0, alpha: a });
        else out.push({ op: 'rect', x, y, w, h, r: n.radius || 0, fill: n.fill || n.color || '#888', alpha: a });
        break;
      case 'input': {
        const focused = focus === n;
        out.push({ op: 'rect', x, y, w, h, r: n.radius ?? 10, fill: n.fill || '#ffffff', stroke: focused ? (n.focusColor || '#0a84ff') : (n.stroke || '#c7c7cc'), strokeWidth: focused ? 2 : 1, alpha: a });
        // While the native field is over it, the host draws the text.
        if (!focused) {
          const st = textStyle(n);
          const shown = n.value ? (n.secure ? '•'.repeat(String(n.value).length) : String(n.value)) : (n.placeholder || '');
          out.push({ op: 'text', x: x + 12, y: y + h / 2 + st.size * 0.36, text: shown, size: st.size, weight: st.weight, color: n.value ? (n.color || '#111') : (n.placeholderColor || '#8e8e93'), alpha: a, maxW: w - 24 });
        }
        break;
      }
      default:
        if (n.fill || n.stroke) out.push({ op: 'rect', x, y, w, h, r: n.radius || 0, fill: n.fill || null, stroke: n.stroke || null, strokeWidth: n.strokeWidth || 1, alpha: a });
        if (n.pressedFill && press?.node === n && !press.moved) out.push({ op: 'rect', x, y, w, h, r: n.radius || 0, fill: n.pressedFill, alpha: a });
    }
    (n.children || []).forEach(c => draw(c, out, a));
    // Developer: every laid-out box outlined.
    if (debug.bounds) out.push({ op: 'rect', x, y, w, h, r: 0, fill: null, stroke: '#ff2d55', strokeWidth: 1, alpha: 0.7 });
    if (tf || clip) out.push({ op: 'restore' });
  }

  /** The topmost node at (x, y) that takes touches (a handler, an input, a scroll). */
  function hit(x, y) {
    let found = null;
    const walk = (n, clipRect) => {
      if (!n || n.visible === false || !n.$ || n.touchable === false) return;
      const { x: nx, y: ny, w, h } = n.$;
      const inside = x >= nx && x <= nx + w && y >= ny && y <= ny + h;
      const inClip = !clipRect || (x >= clipRect.x && x <= clipRect.x + clipRect.w && y >= clipRect.y && y <= clipRect.y + clipRect.h);
      if (inside && inClip && (n.onTap || n.onDrag || n.type === 'input' || n.type === 'scroll')) found = n;
      const nextClip = n.type === 'scroll' || n.clip ? { x: nx, y: ny, w, h } : clipRect;
      (n.children || []).forEach(c => walk(c, nextClip));
    };
    walk(root, null);
    return found;
  }
  const scrollOf = (n) => { let p = n; while (p && p.type !== 'scroll') p = p.$parent; return p; };

  function pointer(type, x, y, now = 0) {
    const ev = [];
    if (type === 'down') {
      const n = hit(x, y);
      press = n ? { node: n, x, y, t: now, lx: x, ly: y, lt: now, moved: false, scroll: n.onDrag ? null : scrollOf(n) } : null;
      if (press?.scroll) { press.scroll.$vel = 0; }
      if (press?.node?.pressedFill) dirty = true;
      if (press?.node?.onDrag) ev.push({ type: 'drag', id: press.node.id, handler: press.node.onDrag, phase: 'start', x, y, dx: 0, dy: 0 });
      return ev;
    }
    if (!press) return ev;
    const dx = x - press.x; const dy = y - press.y;
    if (type === 'move') {
      if (!press.moved && Math.hypot(dx, dy) > TAP_SLOP) { press.moved = true; dirty = true; }
      if (press.node.onDrag) ev.push({ type: 'drag', id: press.node.id, handler: press.node.onDrag, phase: 'move', x, y, dx, dy });
      else if (press.scroll && press.moved) {
        const s = press.scroll;
        const dt = Math.max(1, now - press.lt);
        s.$vel = (y - press.ly) / dt;   // px per ms (content moves with the finger)
        s.$scroll = clampScroll(s, (s.$scroll || 0) - (y - press.ly));
        dirty = true;
      }
      press.lx = x; press.ly = y; press.lt = now;
      return ev;
    }
    if (type === 'up' || type === 'cancel') {
      const n = press.node;
      if (n.onDrag) ev.push({ type: 'drag', id: n.id, handler: n.onDrag, phase: 'end', x, y, dx, dy });
      else if (type === 'up' && !press.moved && now - press.t < TAP_MS) {
        if (n.type === 'input') {
          focus = n; dirty = true;
          ev.push({ type: 'focus', id: n.id, rect: { ...n.$ }, value: String(n.value ?? ''), placeholder: n.placeholder || '', secure: !!n.secure, size: n.size || 15, multiline: !!n.multiline, keyboard: n.keyboard || 'default' });
        } else if (n.onTap) ev.push({ type: 'tap', id: n.id, handler: n.onTap, x, y });
      } else if (press.scroll) press.scroll.$t = now;
      if (n.pressedFill) dirty = true;
      press = null;
    }
    return ev;
  }

  function blur() { if (focus) { focus = null; dirty = true; } }
  function setText(id, value) {
    const n = byId.get(String(id));
    if (n) { n.value = value; dirty = true; }
    return n?.onChange ? { type: 'change', id, handler: n.onChange, value } : null;
  }

  return {
    render, patch, tween, frame, pointer, setText, blur,
    setDebug(d) { debug = { ...debug, ...(d || {}) }; dirty = true; },
    setSize(w, h) { if (w !== size.w || h !== size.h) { size = { w, h }; dirty = true; } },
    nodeRect: (id) => { const n = byId.get(String(id)); return n?.$ ? { ...n.$ } : null; },
    node: (id) => byId.get(String(id)) || null,
    get focused() { return focus?.id ?? null; },
    get size() { return { ...size }; },
    /** The scene's current problems (validate.js), newest last. */
    get problems() { return problems; },
  };
}

function clone(v) {
  if (Array.isArray(v)) return v.map(clone);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) if (k[0] !== '$') o[k] = clone(x);
    return o;
  }
  return v;
}
