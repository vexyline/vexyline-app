/**
 * Is a file address one of THIS device's own files? (round 88) On a phone that is file://…; in the
 * web app it is https://<this site>/__vxfs/… (the browser's file store, platform/web/file-system).
 * Those web addresses look like web links, so the web app's own pictures and recordings were treated
 * as "on the internet": never uploaded (other devices showed them black) and never fetched again
 * when this browser had lost them.
 */
const vxfsRoot = () => {
  try { return typeof location !== 'undefined' && location?.origin && /^https?:/.test(location.protocol) ? `${location.origin}/__vxfs/` : null; } catch { return null; }
};

/** A file kept on this device (not a web address). Pure on the address and the site. */
export function isLocalFile(uri, root = vxfsRoot()) {
  const u = String(uri || '');
  if (!u) return false;
  if (/^file:/i.test(u) || u.startsWith('/') || u.includes('#vxfs=')) return true;   // round 130: the desktop's object URLs
  return !!root && u.startsWith(root);
}

/** Is this local file really here? (A web address is not ours to check: true.) */
export function localFileThere(uri) {
  if (!uri) return false;
  if (!isLocalFile(uri)) return true;
  try {
    const { File } = require('expo-file-system');   // eslint-disable-line global-require
    return new File(uri.startsWith('/') ? `file://${uri}` : uri).exists;
  } catch { return false; }
}

/**
 * Round 130: an address of this device's files the page can show NOW — on the desktop app (no service
 * worker) a kept address from an earlier run is dead, the file is not. null: it must be loaded first
 * (liveFileUriAsync). Anything else comes back as it is. On a phone: as it is.
 */
export function liveFileUri(uri) {
  const u = String(uri || '');
  if (!u || !(u.includes('#vxfs=') || /^file:\/\/\//i.test(u))) return uri;
  try {
    const { File } = require('expo-file-system');   // eslint-disable-line global-require
    const f = new File(u);
    return typeof f.liveUri === 'function' ? f.liveUri() : uri;
  } catch { return uri; }
}
export async function liveFileUriAsync(uri) {
  try {
    const { File } = require('expo-file-system');   // eslint-disable-line global-require
    const f = new File(String(uri));
    if (typeof f.loaded === 'function') await f.loaded();
    return (typeof f.liveUri === 'function' ? f.liveUri() : null) || uri;
  } catch { return uri; }
}
