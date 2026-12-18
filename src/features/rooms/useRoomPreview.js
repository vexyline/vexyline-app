import { useCallback, useSyncExternalStore } from 'react';
import { messageStore } from '../../db/store';

/**
 * The newest message of one room, straight from messageStore. undefined means
 * not known yet, null means the room has no messages.
 */
export function useRoomPreview(roomId) {
  const subscribe = useCallback(l => messageStore.subscribePreview(roomId, l), [roomId]);
  const get = useCallback(() => messageStore.preview(roomId), [roomId]);
  return useSyncExternalStore(subscribe, get);
}

export default useRoomPreview;
