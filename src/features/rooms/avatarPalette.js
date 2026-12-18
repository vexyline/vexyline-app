export function parseColor(c) {
  if (typeof c !== 'string') return null;
  let m = c.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(x => x + x).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = i => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
  }
  m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const [r, g, b, a = 1] = m[1].split(',').map(parseFloat);
    return { r, g, b, a };
  }
  return null;
}

/**
 * Background and glyph colour for an avatar. The glyph is picked from the
 * colour the avatar is actually painted with, so a light or missing colour
 * never gets a white icon that disappears into it. Accepts theme token names.
 */
export function avatarPalette(color, theme, fallback) {
  const raw = (typeof color === 'string' && theme.colors[color]) || color;
  const rgb = parseColor(raw);
  if (!rgb || rgb.a < 0.5) return fallback;
  const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return { bg: raw, glyph: lum > 0.6 ? '#111' : '#fff', border: null };
}
