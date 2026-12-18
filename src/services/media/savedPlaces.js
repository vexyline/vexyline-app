/**
 * WHERE THE DESKTOP APP SAVED A PICTURE (round 132 — "the sad thing is that it doesn't show 'Show in
 * folder' if it is already downloaded there").
 *
 * "Save to gallery" on the desktop writes into Pictures/Vexyline (desktop/src-tauri/src/media.rs). The
 * app remembers which picture went where, so its menu offers "Show in folder" while that file is still
 * there. Kept in this window's localStorage (the desktop app's own), at most MAX pictures.
 */
import { isDesktop, invoke } from '../../platform/desktop';

const KEY = 'vx-media-saved';
const MAX = 400;
const TAG = '#vxfs=';

/** The picture a uri names, the same across runs (a desktop object URL names its file after #vxfs=). Pure. */
export function placeKey(uri) {
  const u = String(uri || '');
  const i = u.indexOf(TAG);
  if (i >= 0) { try { return decodeURIComponent(u.slice(i + TAG.length)); } catch { return u.slice(i + TAG.length); } }
  return u.replace(/^file:\/\//i, '');
}

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
function readAll() { try { return JSON.parse(store()?.getItem(KEY) || '{}') || {}; } catch { return {}; } }
function writeAll(map) {
  const keys = Object.keys(map);
  if (keys.length > MAX) for (const k of keys.slice(0, keys.length - MAX)) delete map[k];
  try { store()?.setItem(KEY, JSON.stringify(map)); } catch { /* full: the menu just won't offer it */ }
}

/** Remember where a picture was saved. */
export function rememberSaved(uri, path) {
  if (!uri || !path) return;
  const map = readAll();
  const k = placeKey(uri);
  delete map[k];   // newest last (the oldest leave first)
  map[k] = String(path);
  writeAll(map);
}

/** Where this picture was saved on this computer, or null (not the desktop app, never saved). */
export function savedPathOf(uri) {
  if (!uri || !isDesktop()) return null;
  return readAll()[placeKey(uri)] || null;
}

export function forgetSaved(uri) {
  const map = readAll();
  delete map[placeKey(uri)];
  writeAll(map);
}

/** Show the saved file in its folder → true; false when it is no longer there (then forgotten). */
export async function showSaved(uri) {
  const path = savedPathOf(uri);
  if (!path) return false;
  const shown = await invoke('media_reveal', { path }).catch(() => false);
  if (!shown) forgetSaved(uri);
  return !!shown;
}
