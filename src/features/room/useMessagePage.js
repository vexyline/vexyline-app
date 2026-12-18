import { useSyncExternalStore, useCallback, useEffect, useMemo } from 'react';
import { messageStore } from '../../db/store';

export function useMessagePage(roomId) {
  useEffect(() => { messageStore.load(roomId); }, [roomId]);

  const w = useSyncExternalStore(
    useCallback(l => messageStore.subscribe(roomId, l), [roomId]),
    useCallback(() => messageStore.snapshot(roomId), [roomId]),
  );

  const loadMore = useCallback(() => messageStore.loadMore(roomId), [roomId]);
  const loadTo = useCallback((messageId) => messageStore.loadTo(roomId, messageId), [roomId]);

  // Write the active view lang back to the store so it survives re-entry.
  const setViewLang = useCallback((messageId, lang) => {
    messageStore.patch(roomId, messageId, { viewLang: lang });
  }, [roomId]);

  return useMemo(
    () => ({ data: w.data, all: w.data, hasMore: w.hasMore, loading: w.loading, loadMore, loadTo, setViewLang }),
    [w, loadMore, loadTo, setViewLang]
  );
}
