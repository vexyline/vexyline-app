/** Small helpers: easing curves and colour interpolation (#rgb, #rrggbb, #rrggbbaa). */
export const EASES = {
  linear: k => k,
  in: k => k * k * k,
  out: k => 1 - (1 - k) ** 3,
  inOut: k => (k < 0.5 ? 4 * k * k * k : 1 - ((-2 * k + 2) ** 3) / 2),
  spring: k => 1 - Math.cos(k * Math.PI * 4.5) * Math.exp(-k * 6),
};

export const isColor = (v) => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v);

function parse(c) {
  let h = String(c || '#000').slice(1);
  if (h.length === 3) h = h.split('').map(x => x + x).join('');
  if (h.length === 6) h += 'ff';
  const n = parseInt(h, 16);
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}
const hex = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');

export function lerpColor(a, b, k) {
  if (!isColor(a)) return b;
  const x = parse(a); const y = parse(b);
  return `#${x.map((v, i) => hex(v + (y[i] - v) * k)).join('')}`;
}

/**
 * An arrow's head at (bx, by), pointing from (ax, ay) — round 122. → where the shaft stops (bx', by')
 * and the head's two back corners. Its size follows the line's width. Pure — tested.
 */
export function arrowHead(ax, ay, bx, by, width = 2) {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / len; const uy = (by - ay) / len;
  const size = Math.min(len * 0.6, Math.max(8, width * 3.2));
  const half = size * 0.62;
  const cx = bx - ux * size; const cy = by - uy * size;
  return { bx: cx + ux * 1, by: cy + uy * 1, lx: cx - uy * half, ly: cy + ux * half, rx: cx + uy * half, ry: cy - ux * half };
}
