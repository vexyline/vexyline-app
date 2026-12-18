/**
 * Selection lives outside React so toggling one message re-renders one cell.
 * Passing a Set down through renderItem invalidates renderItem on every tap,
 * which re-renders the whole mounted window.
 *
 * Two channels:
 *   - per-id: fires only for ids that actually changed
 *   - global: fires on enter/exit and on count change (top bar, checkboxes)
 *
 * Snapshots are primitives only. useSyncExternalStore compares by identity,
 * so returning ids() (a fresh array) from a getSnapshot would loop forever.
 */
import { createContext, useContext, useCallback, useSyncExternalStore } from 'react';

export function createSelectionStore() {
  let ids = null;
  let anchor = null;   // the last item touched (range selection)
  let order = [];      // the list's ids, in display order                  // Set<string> | null
  let sticky = false;  // begun empty (begin()): stays on at 0 selected until cleared
  const perId = new Map();         // id -> Set<listener>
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

    /** Selection mode with NOTHING selected yet ("0 selected") — or with these ids. */
    begin(initial = []) {
      const prev = ids;
      sticky = true;
      ids = new Set(initial);
      emit([...initial, ...(prev ? [...prev] : [])]);
    },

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
      // Emptying the set exits selection mode — every previously selected cell
      // has to hear about it, not just the one that was tapped.
      ids = next.size || sticky ? next : null;
      emit(ids ? [id] : [...prev]);
    },

    /** Select exactly these (Select all messages). */
    selectAll(allIds) {
      const prev = ids;
      ids = new Set(allIds);
      emit([...allIds, ...(prev ? [...prev] : [])]);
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
      sticky = false;
      if (!ids) return;
      const prev = ids;
      ids = null;
      emit([...prev]);
    },
  };
}

export const SelectionContext = createContext(null);

export function useIsSelected(id) {
  const store = useContext(SelectionContext);
  return useSyncExternalStore(
    useCallback(l => (store ? store.subscribeId(id, l) : () => {}), [store, id]),
    useCallback(() => (store ? store.has(id) : false), [store, id]),
  );
}

export function useSelectionActive() {
  const store = useContext(SelectionContext);
  return useSyncExternalStore(
    useCallback(l => (store ? store.subscribeGlobal(l) : () => {}), [store]),
    useCallback(() => (store ? store.isActive() : false), [store]),
  );
}

export function useSelectionCount() {
  const store = useContext(SelectionContext);
  return useSyncExternalStore(
    useCallback(l => (store ? store.subscribeGlobal(l) : () => {}), [store]),
    useCallback(() => (store ? store.count() : 0), [store]),
  );
}
