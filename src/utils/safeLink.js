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
