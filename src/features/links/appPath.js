/**
 * LINKS THAT OPEN A PAGE OF THE APP (round 118 — deep links). The phone and the desktop app open:
 *
 *   vexyline://rooms/<id> · vexyline://library/<entry> · vexyline://settings/gguf · vexyline://shared/<token>?h=…
 *   vexyline://open/<any page> (or vexyline://open?path=/<page>)
 *   https://app.vexyline.com/<page>        — the web app's own addresses, on the phone and the desktop
 *
 * → the page's path (/rooms/<id>), which the navigator turns into its screens (navigation/openPath.js).
 * vexyline://pair · invite · join · call keep their own handling (services/server/pairLink.js).
 * Pure — tested.
 */
export const WEB_APP_HOSTS = ['app.vexyline.com'];
/** The app's pages a link may open (not sign-in pages: those follow from the session). */
export const ROOTS = ['rooms', 'library', 'settings', 'wallet', 'shared', 'assistants', 'projects', 'goals', 'jobs', 'skills'];
const OWN = /^(pair|invite|join|call)$/i;

/** A path that is only a path: no "..", no scheme, nothing odd; its query kept. */
export function cleanPath(p) {
  const s = String(p || '').trim();
  const m = s.match(/^\/?([^?#]*)(\?[^#]*)?/);
  if (!m) return null;
  const parts = m[1].split('/').filter(Boolean);
  if (!parts.length || parts.some(x => x === '..' || x === '.' || !/^[A-Za-z0-9._~%@:+-]+$/.test(x))) return null;
  if (!ROOTS.includes(parts[0].toLowerCase())) return null;
  const q = m[2] && /^\?[A-Za-z0-9._~%=&+:@/-]*$/.test(m[2]) ? m[2] : '';
  const out = `/${parts.join('/')}${q}`;
  return out.length <= 512 ? out : null;
}

/**
 * A link → the app page it opens, or null (not one of ours, or one with its own handling).
 * `https`: whether web-app addresses count (the phone and the desktop app — not the web app itself,
 * which is already at its address).
 */
export function appPathOf(url, { https = true } = {}) {
  const raw = String(url || '').trim();
  let m = raw.match(/^vexyline:\/\/([^/?#]*)(\/[^?#]*)?(\?[^#]*)?/i);
  if (m) {
    const host = m[1];
    if (OWN.test(host)) return null;
    if (/^open$/i.test(host)) {
      const q = (m[3] || '').match(/[?&]path=([^&]+)/);
      if (q) { try { return cleanPath(decodeURIComponent(q[1])); } catch { return null; } }
      return cleanPath(`${m[2] || ''}`);
    }
    return cleanPath(`/${host}${m[2] || ''}${m[3] || ''}`);
  }
  if (!https) return null;
  m = raw.match(/^https:\/\/([^/?#:]+)(\/[^?#]*)?(\?[^#]*)?/i);
  if (m && WEB_APP_HOSTS.includes(m[1].toLowerCase())) return cleanPath(`${m[2] || ''}${m[3] || ''}`);
  return null;
}
