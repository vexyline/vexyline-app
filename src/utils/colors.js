export const hexToRgba = (hex, opacity) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
};

/** "#rgb" / "#rrggbb" / "rgb(a)(…)" → [r, g, b] (0–255), or null. */
export function rgbOf(color) {
  const s = String(color || '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return m[1].split('').map(x => parseInt(x + x, 16));
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
  if (m) return [m[1], m[2], m[3]].map(Number);
  return null;
}
/** Relative luminance (WCAG), 0–1. */
export function luminance(color) {
  const rgb = rgbOf(color);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contrast ratio of two colours (1–21); unknown → 21 (nothing to fix). */
export function contrast(a, b) {
  const la = luminance(a); const lb = luminance(b);
  if (la == null || lb == null) return 21;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/**
 * Round 138 ("the handle on the user info sheet should have an appropriate stroke considering the
 * theme — it might be of any color the user set"): a person's own colour as text on the theme's
 * background, with an outline when the two are too alike. → a style to spread on the Text.
 */
export function outlinedOn(color, bg) {
  if (contrast(color, bg) >= 3) return { color };
  const darkBg = (luminance(bg) ?? 0) < 0.4;
  return { color, textShadowColor: darkBg ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 2 };
}
