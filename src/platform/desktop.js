/**
 * THE DESKTOP APP (round 117 — Tauri on Windows, macOS and Linux). The same web build runs inside it;
 * this is the one place that knows it is there and talks to the app's native side (desktop/src-tauri).
 * In a browser every function here says "not on the desktop" and does nothing.
 */
const tauri = () => (typeof globalThis !== 'undefined' ? globalThis.__TAURI__ : null) || null;

/** Running in the desktop app? */
export const isDesktop = () => !!tauri()?.core?.invoke;

/** A command of the native side (src-tauri/src/*.rs). */
export function invoke(cmd, args = {}) {
  const t = tauri();
  if (!t?.core?.invoke) return Promise.reject(Object.assign(new Error('not_desktop'), { code: 'not_desktop' }));
  return t.core.invoke(cmd, args);
}

/** A channel the native side streams to (download progress). */
export function channel(onMessage) {
  const C = tauri()?.core?.Channel;
  if (!C) return null;
  const ch = new C();
  ch.onmessage = onMessage;
  return ch;
}

/** The system's own browser for a web address (links never open inside the app). */
export function openExternal(url) {
  return invoke('plugin:opener|open_url', { url });
}

/** What the desktop app says about itself (set before the app starts — desktop-boot in lib.rs). */
export const desktopInfo = () => (typeof globalThis !== 'undefined' && globalThis.__VEXY_DESKTOP__) || null;

/** An event from the native side (round 118); → a function that stops listening. */
export function listen(event, cb) {
  const ev = tauri()?.event;
  if (!ev?.listen) return () => {};
  let off = null; let gone = false;
  ev.listen(event, (e) => cb(e?.payload)).then((f) => { if (gone) f(); else off = f; }).catch(() => {});
  return () => { gone = true; if (off) off(); };
}

/**
 * vexyline:// links (round 118): the one the app was opened with, then each one opened while it runs
 * (a second start hands its link to this window — single-instance + deep-link in lib.rs).
 */
export function onDeepLinks(cb) {
  if (!isDesktop()) return () => {};
  invoke('deep_links').then((urls) => (urls || []).forEach(cb)).catch(() => {});
  return listen('deep-link://new-url', (urls) => (Array.isArray(urls) ? urls : [urls]).filter(Boolean).forEach(cb));
}
