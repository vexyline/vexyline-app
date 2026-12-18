/**
 * The Vexyline mark — the owner's logo (logo_mi_amor.svg), reduced to its
 * three paths on a 1000×1000 viewBox: two MARK paths (the V) and one ACCENT
 * path (the sweep). No embedded styles or ids: colours come from the theme.
 * ~1 KB in total.
 */
export const VIEWBOX = '0 0 1000 1000';

export const MARK = [
  'm1000,.32s-224.95,351.7-388.81,589.82c23.06,31.39,44.84,61.62,66.84,92.65C823.7,394.28,1000,.32,1000,.32Z',
  'm559.3,664.56c-58.77,82.96-102.66,139.44-113.3,139.56-97.89,1.09-239.08-414.55-246.78-423.31L1.11,319.47s173.88,449.23,359.96,635.31c62.45,62.45,113.83,51.79,148.71,17.92,26.96-26.18,76.59-112.43,134.26-223.48-.25-.25-.51-.5-.76-.75-28.11-27.89-56.1-55.87-83.98-83.92Z',
];

export const ACCENT = 'm24.37,28.62c223.11,249.51,454.67,493.33,694.69,731.45,80.32,79.69,161.59,158.74,243.8,237.14,0,0-58.74-86.84-128.71-187.93-70.01-101.13-123.68-177.19-196.18-273.39,0,0-215.17-285.51-402.17-466.08-.51-.5-.96-.93-.96-.93-9.22-8.83-50.53-48.37-92.51-60.94C85.84-8.96,31.72,24,24.37,28.62Z';

/**
 * Neutral defaults — the default app icon, splash and loading screen: light
 * grey mark on BLACK (the owner's choice for the default icon).
 */
export const NEUTRAL = {
  mark: '#E6E8EB', accent: '#8A939E', background: '#000000',
  // Gradients (top → bottom): neutral, but not flat — silver on the V, a
  // grey on the sweep (neutral). Used by Logo/LogoLoader and the icons.
  gradient: { mark: ['#FFFFFF', '#B9BFC7'], accent: ['#A3ABB5', '#5E6670'] },   // neutral: silver V, grey sweep
};

/**
 * The logo's colours for a theme: the mark takes the theme's text colour (it
 * reads on light and dark backgrounds alike), the sweep takes the accent —
 * or a mid-grey when the accent IS the text colour (Ink), so they don't merge.
 */
export function logoColors(theme) {
  const c = theme?.colors;
  if (!c) return NEUTRAL;
  const mark = c.textPrimary || NEUTRAL.mark;
  const same = String(c.accent || '').toLowerCase() === String(mark).toLowerCase();
  return { mark, accent: same ? (c.textGhost || NEUTRAL.accent) : (c.accent || NEUTRAL.accent), background: c.bgBase || NEUTRAL.background };
}
