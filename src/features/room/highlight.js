/** A message briefly highlighted after jumping to it (Message info → Go to message). */
import { useCallback, useSyncExternalStore } from 'react';

let current = null;
let timer = null;
const listeners = new Set();
const emit = () => listeners.forEach(cb => cb());

export function flashMessage(id, ms = 2600) {
  current = id;
  emit();
  clearTimeout(timer);
  timer = setTimeout(() => { current = null; emit(); }, ms);
}

export function useHighlighted(id) {
  const sub = useCallback((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, []);
  return useSyncExternalStore(sub, () => current === id);
}
