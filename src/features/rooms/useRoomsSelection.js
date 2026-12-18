import { useCallback, useRef } from 'react';

/**
 * Multi-select on the room list. Every handler is stable for the screen's life,
 * so renderItem never rebuilds because of them.
 */
export function useRoomsSelection({
  selectionStore, rooms, entity, openRoom, removeRooms, ask, t,
}) {
  const latest = useRef(null);
  latest.current = { rooms, entity, openRoom, removeRooms, ask, t };

  const onPress = useCallback((room) => {
    if (selectionStore.isActive()) { selectionStore.toggle(room.id); return; }
    const cur = latest.current;
    // RoomCard is memoized on painted fields only, so the room it hands back
    // can be missing a change like new settings. Open the current one.
    const fresh = cur.rooms.find(r => r.id === room.id) || room;
    cur.openRoom(fresh, cur.entity);
  }, [selectionStore]);

  const onLongPress = useCallback((room) => {
    if (selectionStore.isActive()) selectionStore.extendTo(room.id);   // a range from the last one touched
    else selectionStore.start(room.id);
  }, [selectionStore]);

  const exit = useCallback(() => selectionStore.clear(), [selectionStore]);

  const deleteSelected = useCallback(() => {
    const ids = selectionStore.ids();
    if (!ids.length) return;
    const { ask: askFn, t: tr, removeRooms: remove } = latest.current;
    askFn({
      title: ids.length > 1
        ? tr('rooms.deleteMany', 'Delete {{length}} rooms?', { length: ids.length })
        : tr('rooms.deleteOne', 'Delete room?'),
      message: tr('rooms.deleteBody', 'This cannot be undone.'),
      confirmLabel: tr('common.delete', 'Delete'),
      destructive: true,
      onConfirm: () => { remove(ids); selectionStore.clear(); },
    });
  }, [selectionStore]);

  return { onPress, onLongPress, exit, deleteSelected };
}

export default useRoomsSelection;
