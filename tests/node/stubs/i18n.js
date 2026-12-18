// The app's i18n, for tests that pull in a UI module transitively. English
// fallbacks with {{name}} filled in, as i18n-js does in the app.
const fill = (s, opts) => (opts ? String(s).replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (opts[k] != null ? String(opts[k]) : m)) : s);
export const t = (key, fallback, opts) => {
  const o = typeof fallback === 'object' && fallback !== null ? fallback : opts;
  return fill(typeof fallback === 'string' ? fallback : key, o);
};
export const useT = () => t;
export const useTranslation = () => ({ t });
export const i18n = { t };
export default { t };
// Round 122: step words keep their origin (the real one: src/i18n/stepOrigin.js, tested itself).
export const originOf = () => null;
export const stepWords = (step) => step?.label ?? '';
export const currentLocale = () => 'en';
