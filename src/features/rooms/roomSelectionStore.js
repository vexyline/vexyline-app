import { createContext, useContext, useCallback, useSyncExternalStore } from 'react';

/**
 * Room-list selection, outside React.
 *
 * Selection state in useState re-rendered RoomsScreen on every tap, which
 * rebuilt renderItem and re-rendered every mounted card — and, because the
 * header/feed/guest-strip were conditioned on it, unmounted them and shifted
 * the layout. Now only the header and the tapped card hear about it.
 */
export function createRoomSelectionStore() {
  let ids = null;
  let anchor = null;   // the last item touched (range selection)
  let order = [];      // the list's ids, in display order
  const perId = new Map();
  const global = new Set();

  const emit = (changed) => {
    if (changed) changed.forEach(id => perId.get(id)?.forEach(l => l()));
    global.forEach(l => l());
  };

  return {
    isActive: () => ids !== null,
    count: () => (ids ? ids.size : 0),
    has: (id) => !!ids && ids.has(id),
    ids: () => (ids ? [...ids] : []),

    subscribeId(id, l) {
      let set = perId.get(id);
      if (!set) { set = new Set(); perId.set(id, set); }
      set.add(l);
      return () => { set.delete(l); if (!set.size) perId.delete(id); };
    },
    subscribeGlobal(l) { global.add(l); return () => global.delete(l); },

    start(id) {
      anchor = id;
      const prev = ids;
      ids = new Set([id]);
      emit([id, ...(prev ? [...prev] : [])]);
    },
    toggle(id) {
      if (!ids) { this.start(id); return; }
      anchor = id;
      const next = new Set(ids);
      if (next.has(id)) next.delete(id); else next.add(id);
      const prev = ids;
      ids = next.size ? next : null;
      emit(ids ? [id] : [...prev]);
    },
    // Range selection: long-press in selection mode selects everything between
    // the last item touched (the anchor) and this one, in the list's order —
    // top to bottom or bottom to top.
    setOrder(list) { order = list || []; },
    extendTo(id) {
      if (!ids) { this.start(id); return; }
      const a = order.indexOf(anchor); const b = order.indexOf(id);
      if (a < 0 || b < 0) { this.toggle(id); return; }
      const [lo, hi] = a < b ? [a, b] : [b, a];
      const added = order.slice(lo, hi + 1).filter(x => !ids.has(x));
      ids = new Set([...ids, ...added]);
      anchor = id;
      emit(added.length ? added : [id]);
    },
    clear() {
      if (!ids) return;
      const prev = ids;
      ids = null;
      emit([...prev]);
    },
  };
}

export const RoomSelectionContext = createContext(null);

export function useRoomSelected(id) {
  const store = useContext(RoomSelectionContext);
  return useSyncExternalStore(
    useCallback(l => store.subscribeId(id, l), [store, id]),
    useCallback(() => store.has(id), [store, id]),
  );
}

// Outside Rooms (the Notebook's "+" is the same FabButton) there is no
// store: nothing is selected. It crashed the Notebook.
const noop = () => () => {};
export function useRoomSelectionActive() {
  const store = useContext(RoomSelectionContext);
  return useSyncExternalStore(
    useCallback(l => (store ? store.subscribeGlobal(l) : noop()), [store]),
    useCallback(() => (store ? store.isActive() : false), [store]),
  );
}

export function useRoomSelectionCount() {
  const store = useContext(RoomSelectionContext);
  return useSyncExternalStore(
    useCallback(l => store.subscribeGlobal(l), [store]),
    useCallback(() => store.count(), [store]),
  );
}
