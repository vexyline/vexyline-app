/**
 * ONE TAB AT A TIME (round 73, web). The app's database can be open in one tab only. Instead of trying
 * for seconds and then failing, a tab asks the browser at once (Web Locks): free → this tab is the
 * app; taken → it shows "Vexyline is open in another tab" with **Use here**. Use here asks the other
 * tab (BroadcastChannel) to step aside: it closes its database, gives up the lock and turns into the
 * same screen; this tab then opens. Phones (and browsers without Web Locks) never wait on this.
 */
import { Platform } from 'react-native';

const NAME = 'vexyline-app';
const supported = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.locks && typeof BroadcastChannel !== 'undefined';
let release = null;
let channel = null;

/** The address of the "open in another tab" screen (a tab that stepped aside goes there). */
export const STANDBY = 'standby';
export const isStandby = () => Platform.OS === 'web' && typeof location !== 'undefined' && new URLSearchParams(location.search).has(STANDBY);

/** Take the app for this tab if no other tab has it. → true (ours, or nothing to share) / false (another tab has it). */
export function claim() {
  if (!supported()) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks.request(NAME, { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(false); return undefined; }
      resolve(true);
      return new Promise((r) => { release = r; });   // held until we step aside
    }).catch(() => resolve(true));
  });
}

/** While this tab is the app: when another tab asks for it, `stepAside()` runs (close the database). */
export function serve(stepAside) {
  if (!supported()) return;
  channel = channel || new BroadcastChannel(NAME);
  channel.onmessage = async (e) => {
    if (e.data !== 'yield' || !release) return;
    try { await stepAside(); } catch { /* close what can be closed */ }
    const r = release; release = null; r();
    const u = new URL(location.href);
    u.searchParams.set(STANDBY, '1');
    location.replace(u.toString());
  };
}

/** Ask the tab that has the app to give it to this one; resolves when it has (or after `ms`). */
export function takeOver(ms = 8000) {
  if (!supported()) return Promise.resolve(true);
  const ch = new BroadcastChannel(NAME);
  ch.postMessage('yield');
  return new Promise((resolve) => {
    const timer = setTimeout(() => { ch.close(); resolve(false); }, ms);
    // Waiting for the lock means waiting for the other tab to let go; then let go at once (the page reloads to open).
    navigator.locks.request(NAME, () => { clearTimeout(timer); ch.close(); resolve(true); return undefined; }).catch(() => resolve(false));
  });
}

/** Open the app in this tab: the address without the standby mark, loaded again. */
export function openHere() {
  const u = new URL(location.href);
  u.searchParams.delete(STANDBY);
  location.replace(u.toString());
}
