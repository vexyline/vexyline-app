/**
 * "Choose entries in the Notebook" for another screen (round 33 H7: what a
 * host syncs). The asker sets a request; the Notebook opens in selection
 * mode — search and filters work as usual — with a bar that says what the
 * choice is for, and hands the ids back on Done.
 *
 *   requestPick({ title, initial: [ids], onDone(ids), onCancel? })
 *   usePickRequest() → the request or null; finishPick(ids|null)
 */
import { useSyncExternalStore } from 'react';

let current = null;
const subs = new Set();
const emit = () => subs.forEach(f => f());

export function requestPick(req) { current = { ...req, at: Date.now() }; emit(); }
export function finishPick(ids) {
  const r = current;
  current = null;
  emit();
  if (!r) return;
  if (ids) r.onDone?.(ids); else r.onCancel?.();
}
export const pickRequest = () => current;
export function usePickRequest() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current);
}
