/**
 * Links from content — a message, a page an assistant read, a Markdown file — are opened only when they
 * go somewhere a person expects a link to go (round 129, security). `[click](javascript:…)`,
 * `file:///…`, `smb://…` or an app's own scheme in a message used to go straight to Linking.openURL: in a
 * browser a script link, on a computer the system's handler for that scheme (some start programs).
 */
import { Linking } from 'react-native';

const OK = /^(https?:\/\/|mailto:|tel:|sms:|geo:|vexyline:\/\/)/i;

/** The link if it may be opened, else null. Pure — tested. */
export function safeHref(href) {
  const h = String(href || '').trim();
  // Control characters and spaces inside a scheme are how "java\tscript:" slips past simple checks.
  if (!h || /[\u0000-\u001f\u007f]/.test(h)) return null;
  return OK.test(h) ? h : null;
}

/** Open a link from content (→ whether it was opened). */
export function openExternal(href) {
  const h = safeHref(href);
  if (!h) return false;
  Linking.openURL(h).catch(() => {});
  return true;
}

/**
 * Round 139 (security): an address a server sent — a project's or a site's page, a payment page, a one-time
 * sign-in link — opens only as a web page. A server you joined is somebody else's: its `url` must not be able to
 * start another app (intent:, file:, an app's own scheme). Pure check + opener; tested.
 */
export function webHref(href) {
  const h = safeHref(href);
  return h && /^https?:\/\//i.test(h) ? h : null;
}
export function openWeb(href) {
  const h = webHref(href);
  if (!h) return false;
  Linking.openURL(h).catch(() => {});
  return true;
}

/** A payment request for a wallet app (bitcoin:, monero:, …) — only the coins' own schemes. */
const PAY = /^(bitcoin|litecoin|dogecoin|monero|wownero|ethereum|solana):[^\s]+$/i;
export function payHref(href) {
  const h = safeHref(href) || (String(href || '').trim());
  return h && !/[\u0000-\u001f\u007f]/.test(h) && PAY.test(h) ? h : null;
}

/**
 * Round 139 (security): where an app's page (built in the Library, shared by someone, a game) may go inside
 * its web view. The web and its own folder only — `intent:`, another app's scheme or a file elsewhere on the
 * phone never load there; mail / phone links leave to the system (the same as a link in a message).
 * → 'load' | 'open' (handed to openExternal) | 'block'. Pure — tested.
 */
export function appNavigation(url, folder = null) {
  const u = String(url || '').trim();
  if (!u || /[\u0000-\u001f\u007f]/.test(u)) return 'block';
  if (/^(about:blank|about:srcdoc|data:|blob:)/i.test(u)) return 'load';
  if (/^https?:\/\//i.test(u)) return 'load';
  if (/^file:\/\//i.test(u)) {
    if (!folder) return 'block';
    const dir = String(folder).replace(/[^/]*$/, '');
    // No "..": a page in the folder cannot climb out of it.
    return u.startsWith(dir) && !/\/\.\.(\/|$)|%2e%2e/i.test(u.slice(dir.length)) ? 'load' : 'block';
  }
  return safeHref(u) ? 'open' : 'block';
}
