/**
 * Snapshot rendering for the Notebook graph — the geometry, pure (tested in
 * tests/node/maps.test.mjs).
 *
 * WHY: scaling a whole-world SVG made Android re-rasterize every path and
 * text at the zoomed size on every frame — the closer the zoom, the worse.
 * Instead the graph is drawn for ONE camera (a "snapshot"): only the visible
 * region (+ a margin), in screen pixels, with fixed-size dots and labels.
 * During a gesture that drawing is only transformed (UI thread, no React,
 * no SVG work); when the gesture ends it is redrawn once, crisp.
 *
 * Coordinates: screen = o + k·world (camera { k, ox, oy }). The snapshot view
 * spans the screen plus `margin` on every side; local = screen + margin.
 */

/** The transform that maps the snapshot (drawn at camera s) onto camera c. */
export function relativeTransform(c, s, { mx, my, w3, h3 }) {
  'worklet';
  const r = c.k / s.k;
  // React Native scales a view around its centre: compensate explicitly.
  const tx = c.ox - r * mx - r * s.ox + mx - w3 / 2 + r * (w3 / 2);
  const ty = c.oy - r * my - r * s.oy + my - h3 / 2 + r * (h3 / 2);
  return { tx, ty, scale: r };
}

/** Where a world point lands inside the snapshot view. */
export const toLocal = (p, s, mx, my) => ({ x: s.ox + s.k * p.x + mx, y: s.oy + s.k * p.y + my });

const circle = (x, y, r) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${(2 * r).toFixed(1)} 0a${r} ${r} 0 1 0 ${(-2 * r).toFixed(1)} 0`;

/** On-screen radius: grows with connections, never a speck, never a blob. */
export function screenRadius(drawn, n) {
  const deg = drawn.degree.get(n.id) || 0;
  return n.type === 'artifact' ? Math.min(13, 6 + Math.sqrt(deg) * 1.6) : Math.min(8, 3.5 + Math.sqrt(deg) * 0.9);
}

/**
 * Labels that do not overlap: best candidates first, each claims the cells it
 * covers on a coarse grid. → the accepted ones.
 */
export function placeLabels(cands, { cellW = 90, cellH = 16, max = 40 } = {}) {
  const taken = new Set();
  const out = [];
  for (const l of cands) {
    if (out.length >= max) break;
    const w = Math.min(220, 7 * l.text.length + 6);
    const x0 = Math.floor(l.x / cellW); const x1 = Math.floor((l.x + w) / cellW);
    const y0 = Math.floor((l.y - 8) / cellH); const y1 = Math.floor((l.y + 8) / cellH);
    let free = true;
    for (let gx = x0; gx <= x1 && free; gx++) for (let gy = y0; gy <= y1; gy++) if (taken.has(`${gx},${gy}`)) { free = false; break; }
    if (!free && !l.force) continue;
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) taken.add(`${gx},${gy}`);
    out.push(l);
  }
  return out;
}

/**
 * Everything to draw for one camera, culled to the snapshot region.
 * → { links, topics, groups: [[color, d]], labels: [{ id, x, y, text, entry }], drawnNodes }
 */
export function snapshotGeometry(drawn, s, { w, h, mx, my, colorOf }) {
  const W = w + 2 * mx; const H = h + 2 * my;
  const inRegion = (q) => q.x >= -20 && q.x <= W + 20 && q.y >= -20 && q.y <= H + 20;
  const local = new Map();
  for (const n of drawn.nodes) {
    const p = drawn.pos.get(n.id); if (!p) continue;
    local.set(n.id, toLocal(p, s, mx, my));
  }
  let links = '';
  for (const l of drawn.links) {
    const a = local.get(l.a); const b = local.get(l.b);
    if (!a || !b || (!inRegion(a) && !inRegion(b))) continue;
    links += `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  let topics = '';
  const byColor = new Map();
  const cands = [];
  let drawnNodes = 0;
  for (const n of drawn.nodes) {
    const q = local.get(n.id);
    if (!q || !inRegion(q)) continue;
    drawnNodes += 1;
    const r = screenRadius(drawn, n);
    if (n.type === 'artifact') {
      const col = colorOf(n);
      byColor.set(col, (byColor.get(col) || '') + circle(q.x, q.y, r));
    } else topics += circle(q.x, q.y, r);
    // Labels only for what is actually on screen (not the margin).
    const onScreen = q.x >= mx && q.x <= mx + w && q.y >= my && q.y <= my + h;
    if (onScreen && (n.type === 'artifact' || s.k >= 1.2)) {
      cands.push({ id: n.id, x: q.x + r + 4, y: q.y, text: String(n.title || '').slice(0, 28), entry: n.type === 'artifact', rank: (drawn.degree.get(n.id) || 0) + (n.type === 'artifact' ? 1000 : 0) });
    }
  }
  cands.sort((a, b) => b.rank - a.rank);
  return { links, topics, groups: [...byColor.entries()], labels: placeLabels(cands, { max: s.k < 0.5 ? 14 : s.k < 1 ? 26 : 40 }), drawnNodes };
}

/** The selection, in the same snapshot space: the node, its strongest neighbours, their links and labels. */
export function focusGeometry(drawn, focus, s, { mx, my, colorOf, maxNeighbors = 60 }) {
  const p = drawn.pos.get(focus);
  if (!p) return null;
  const me = toLocal(p, s, mx, my);
  const near = [...(drawn.neighbors.get(focus) || [])]
    .sort((a, b) => (drawn.degree.get(b) || 0) - (drawn.degree.get(a) || 0)).slice(0, maxNeighbors);
  let links = '';
  const dots = [];
  const cands = [];
  for (const id of [focus, ...near]) {
    const n = drawn.byId.get(id); const q0 = drawn.pos.get(id);
    if (!n || !q0) continue;
    const q = toLocal(q0, s, mx, my);
    if (id !== focus) links += `M${me.x.toFixed(1)} ${me.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
    const r = screenRadius(drawn, n) + (id === focus ? 2 : 0);
    dots.push({ id, x: q.x, y: q.y, r, color: colorOf(n), entry: n.type === 'artifact', me: id === focus });
    cands.push({ id, x: q.x + r + 4, y: q.y, text: String(n.title || '').slice(0, 30), entry: n.type === 'artifact', force: id === focus, me: id === focus });
  }
  return { links, dots, labels: placeLabels(cands, { max: 40 }) };
}
