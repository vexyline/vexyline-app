import { PLURALS } from './plurals';
import { pluralPick } from './plural';

/**
 * THE translation resolver — every way the app translates goes through here
 * (useTranslation, useT, and the module-level t()).
 *
 *   t(key, 'English fallback')          ← the form used everywhere
 *   t(key, 'English fallback', { n })   ← with interpolation
 *   t(key, { n })                       ← older form, still accepted
 *
 * Never returns something that must not reach a <Text>: a raw key, i18n-js's
 * '[missing "es.x" translation]', or an OBJECT (a key naming a namespace).
 * Then the English fallback is used; without one, the key's last part
 * humanised ("noMatches" → "No matches") rather than a dotted key.
 *
 * Why this exists: useTranslation() used to be `(key, opts) => i18n.t(key, opts)`
 * — it took the fallback string as OPTIONS and ignored it, so every screen
 * using it (the Notebook, Settings…) showed raw keys or [missing …] text.
 */
const MISSING = /^\[missing ".*" translation\]$/;

const humanise = (key) => {
  const last = String(key || '').split('.').pop() || '';
  const words = last.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : String(key || '');
};

/** Interpolate {{name}} in a fallback the way i18n-js does in translations. */
const fill = (text, opts) => (opts && typeof text === 'string'
  ? text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (opts[k] != null ? String(opts[k]) : m))
  : text);

/**
 * THE WEB APP IS NOT A PHONE (round 77): "this phone", "my phone", "your phone" read "this device"…
 * in a browser (English texts; a translation keeps its own words). Pure — tested.
 */
const IN_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined' && typeof navigator !== 'undefined' && navigator.product !== 'ReactNative';
export function deviceWords(text) {
  return typeof text === 'string' && /phone/i.test(text)
    ? text.replace(/\b(this|This|my|My|your|Your|THIS) (phone)('s)?\b/g, (_, w, p, s2) => `${w} ${p === 'PHONE' ? 'DEVICE' : 'device'}${s2 || ''}`)
    : text;
}

export function makeT(rawT, { web = IN_BROWSER, locale = null } = {}) {
  const tr0 = makeT0(rawT);
  // Round 159: a count's own form ("1 host linked", "3 hosts linked") where the language's text had "(s)".
  const tr = locale ? (key, a, b) => {
    const opts = typeof a === 'object' && a !== null ? a : b;
    const p = opts ? pluralText(PLURALS[String(locale() || 'en').split(/[-_]/)[0]]?.[key], opts, locale()) : null;
    return p != null ? p : tr0(key, a, b);
  } : tr0;
  return web ? (key, a, b) => deviceWords(tr(key, a, b)) : tr;
}

/** An entry of PLURALS with these values → its text, or null (no entry, no count). Pure — tested. */
export function pluralText(entry, opts, locale = 'en') {
  if (!entry || !opts) return null;
  if (entry.parts) {
    const parts = {};
    for (const [name, e] of Object.entries(entry.parts)) { const v = pluralText(e, opts, locale); if (v == null) return null; parts[name] = v; }
    return fill(entry.text, parts);
  }
  const n = Number(opts[entry.v]);
  if (!Number.isFinite(n)) return null;
  return fill(pluralPick(n, locale, entry), opts);
}

function makeT0(rawT) {
  return (key, fallbackOrOpts, maybeOpts) => {
    const fallback = typeof fallbackOrOpts === 'string' ? fallbackOrOpts : undefined;
    const opts = typeof fallbackOrOpts === 'object' && fallbackOrOpts !== null ? fallbackOrOpts : maybeOpts;
    let v;
    try { v = rawT(key, opts); } catch { v = undefined; }
    if (typeof v !== 'string' || !v || v === key || MISSING.test(v)) {
      return fill(fallback ?? humanise(key), opts);
    }
    return v;
  };
}
