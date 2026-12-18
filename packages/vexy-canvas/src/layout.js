/**
 * Layout — a deliberately SMALL subset of flexbox, fully described here so
 * an author (a person or an assistant) can predict every pixel.
 *
 *   direction   'column' (default) | 'row'
 *   gap         space between children (main axis)
 *   padding     n | [vertical, horizontal] | { top, right, bottom, left }
 *   width/height   number (px) | 'fill' (all the space the parent gives) | omitted (fits its content)
 *   flex        n: shares the main-axis space left over, in proportion
 *   align       cross axis: 'stretch' (default) | 'start' | 'center' | 'end'
 *   justify     main axis: 'start' (default) | 'center' | 'end' | 'between' | 'around'
 *   x / y       absolute position inside the parent's padding box (out of the flow)
 *
 * Text wraps to the width it gets; `lines` caps it (with "…").
 * Writes node.$ = { x, y, w, h } (absolute) and node.$lines for text.
 */

const pad = (p) => {
  if (p == null) return { t: 0, r: 0, b: 0, l: 0 };
  if (typeof p === 'number') return { t: p, r: p, b: p, l: p };
  if (Array.isArray(p)) return { t: p[0] || 0, r: p[1] ?? p[0] ?? 0, b: p[0] || 0, l: p[1] ?? p[0] ?? 0 };
  return { t: p.top || 0, r: p.right || 0, b: p.bottom || 0, l: p.left || 0 };
};

export const textStyle = (n) => ({ size: n.size || 15, weight: n.weight || 'normal', family: n.family || null });
export const lineHeightOf = (n) => n.lineHeight || Math.round((n.size || 15) * 1.32);

/** Greedy word wrap with a measure function; long words are broken. */
export function wrapText(text, maxW, style, measure, maxLines = 0) {
  const out = [];
  const paragraphs = String(text ?? '').split('\n');
  const width = (s) => measure(s, style).width;
  for (const para of paragraphs) {
    const words = para.split(/(\s+)/).filter(x => x.length);
    let line = '';
    for (const w of words) {
      const next = line + w;
      if (!line || width(next.trimEnd()) <= maxW) line = next;
      else { out.push(line.trimEnd()); line = /^\s+$/.test(w) ? '' : w; }
      // A single word wider than the line: cut it.
      while (line && width(line.trimEnd()) > maxW && line.trim().length > 1) {
        let k = line.length - 1;
        while (k > 1 && width(line.slice(0, k)) > maxW) k--;
        out.push(line.slice(0, k));
        line = line.slice(k);
      }
    }
    out.push(line.trimEnd());
  }
  if (maxLines > 0 && out.length > maxLines) {
    const kept = out.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && width(`${last}…`) > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return out;
}

const isRow = (n) => n.direction === 'row';
// A line (round 122) is always placed by its ends, never in the flow.
const inFlow = (c) => c && c.type !== 'line' && c.x == null && c.y == null && c.visible !== false;

/** Intrinsic size of a node given the width it may use (null = unlimited). */
export function measure(n, maxW, env) {
  const p = pad(n.padding);
  const fixedW = typeof n.width === 'number' ? n.width : null;
  const fixedH = typeof n.height === 'number' ? n.height : null;
  switch (n.type) {
    case 'text': {
      const avail = fixedW ?? (maxW == null ? 1e6 : maxW) - p.l - p.r;
      const lines = wrapText(n.text, Math.max(1, avail), textStyle(n), env.measureText, n.lines || 0);
      const w = fixedW ?? Math.min(avail, Math.max(0, ...lines.map(l => env.measureText(l, textStyle(n)).width))) + p.l + p.r;
      return { w, h: fixedH ?? lines.length * lineHeightOf(n) + p.t + p.b, lines };
    }
    case 'input': return { w: fixedW ?? (maxW ?? 200), h: fixedH ?? Math.max(40, lineHeightOf(n) + 18) };
    case 'circle': { const d = (n.r || 10) * 2; return { w: d, h: d }; }
    case 'image': case 'sprite': case 'path': return { w: fixedW ?? n.w ?? 40, h: fixedH ?? n.h ?? 40 };
    default: {
      const kids = (n.children || []).filter(inFlow);
      const gap = n.gap || 0;
      const innerMax = fixedW != null ? fixedW - p.l - p.r : (maxW == null ? null : maxW - p.l - p.r);
      let main = 0; let cross = 0;
      kids.forEach((c, i) => {
        const s = measure(c, isRow(n) ? null : innerMax, env);
        const cw = c.width === 'fill' && innerMax != null && !isRow(n) ? innerMax : s.w;
        if (isRow(n)) { main += s.w + (i ? gap : 0); cross = Math.max(cross, s.h); }
        else { main += s.h + (i ? gap : 0); cross = Math.max(cross, cw); }
      });
      const w = fixedW ?? ((isRow(n) ? main : cross) + p.l + p.r);
      const h = fixedH ?? ((isRow(n) ? cross : main) + p.t + p.b);
      return { w: maxW != null && fixedW == null ? Math.min(w, maxW) : w, h };
    }
  }
}

/** Place a node (and its children) in the box it was given. */
export function place(n, x, y, w, h, env) {
  n.$ = { x, y, w, h };
  if (n.type === 'text') {
    const p = pad(n.padding);
    n.$lines = wrapText(n.text, Math.max(1, w - p.l - p.r), textStyle(n), env.measureText, n.lines || 0);
    return;
  }
  const kids = n.children || [];
  if (!kids.length) return;
  const p = pad(n.padding);
  const ix = x + p.l; const iy = y + p.t;
  const iw = Math.max(0, w - p.l - p.r);
  const ih = Math.max(0, h - p.t - p.b);
  const row = isRow(n);
  const gap = n.gap || 0;
  const flow = kids.filter(inFlow);
  // Pass 1: the size each child wants on both axes.
  const sizes = flow.map((c) => {
    const crossAvail = row ? ih : iw;
    const s = measure(c, row ? null : iw, env);
    let mainSize = row ? (c.width === 'fill' ? null : s.w) : (c.height === 'fill' ? null : s.h);
    if (c.flex) mainSize = null;
    const stretch = (c.align || n.align || 'stretch') === 'stretch';
    const crossFixed = row ? c.height : c.width;
    let crossSize = typeof crossFixed === 'number' ? crossFixed
      : crossFixed === 'fill' || stretch ? crossAvail : (row ? s.h : s.w);
    if (n.type === 'scroll' && !row) crossSize = typeof c.width === 'number' ? c.width : iw;
    return { c, mainSize, crossSize, s };
  });
  // Pass 2: share what is left among flex / 'fill' children (a scroll's content is not limited).
  const used = sizes.reduce((a, z) => a + (z.mainSize ?? 0), 0) + gap * Math.max(0, flow.length - 1);
  const mainAvail = row ? iw : ih;
  const growers = sizes.filter(z => z.mainSize == null);
  const weight = growers.reduce((a, z) => a + (z.c.flex || 1), 0) || 1;
  const left = n.type === 'scroll' && !row ? 0 : Math.max(0, mainAvail - used);
  growers.forEach((z) => { z.mainSize = n.type === 'scroll' && !row ? (row ? z.s.w : z.s.h) : left * ((z.c.flex || 1) / weight); });
  // Re-measure text in a column with its final width (its height depends on it).
  if (!row) sizes.forEach((z) => { if (z.c.type === 'text' && typeof z.c.height !== 'number' && z.c.height !== 'fill' && !z.c.flex) z.mainSize = measure(z.c, z.crossSize, env).h; });
  const total = sizes.reduce((a, z) => a + z.mainSize, 0) + gap * Math.max(0, flow.length - 1);
  // Pass 3: positions on the main axis (justify) and the cross axis (align).
  let cursor = 0; let between = gap;
  const free = Math.max(0, mainAvail - total);
  const j = n.justify || 'start';
  if (n.type !== 'scroll') {
    if (j === 'center') cursor = free / 2;
    else if (j === 'end') cursor = free;
    else if (j === 'between' && flow.length > 1) between = gap + free / (flow.length - 1);
    else if (j === 'around' && flow.length) { cursor = free / flow.length / 2; between = gap + free / flow.length; }
  }
  const crossAvail = row ? ih : iw;
  let contentEnd = 0;
  sizes.forEach((z) => {
    const a = z.c.align || n.align || 'stretch';
    const off = a === 'center' ? (crossAvail - z.crossSize) / 2 : a === 'end' ? crossAvail - z.crossSize : 0;
    const scrollY = n.type === 'scroll' ? -(n.$scroll || 0) : 0;
    if (row) place(z.c, ix + cursor, iy + off, z.mainSize, z.crossSize, env);
    else place(z.c, ix + off, iy + cursor + scrollY, z.crossSize, z.mainSize, env);
    cursor += z.mainSize + between;
    contentEnd = cursor - between;
  });
  if (n.type === 'scroll') n.$content = contentEnd + p.t + p.b;
  // Absolute children: x / y inside the padding box; their own size.
  kids.filter(c => c && !inFlow(c) && c.visible !== false).forEach((c) => {
    if (c.type === 'line') {
      // Its ends, inside the padding box: x1 y1 → x2 y2 (kept for drawing; its box is what they span).
      const [x1, y1, x2, y2] = [c.x1, c.y1, c.x2, c.y2].map(v => Number(v) || 0);
      c.$ends = { x1: ix + x1, y1: iy + y1, x2: ix + x2, y2: iy + y2 };
      place(c, ix + Math.min(x1, x2), iy + Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), env);
      return;
    }
    const s = measure(c, iw, env);
    const cw = c.width === 'fill' ? iw : (c.w ?? s.w);
    const ch = c.height === 'fill' ? ih : (c.h ?? s.h);
    place(c, ix + (c.x || 0), iy + (c.y || 0), cw, ch, env);
  });
}

/** Lay out a whole scene in a canvas of w × h. */
export function layout(root, w, h, env) {
  const s = measure(root, w, env);
  place(root, 0, 0, root.width === undefined || root.width === 'fill' ? w : s.w, root.height === undefined || root.height === 'fill' ? h : s.h, env);
  return root;
}
