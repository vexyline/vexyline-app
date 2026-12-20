/**
 * The confetti's store (round 139; its own file since round 140 so services can call it without the
 * component): celebrate() from anywhere — at most once every few seconds.
 */
export const GAP_MS = 4000;
let current = null;
let lastAt = 0;
const subs = new Set();
const emit = () => subs.forEach((l) => { try { l(); } catch { /* */ } });

/** → whether a burst starts (false within GAP_MS of the last one). o: { x, y } where it bursts from. */
export function celebrate(o = {}) {
  const now = Date.now();
  if (now - lastAt < GAP_MS) return false;
  lastAt = now;
  current = { id: now, x: o.x ?? null, y: o.y ?? null };
  emit();
  return true;
}
export const celebration = () => current;
export function onCelebration(l) { subs.add(l); return () => subs.delete(l); }
export function celebrationDone(id) { if (current?.id === id) { current = null; emit(); } }
export const __resetCelebrate = () => { lastAt = 0; current = null; };
