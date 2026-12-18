/**
 * WEB stand-in for expo-secure-store (round 64). A browser has no keychain: values go to this
 * site's localStorage, which only this origin can read. Sign-out removes them. The web app shows
 * that tokens live in the browser (Settings → Security on the web).
 */
const PREFIX = 'vx.secure.';
const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };

export const AFTER_FIRST_UNLOCK = 0;
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1;
export const ALWAYS = 2;
export const WHEN_PASSCODE_SET_THIS_DEVICE_ONLY = 3;
export const WHEN_UNLOCKED = 4;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 5;

export function getItem(key) { return ls()?.getItem(PREFIX + key) ?? null; }
export function setItem(key, value) {
  try { ls()?.setItem(PREFIX + key, String(value)); }
  catch (e) {
    // Full (round 77): the web file system's copies make room (they are in IndexedDB too), then
    // again — a token that is not saved signs this device out at its next refresh.
    try { globalThis.__vxFreeLocalStorage?.(); } catch { /* */ }
    ls()?.setItem(PREFIX + key, String(value));
  }
}
export async function getItemAsync(key) { return getItem(key); }
export async function setItemAsync(key, value) { setItem(key, value); }
export async function deleteItemAsync(key) { ls()?.removeItem(PREFIX + key); }
export async function isAvailableAsync() { return !!ls(); }
export function canUseBiometricAuthentication() { return false; }
