/**
 * "REDUCE MOTION", RESPECTED EVERYWHERE (round 139). The system's setting, read once and followed as it
 * changes (AccessibilityInfo): decorative loops — pulses, shimmers, breathing dots, the welcome screen's
 * falling letters — rest in a still state while it is on. Spinners that say "working" keep turning
 * (motion that carries meaning is allowed); Reanimated's own animations follow the setting already.
 *
 *   reduceMotion()        the setting now (sync)
 *   useReduceMotion()     the same, re-rendering when it changes
 */
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

let reduced = false;
const subs = new Set();
const set = (v) => { const x = !!v; if (x === reduced) return; reduced = x; subs.forEach((l) => { try { l(); } catch { /* */ } }); };
try {
  AccessibilityInfo.isReduceMotionEnabled?.().then(set).catch(() => {});
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', set);
} catch { /* a platform without it: never reduced */ }

export const reduceMotion = () => reduced;
/** Tests. */
export const __setReduceMotion = set;

export function useReduceMotion() {
  return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => reduced, () => false);
}
