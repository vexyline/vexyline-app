/**
 * WHAT A DEVICE IS CALLED (round 91, asked for: "the remaining session shows a desktop icon but says
 * Phone — this one … put browser or device model … ip … location with country code").
 *
 *   describeAgent(userAgent) → { browser, os, mobile }   pure: "Chrome", "Windows", false
 *   agentLabel(userAgent)    → "Chrome on Windows" | "Safari on iPhone" | ''
 *   thisDeviceName()         → the name this device signs in with (web: from the browser; Android: the model)
 *   deviceIcon(device)       → 'smartphone' | 'tablet' | 'monitor' | 'globe'
 *   flagOf('DE')             → 🇩🇪
 */

const BROWSERS = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/YaBrowser\//, 'Yandex Browser'],
  [/Vivaldi\//, 'Vivaldi'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/CriOS\/|Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS = [
  [/iPad/, 'iPad'],
  [/iPhone|iPod/, 'iPhone'],
  [/Android/, 'Android'],
  [/CrOS/, 'ChromeOS'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

export function describeAgent(ua) {
  const s = String(ua || '');
  if (!s) return { browser: '', os: '', mobile: false };
  // The phone apps send "Vexyline/<version> (<os>; <model>)".
  const app = /^Vexyline\/[^\s]+\s*\(([^;)]*);?\s*([^)]*)\)/.exec(s);
  if (app) return { browser: '', os: app[1].trim(), model: app[2].trim(), mobile: /ios|android/i.test(app[1]) };
  const browser = (BROWSERS.find(([re]) => re.test(s)) || [null, ''])[1];
  const os = (SYSTEMS.find(([re]) => re.test(s)) || [null, ''])[1];
  return { browser, os, mobile: /Mobi|iPhone|Android/.test(s) && !/iPad/.test(s) };
}

export function agentLabel(ua) {
  const { browser, os, model } = describeAgent(ua);
  if (model) return [model, os].filter(Boolean).join(' · ');
  if (browser && os) return `${browser} on ${os}`;
  return browser || os || '';
}

export function thisDeviceName() {
  try {
    const { Platform } = require('react-native');
    if (Platform.OS === 'web') {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      return agentLabel(ua) || 'Browser';
    }
    const model = Platform.constants?.Model || '';   // Android gives the model; iOS does not
    return model || (Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : 'Android phone');
  } catch { return 'Phone'; }
}

export function deviceIcon(d) {
  const p = String(d?.platform || '').toLowerCase();
  const { os, mobile } = describeAgent(d?.agent);
  if (os === 'iPad') return 'tablet';
  if (p === 'ios' || p === 'android') return 'smartphone';
  if (p === 'web') return mobile ? 'smartphone' : 'globe';
  return 'monitor';
}

export function flagOf(cc) {
  const c = String(cc || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '';
  return String.fromCodePoint(...[...c].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
}

/** Round 162: a host's devices in the order a person looks for them — this one first, then the most recently
 *  seen, never-seen last (stable otherwise). Pure — tested. */
export function devicesInOrder(list) {
  const seen = (d) => { const at = Date.parse(d?.lastSeenAt || d?.createdAt || ''); return Number.isFinite(at) ? at : 0; };
  return (list || []).map((d, i) => [d, i]).sort(([a, i], [b, j]) =>
    (b.current ? 1 : 0) - (a.current ? 1 : 0) || seen(b) - seen(a) || i - j).map(([d]) => d);
}
