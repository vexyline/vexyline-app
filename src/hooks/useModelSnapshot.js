import { useCallback, useRef, useSyncExternalStore } from 'react';
import modelManager from '../services/models/modelManager';

/**
 * Per-entry subscription to modelManager.
 *
 * snapshot() returns a fresh object for ids it hasn't tracked yet, which
 * useSyncExternalStore would treat as a change on every read. So the last
 * value is cached, and a new reference is returned only when a rendered
 * field changed. A progress tick re-renders one row, not the screen.
 */
export function useModelSnapshot(id) {
  const cached = useRef(null);

  const getSnapshot = useCallback(() => {
    if (!id) return null;
    const next = modelManager.snapshot(id);
    const prev = cached.current;
    if (
      prev
      && prev.id === id
      && prev.status === next.status
      && prev.progress === next.progress
      && prev.error === next.error
    ) {
      return prev;
    }
    cached.current = { ...next, id };
    return cached.current;
  }, [id]);

  return useSyncExternalStore(modelManager.subscribe, getSnapshot);
}

export default useModelSnapshot;
