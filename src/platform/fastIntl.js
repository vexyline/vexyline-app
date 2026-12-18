/**
 * FAST DATES, NUMBERS AND SORTING ON THE PHONES (round 93, asked for: "the web version on mobile works
 * faster than the Android app … fill in the optimization gaps").
 *
 * In a browser `date.toLocaleString()`, `n.toLocaleString()` and `a.localeCompare(b)` are cheap. In the
 * app's engine (Hermes) each call builds a new formatter or collator — on Android through Java — so a
 * list that shows a date per row, or sorts rooms by `localeCompare`, paid for that on every row and
 * every comparison. Here each of them keeps ONE formatter / collator per (locales, options) and reuses
 * it. Same results (the same Intl objects, with the defaults the language gives these methods).
 *
 * Installed once at start, only under Hermes; a browser keeps its own (already fast) methods.
 *   install(global)   → true when installed
 */
const DATE_FIELDS = ['weekday', 'era', 'year', 'month', 'day'];
const TIME_FIELDS = ['dayPeriod', 'hour', 'minute', 'second', 'fractionalSecondDigits'];
const NUMERIC_DATE = { year: 'numeric', month: 'numeric', day: 'numeric' };
const NUMERIC_TIME = { hour: 'numeric', minute: 'numeric', second: 'numeric' };

/**
 * The options a Date's toLocale…String passes to DateTimeFormat (ECMA-402 ToDateTimeOptions):
 * `need` 'any' (toLocaleString), 'date' or 'time'. Pure — tested.
 */
export function dateOptions(options, need) {
  const o = options == null ? {} : { ...options };
  if (o.dateStyle !== undefined || o.timeStyle !== undefined) return o;
  const hasDate = DATE_FIELDS.some(k => o[k] !== undefined);
  const hasTime = TIME_FIELDS.some(k => o[k] !== undefined);
  if (need === 'date') return hasDate ? o : { ...o, ...NUMERIC_DATE };
  if (need === 'time') return hasTime ? o : { ...o, ...NUMERIC_TIME };
  return hasDate || hasTime ? o : { ...o, ...NUMERIC_DATE, ...NUMERIC_TIME };
}

const keyOf = (locales, options) => {
  let k;
  try { k = `${JSON.stringify(locales ?? null)}|${JSON.stringify(options ?? null)}`; } catch { k = null; }
  return k;
};

export function makeCache(Ctor, max = 64) {
  const m = new Map();
  return (locales, options) => {
    const k = keyOf(locales, options);
    if (k == null) return new Ctor(locales, options);
    let f = m.get(k);
    if (!f) {
      f = new Ctor(locales, options);
      if (m.size >= max) m.delete(m.keys().next().value);
      m.set(k, f);
    }
    return f;
  };
}

export function install(g = globalThis) {
  if (!g || !g.HermesInternal || g.__vxFastIntl) return false;
  const I = g.Intl;
  if (!I || typeof I.DateTimeFormat !== 'function' || typeof I.Collator !== 'function') return false;
  const dtf = makeCache(I.DateTimeFormat);
  const nf = makeCache(I.NumberFormat);
  const col = makeCache(I.Collator);
  const D = g.Date.prototype;
  const N = g.Number.prototype;
  const S = g.String.prototype;
  const orig = { ls: D.toLocaleString, ld: D.toLocaleDateString, lt: D.toLocaleTimeString, n: N.toLocaleString, c: S.localeCompare };
  const date = (need, fallback) => function toLocale(locales, options) {
    if (Number.isNaN(this.getTime?.())) return 'Invalid Date';
    try { return dtf(locales, dateOptions(options, need)).format(this); } catch { return fallback.call(this, locales, options); }
  };
  D.toLocaleString = date('any', orig.ls);
  D.toLocaleDateString = date('date', orig.ld);
  D.toLocaleTimeString = date('time', orig.lt);
  N.toLocaleString = function toLocaleString(locales, options) {
    try { return nf(locales, options).format(this.valueOf()); } catch { return orig.n.call(this, locales, options); }
  };
  S.localeCompare = function localeCompare(that, locales, options) {
    const a = String(this);
    const b = String(that);
    if (a === b) return 0;
    try { return col(locales, options).compare(a, b); } catch { return orig.c.call(a, b, locales, options); }
  };
  g.__vxFastIntl = true;
  return true;
}

export default install;
