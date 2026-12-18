/**
 * Exactly one player UI at a time.
 *
 * ArtifactScreen wants the transport docked under its header; every other
 * screen wants the floating mini bar. Rather than each screen hiding the
 * other's chrome, a mounted inline player CLAIMS the slot and the root host
 * renders nothing while that claim stands.
 *
 * Deliberately outside React: the root host must not re-render the whole app
 * tree when a claim changes, and the claim has to survive a frozen screen
 * (enableFreeze keeps the inline player mounted while it's in the background,
 * which is exactly why releases are keyed — see below).
 *
 * Claims are a STACK, not a single slot. Navigating artifact A → artifact B
 * mounts B before A unmounts (detachPreviousScreen: false), so a single
 * `owner` variable would have B's claim overwritten by A's release and the
 * mini bar would reappear over B. Last claim wins; releasing a claim that
 * isn't on top just removes it from the stack.
 */
import { useEffect } from 'react';
import { useSyncExternalStore } from 'react';

let stack = [];                  // claim ids, most recent last
const listeners = new Set();

const emit = () => listeners.forEach(l => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/**
 * Claim the slot. Returns a release function — call it exactly once.
 * The id need only be unique per live claim (`artifact:${id}` is fine).
 */
export function claimPlayerSlot(id) {
  const token = { id };
  stack.push(token);
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    stack = stack.filter(t => t !== token);
    emit();
  };
}

/** Who owns the slot right now, or null. */
const currentOwner = () => (stack.length ? stack[stack.length - 1].id : null);

/** True when nothing has claimed the slot — the root host renders the mini bar. */
export function usePlayerSlotFree() {
  return useSyncExternalStore(subscribe, () => stack.length === 0);
}

/** The owning claim's id, for debugging or for a host that wants to branch. */
export function usePlayerSlotOwner() {
  return useSyncExternalStore(subscribe, currentOwner);
}

/**
 * Claim for the life of the component, while `active`.
 *
 * The identity comparison in the effect is on `id` and `active` only, so a
 * re-render never churns the claim. Passing `active: false` (e.g. an audio
 * artifact whose file is missing) releases without unmounting.
 */
export function useClaimPlayerSlot(id, active = true) {
  useEffect(() => {
    if (!active || !id) return undefined;
    return claimPlayerSlot(id);
  }, [id, active]);
}

/** Test/reset hook. Never call this from app code. */
export function __resetPlayerSlots() {
  stack = [];
  emit();
}
