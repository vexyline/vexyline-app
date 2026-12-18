/**
 * Dates, times and numbers with CACHED Intl formatters. toLocaleString() &
 * co. build a new formatter on EVERY call — slow on Hermes, and they ran in
 * every message foot, conversation row and Notebook card while scrolling.
 * Same output (device locale), made once per option set.
 */
const cache = new Map();
const fmt = (kind, opts) => {
  const key = `${kind}:${JSON.stringify(opts)}`;
  let f = cache.get(key);
  if (!f) {
    try { f = kind === 'n' ? new Intl.NumberFormat(undefined, opts) : new Intl.DateTimeFormat(undefined, opts); } catch { f = null; }
    cache.set(key, f);
  }
  return f;
};
const T = { hour: '2-digit', minute: '2-digit' };

export const formatTime = (d) => fmt('d', T)?.format(d) ?? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const formatDayMonth = (d, twoDigit = false) => fmt('d', { day: twoDigit ? '2-digit' : 'numeric', month: 'short' })?.format(d) ?? d.toDateString().slice(4, 10);
export const formatDate = (d, { year = false } = {}) => fmt('d', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })?.format(d) ?? d.toDateString();
export const formatNumber = (n) => fmt('n', {})?.format(n) ?? String(n);
