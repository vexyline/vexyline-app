/**
 * Amounts as people read them (round 100: "when the amount is too big … still display the token,
 * and below how much in USD"). Units (BigInt) → a short decimal: whole part grouped (1,234,567), at
 * most `maxFrac` decimals (trailing zeros gone), never rounded UP (a balance is never shown larger
 * than it is), and a tiny non-zero amount shows as "<0.000001". Pure — tested.
 */
export function fmtAmount(units, decimals, maxFrac = 6) {
  if (units == null) return '—';
  let x = BigInt(units);
  const neg = x < 0n; if (neg) x = -x;
  const d = 10n ** BigInt(decimals);
  const whole = x / d;
  let frac = (x % d).toString().padStart(Number(decimals), '0').slice(0, Math.min(maxFrac, Number(decimals))).replace(/0+$/, '');
  if (whole === 0n && !frac && x > 0n) return `${neg ? '-' : ''}<0.${'0'.repeat(Math.max(0, maxFrac - 1))}1`;
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}${grouped}${frac ? `.${frac}` : ''}`;
}

/** Round 102 — pure, tested: `text` cut in the middle to `n` characters ("abcd…wxyz"), whole when it fits. */
export function middle(text, n) {
  const v = String(text ?? '');
  if (n >= v.length || n < 5) return n < 5 && v.length > 5 ? `${v.slice(0, 2)}…${v.slice(-2)}` : v;
  const keep = n - 1; const head = Math.ceil(keep / 2);
  return `${v.slice(0, head)}…${v.slice(v.length - (keep - head))}`;
}

/** Round 104 — pure, tested: whether a colour ("#rrggbb", "#rgb", "rgb(…)") is dark (perceived luminance). */
export function isDarkColor(col) {
  const v = String(col || '').trim();
  let r; let g; let b;
  let m = /^#([0-9a-f]{3})$/i.exec(v);
  if (m) [r, g, b] = m[1].split('').map(x => parseInt(x + x, 16));
  else if ((m = /^#([0-9a-f]{6})/i.exec(v))) [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  else if ((m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(v))) [r, g, b] = m.slice(1, 4).map(Number);
  else return true;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}
/** The open row's shade: a deeper tone on a dark theme, a light grey on a light one. */
export const openShade = (c) => (isDarkColor(c?.bgBase) ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.045)');
