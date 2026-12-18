import { useEffect, useState } from 'react';
import { messageStore } from '../../db/store';

/** true = definitely empty, false = definitely has rows, null = unknown. */
export function useRoomEmptyHint(roomId) {
  const [hint, setHint] = useState(() => {
    const p = messageStore.preview(roomId);
    return p === undefined ? null : p === null;
  });
  useEffect(() => {
    if (!roomId) return undefined;
    const read = () => {
      const p = messageStore.preview(roomId);
      setHint(p === undefined ? null : p === null);
    };
    read();
    return messageStore.subscribePreview(roomId, read);
  }, [roomId]);
  return hint;
}
export default useRoomEmptyHint;
