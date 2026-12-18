/**
 * What the user drew on a photo, in words an assistant can use — computed
 * from the strokes (image fractions, features/notebook/annotations.js), no
 * model call:
 *
 *   mask      how much of the photo it covers, and each painted REGION
 *             (connected areas) with its box and where it sits
 *   drawings  coloured strokes, grouped by colour, with their boxes
 *
 * The strokes are rasterised onto a small grid (GRID × GRID, scaled to the
 * photo's shape) — enough for "a region in the top-left covering 6%" and
 * cheap for 200 photos. Pure: no app imports.
 */
const GRID = 64;

const NAMES = {
  '#ff3b30': 'red', '#ff9500': 'orange', '#ffcc00': 'yellow', '#34c759': 'green', '#0a84ff': 'blue',
  '#af52de': 'purple', '#ffffff': 'white', '#111111': 'black', '#000000': 'black',
};
export const colorName = (hex) => NAMES[String(hex || '').toLowerCase()] || String(hex || 'colour');

/** "top-left", "centre", "bottom" … for a point in fractions. */
export function placeOf(x, y) {
  const col = x < 0.34 ? 'left' : x > 0.66 ? 'right' : '';
  const row = y < 0.34 ? 'top' : y > 0.66 ? 'bottom' : '';
  if (!row && !col) return 'centre';
  return [row, col].filter(Boolean).join('-');
}

const pct = (v) => `${Math.round(v * 100)}%`;
const box = (b) => `x ${pct(b.x0)}–${pct(b.x1)}, y ${pct(b.y0)}–${pct(b.y1)}`;

/** Strokes → a filled grid (Uint8Array gw*gh). ratio = width / height. */
export function rasterize(strokes, ratio = 1) {
  const r = ratio > 0 ? ratio : 1;
  const gw = r >= 1 ? GRID : Math.max(8, Math.round(GRID * r));
  const gh = r >= 1 ? Math.max(8, Math.round(GRID / r)) : GRID;
  const g = new Uint8Array(gw * gh);
  for (const s of strokes || []) {
    const pts = s.points || [];
    if (pts.length < 2) continue;
    // Width is a fraction of the image's WIDTH; radius in grid cells.
    const rad = Math.max(0.5, (s.width || 0.01) * gw / 2);
    const stamp = (fx, fy) => {
      const cx = fx * gw; const cy = fy * gh;
      const x0 = Math.max(0, Math.floor(cx - rad)); const x1 = Math.min(gw - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad)); const y1 = Math.min(gh - 1, Math.ceil(cy + rad));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x + 0.5 - cx; const dy = y + 0.5 - cy;
          if (dx * dx + dy * dy <= rad * rad + 0.25) g[y * gw + x] = 1;
        }
      }
    };
    stamp(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2]; const ay = pts[i - 1]; const bx = pts[i]; const by = pts[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot((bx - ax) * gw, (by - ay) * gh) / Math.max(0.5, rad * 0.7)));
      for (let k = 1; k <= steps; k++) stamp(ax + (bx - ax) * k / steps, ay + (by - ay) * k / steps);
    }
  }
  return { g, gw, gh };
}

/** Connected regions of a grid → [{ area (fraction of the photo), x0, x1, y0, y1, cx, cy }], largest first. */
export function regionsOf({ g, gw, gh }) {
  const seen = new Uint8Array(g.length);
  const out = [];
  for (let i = 0; i < g.length; i++) {
    if (!g[i] || seen[i]) continue;
    const stack = [i]; seen[i] = 1;
    let n = 0; let x0 = gw; let x1 = 0; let y0 = gh; let y1 = 0; let sx = 0; let sy = 0;
    while (stack.length) {
      const j = stack.pop();
      const x = j % gw; const y = (j - x) / gw;
      n += 1; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;   // eslint-disable-line curly
      const near = [x > 0 ? j - 1 : -1, x < gw - 1 ? j + 1 : -1, y > 0 ? j - gw : -1, y < gh - 1 ? j + gw : -1];
      for (const k of near) if (k >= 0 && g[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
    }
    out.push({
      area: n / (gw * gh),
      x0: x0 / gw, x1: (x1 + 1) / gw, y0: y0 / gh, y1: (y1 + 1) / gh,
      cx: (sx / n + 0.5) / gw, cy: (sy / n + 0.5) / gh,
    });
  }
  return out.sort((a, b) => b.area - a.area);
}

/**
 * → { masked, coverage, regions, drawings: [{ color, name, strokes, x0…y1 }], text }
 * `text` is the short description the tools return.
 */
export function describeMarks(strokes = [], ratio = 1, pre = null) {
  const maskStrokes = strokes.filter(s => s.mask && s.points?.length >= 2);
  const draw = strokes.filter(s => !s.mask && s.points?.length >= 2);
  const lines = [];
  let coverage = 0; let regions = [];
  if (maskStrokes.length) {
    // `pre`: coverage and regions the native core computed for many photos at once.
    if (pre) {
      coverage = pre.coverage;
      regions = pre.regions.filter(r => r.area >= 0.0005);
    } else {
      const grid = rasterize(maskStrokes, ratio);
      coverage = grid.g.reduce((n, v) => n + v, 0) / grid.g.length;
      regions = regionsOf(grid).filter(r => r.area >= 0.0005);
    }
    lines.push(`Mask: covers ${pct(coverage)} of the photo in ${regions.length} region${regions.length === 1 ? '' : 's'}.`);
    regions.slice(0, 6).forEach((r, i) => lines.push(`  ${i + 1}. ${placeOf(r.cx, r.cy)}, ${pct(r.area)} of the photo, box ${box(r)}`));
    if (regions.length > 6) lines.push(`  … and ${regions.length - 6} smaller`);
  } else {
    lines.push('Mask: none.');
  }
  const byColor = new Map();
  for (const s of draw) {
    const k = String(s.color || '').toLowerCase();
    const e = byColor.get(k) || { color: k, name: colorName(k), strokes: 0, x0: 1, x1: 0, y0: 1, y1: 0 };
    e.strokes += 1;
    for (let i = 0; i < s.points.length; i += 2) {
      e.x0 = Math.min(e.x0, s.points[i]); e.x1 = Math.max(e.x1, s.points[i]);
      e.y0 = Math.min(e.y0, s.points[i + 1]); e.y1 = Math.max(e.y1, s.points[i + 1]);
    }
    byColor.set(k, e);
  }
  const drawings = [...byColor.values()];
  if (drawings.length) {
    lines.push(`Drawings: ${draw.length} stroke${draw.length === 1 ? '' : 's'}.`);
    for (const d of drawings) lines.push(`  ${d.name}: ${d.strokes} stroke${d.strokes === 1 ? '' : 's'}, ${placeOf((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2)}, box ${box(d)}`);
  }
  return { masked: maskStrokes.length > 0, coverage, regions, drawings, text: lines.join('\n') };
}

/** One line for a list: "mask 12% (2 regions, top-left) · 3 red strokes". */
export function marksLine(strokes = [], ratio = 1, pre = null) {
  if (!strokes?.length) return 'no marks';
  const d = describeMarks(strokes, ratio, pre);
  const parts = [];
  if (d.masked) parts.push(`mask ${pct(d.coverage)} (${d.regions.length} region${d.regions.length === 1 ? '' : 's'}${d.regions[0] ? `, ${placeOf(d.regions[0].cx, d.regions[0].cy)}` : ''})`);
  for (const x of d.drawings) parts.push(`${x.strokes} ${x.name} stroke${x.strokes === 1 ? '' : 's'}`);
  return parts.join(' · ') || 'no marks';
}
