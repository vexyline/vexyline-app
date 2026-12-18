import { useMemo } from 'react';
import { createSelectionStore } from './selectionStore';
import { createLiveTranscriptStore } from './liveTranscriptStore';
import { createMenuStore } from './menuStore';

/**
 * The three external stores that back this screen. One instance for the life
 * of the room, so every callback reading them is identity-stable and never
 * invalidates a memoised cell.
 */
export function useRoomStores() {
  const selectionStore = useMemo(() => createSelectionStore(), []);
  const liveStore      = useMemo(() => createLiveTranscriptStore(), []);
  const menuStore      = useMemo(() => createMenuStore(), []);

  return useMemo(
    () => ({ selectionStore, liveStore, menuStore }),
    [selectionStore, liveStore, menuStore]
  );
}

export default useRoomStores;
