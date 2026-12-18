import { createContext, useContext, useSyncExternalStore } from 'react';

/**
 * Which bubble's menu is open, and where. This was React state on RoomScreen,
 * so every tap re-rendered the screen — rebuilding every callback and handing
 * MessageList fresh props with a hundred cells mounted. One leaf subscribes
 * instead.
 *
 * kind: 'message' | 'pending'
 */
export function createMenuStore() {
  let state = { open: false, kind: null, message: null, position: null };
  const subs = new Set();
  const emit = () => subs.forEach(f => f());

  return {
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    get: () => state,
    openFor: (kind, message, position) => {
      state = { open: true, kind, message, position };
      emit();
    },
    close: () => {
      if (!state.open) return;
      state = { open: false, kind: null, message: null, position: null };
      emit();
    },
  };
}

export const MenuContext = createContext(null);
export const useMenuStore = () => useContext(MenuContext);
export function useMenuState() {
  const store = useContext(MenuContext);
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
