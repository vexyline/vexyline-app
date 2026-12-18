import { useEffect } from 'react';
import { messageStore } from '../../db/store';
import { PREFETCH_COUNT } from './constants';

/**
 * Warms the first rooms on screen so opening one paints immediately.
 *
 * Top of the list goes last: every prefetch touches messageStore's LRU, and
 * prefetching in list order made the most likely rooms the first evicted.
 */
export function usePrefetchRooms(rooms) {
  useEffect(() => {
    if (!rooms.length) return undefined;
    const run = () => {
      for (let i = Math.min(PREFETCH_COUNT, rooms.length) - 1; i >= 0; i--) {
        messageStore.prefetch(rooms[i].id);
      }
    };
    // Best effort, and never allowed to contend with the first paint.
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(run, { timeout: 500 });
      return () => cancelIdleCallback(id);
    }
    const timer = setTimeout(run, 120);
    return () => clearTimeout(timer);
  }, [rooms]);
}

export default usePrefetchRooms;
