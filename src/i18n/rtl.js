/**
 * RIGHT-TO-LEFT (round 120 — Arabic). React Native lays the whole app out right to left when
 * I18nManager says so (rows, start/end AND left/right flip), but only from the next start on a phone;
 * on the web (and the desktop app) the page's `dir` flips it at once.
 *   isRtlLang('ar')        → true
 *   applyDirection(code)   → true when a phone must restart to show the new direction
 */
import { I18nManager, Platform } from 'react-native';

export const RTL_LANGS = new Set(['ar', 'he', 'fa', 'ur']);
/** Pure — tested. */
export const isRtlLang = (code) => RTL_LANGS.has(String(code || '').split('-')[0].toLowerCase());

let last = null;
export function applyDirection(code) {
  const rtl = isRtlLang(code);
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined' && last !== code) {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = String(code || 'en');
    }
    last = code;
    return false;
  }
  if (last !== rtl) {
    try { I18nManager.allowRTL(rtl); I18nManager.forceRTL(rtl); } catch { /* old runtimes */ }
    last = rtl;
  }
  return I18nManager.isRTL !== rtl;
}

/**
 * Round 120 (asked 23:53 — "look at how rooms badly displayed for arabic … the user box handle is not on the
 * right side … header in artifact screen"): on the web, react-native-web lays text out by the writing
 * direction it gets from a parent's `dir` — the page's own `dir` alone left every text "start"-aligned by its
 * OWN letters, so a Latin name or preview sat on the left of an Arabic screen. The app's root therefore
 * carries `dir` (App.js DirectionRoot), and these say which way the app reads right now.
 */
export const isRtlNow = () => (Platform.OS === 'web'
  ? (typeof document !== 'undefined' && document.documentElement.dir === 'rtl')
  : I18nManager.isRTL);
/** Feather icons that point along the line and turn around in a right-to-left layout. Pure — tested. */
export const MIRRORED_ICONS = new Set(['chevron-left', 'chevron-right', 'chevrons-left', 'chevrons-right', 'arrow-left', 'arrow-right', 'corner-up-left', 'corner-up-right', 'skip-back', 'skip-forward', 'log-in', 'log-out']);

/**
 * react-native-web's base text style is a static class with `text-align: start`, and each top-level text gets
 * `dir="auto"` (so mixed scripts read right) — together a Latin name in an Arabic screen sat on the LEFT. The
 * fix keeps `dir="auto"` and turns that one base rule's `start` into the page's side; any text that sets its own
 * alignment (centred titles…) still wins, as its rule comes later. Web only; called by App.js DirectionRoot.
 */
export function alignBaseText(rtl) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return 0;
  let n = 0;
  for (const sheet of Array.from(document.styleSheets)) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }   // another origin's sheet
    for (const r of Array.from(rules || [])) {
      const sel = r.selectorText || '';
      if (!/^\.css-[\w-]+$/.test(sel) || !r.style) continue;
      if (r.style.textAlign === 'start' || r.style.getPropertyValue('--vx-rtl-align') === '1') {
        r.style.setProperty('--vx-rtl-align', '1');
        r.style.textAlign = rtl ? 'right' : 'start';
        n++;
      }
    }
  }
  return n;
}
