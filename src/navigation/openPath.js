/**
 * Opens a page of the app from its path (round 118 — deep links on the phone and the desktop app):
 * the navigator's own path config (linking.js) turns it into screens. Signed out (or the lock still
 * up): kept, and opened as soon as the app's screens are there.
 */
import { getStateFromPath, getActionFromState } from '@react-navigation/native';
import { linkingConfig } from './linking';
import { navRef } from './navRef';

let pending = null;

export function openAppPath(path) {
  pending = path;
  return flushAppPath();
}

/** Called on every navigation change: a kept page opens once the app is shown. */
export function flushAppPath() {
  if (!pending || !navRef.isReady()) return false;
  const root = navRef.getRootState();
  if (!root?.routeNames?.includes('Tabs')) return false;
  const path = pending;
  pending = null;
  const state = getStateFromPath(path, linkingConfig);
  if (!state) return false;
  const action = getActionFromState(state, linkingConfig);
  if (action) navRef.dispatch(action); else navRef.resetRoot(state);
  return true;
}
