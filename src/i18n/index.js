/**
 * i18n/index.js — namespace-aware i18n loader.
 *
 * FILE STRUCTURE:
 *   i18n/
 *     locales/
 *       en/
 *         common.json
 *         auth.json
 *         home.json
 *         room.json
 *         assistant.json
 *         settings.json
 *         notebook.json
 *         languages.json
 *         errors.json
 *       es/  (same structure)
 *       ru/  (same structure)
 *
 * USAGE (component):
 *   const t = useTranslation();
 *   t('home.title')          // namespaced dot-path
 *   t('common.cancel')
 *
 * USAGE (outside React):
 *   import { t } from '../i18n';
 *   t('errors.network')
 */

import { I18n } from 'i18n-js';
import * as Localization from 'expo-localization';
import { useSelector } from 'react-redux';
import { useMemo, useSyncExternalStore } from 'react';
import { makeT } from './safeT';
import { LOCALE_LOADERS, LOCALES, REMOTE } from './locales/loaders.generated';
import { applyDirection } from './rtl';
import { isStepKey, rememberOrigin, originOf, wordAgain } from './stepOrigin';

// ── Locale imports ─────────────────────────────────────────────────────────
// en

// es

// ru

// ── Merge namespaces into a flat locale object ─────────────────────────────
// Each namespace file's keys sit at the TOP level of its namespace,
// so { "title": "Conversations" } in home.json becomes t('home.title').
function mergeLocale(...namespaceModules) {
  // namespaceModules is an array of [namespaceName, module] tuples
  return namespaceModules.reduce((acc, [ns, mod]) => {
    acc[ns] = mod;
    return acc;
  }, {});
}

// EVERY namespace the language has — a fixed list of 9 silently dropped the
// other 17 (about, jobs, lock, proxy…): those keys fell back to English.
const buildLocale = (modules) => mergeLocale(...Object.entries(modules || {}));

// ── App locales registry ───────────────────────────────────────────────────
// The app's languages come from locales/registry.json (npm run i18n:new).
export const APP_LOCALES = LOCALES;

// ── Build i18n instance ────────────────────────────────────────────────────
// English (the fallback) at startup; other languages when first needed —
// only one is ever shown, so the rest never load at all.
const i18n = new I18n({
  en: buildLocale(LOCALE_LOADERS.en()),
});

// Every other language: generated lazy loaders (scripts/i18n-tools.js, from
// locales/registry.json) — adding a language needs no code change here.
const LOADERS = Object.fromEntries(Object.entries(LOCALE_LOADERS).filter(([code]) => code !== 'en').map(([code, load]) => [code, () => buildLocale(load())]));
const loaded = new Set(['en']);

// Round 140 — the web: a language that is not in the bundle is fetched (REMOTE: { code: url }); the
// screens showing it re-render once it is in (`rev`). Until then English shows — the boot screen waits
// for it (whenLocaleReady), so a first visit opens straight in its language.
let rev = 0;
const revSubs = new Set();
const fetching = new Map();
function fetchLocale(code) {
  if (fetching.has(code)) return fetching.get(code);
  const url = REMOTE?.[code];
  // Round 141: index.html's preload may have started this very file already.
  const early = typeof window !== 'undefined' && window.__vxLocale?.code === code ? window.__vxLocale.data : null;
  const p = (early || (url && typeof fetch === 'function' ? fetch(url).then(r => (r.ok ? r.json() : null)) : Promise.resolve(null)))
    .then((data) => {
      if (data && typeof data === 'object' && !loaded.has(code)) {
        i18n.store({ [code]: data });
        loaded.add(code);
        rev += 1;
        revSubs.forEach((l) => { try { l(); } catch { /* */ } });
      }
      return loaded.has(code);
    })
    .catch(() => false)
    .finally(() => fetching.delete(code));
  fetching.set(code, p);
  return p;
}
function ensureLocale(code) {
  if (loaded.has(code)) return;
  if (LOADERS[code]) { i18n.store({ [code]: LOADERS[code]() }); loaded.add(code); return; }
  if (REMOTE?.[code]) fetchLocale(code);
}
/** Resolves once the language shown is in (at once on phones; on the web after its file, or a miss). */
export function whenLocaleReady() {
  const code = i18n.locale;
  if (loaded.has(code) || !REMOTE?.[code]) return Promise.resolve(true);
  return fetching.get(code) || fetchLocale(code);
}
const onRev = (l) => { revSubs.add(l); return () => revSubs.delete(l); };
const getRev = () => rev;
const applyLocale = (code) => {
  const c = APP_LOCALES.some(l => l.code === code) ? code : 'en';
  // The web: remembered for index.html's early fetch next time (round 141).
  if (REMOTE) { try { globalThis.localStorage?.setItem('vx.lang', c); } catch { /* private mode */ } }
  ensureLocale(c);
  i18n.locale = c;
  return applyDirection(c);   // round 120: Arabic right to left
};

i18n.enableFallback = true;
i18n.defaultLocale  = 'en';

// Detect device language on startup
const deviceLocale = (
  Localization.getLocales?.()[0]?.languageCode ??
  Localization.locale ??
  'en'
).split('-')[0];

applyLocale(deviceLocale);

// ── Hooks & helpers ────────────────────────────────────────────────────────

/** useTranslation() — reactive hook, re-renders when appLanguage changes. */
export function useTranslation() {
  const appLanguage = useSelector(state => state.ui.appLanguage);
  const locale = appLanguage || deviceLocale;
  applyLocale(locale);
  // The web: a fetched language arriving re-renders whoever shows text (round 140).
  const r = useSyncExternalStore(onRev, getRev, getRev);
  // One resolver for the whole app (i18n/safeT.js): honours the English
  // fallback — t(key, 'English') — which the old (key, opts) signature took
  // as options and ignored.
  return useMemo(() => makeT((key, opts) => i18n.t(key, opts), { locale: () => i18n.locale }), [locale, r]);   // eslint-disable-line react-hooks/exhaustive-deps
}

/** t() — for use outside components (services, utils). */
const safeGlobalT = makeT((key, opts) => i18n.t(key, opts), { locale: () => i18n.locale });
export function t(key, fallbackOrOpts, opts) {
  const out = safeGlobalT(key, fallbackOrOpts, opts);
  // Round 122: a step's words remember what they were made from (stepOrigin.js).
  if (isStepKey(key)) rememberOrigin(out, key, typeof fallbackOrOpts === 'string' ? fallbackOrOpts : null, typeof fallbackOrOpts === 'object' ? fallbackOrOpts : opts);
  return out;
}
export { originOf };
/** A step's words in the language shown NOW. */
export const stepWords = (step) => wordAgain(step, safeGlobalT);

/** setLocale() — call alongside dispatching setAppLanguage to Redux. */
export function setLocale(code) {
  return applyLocale(code);   // true: a phone must restart for the new direction (to or from Arabic)
}

export default i18n;

/** The language the app is showing right now. */
export const currentLocale = () => i18n.locale;
