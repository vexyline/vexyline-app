/**
 * Hiding the app's tab bar from a screen inside the tabs (an app in full
 * screen opened from the Notebook — round 31 L13). A tiny store the tab
 * navigator reads; a screen hides it while it needs to and MUST give it back
 * (useHideTabBar does, on change and on unmount).
 */
import { useEffect, useSyncExternalStore } from 'react';

const hiders = new Set();
const listeners = new Set();
const emit = () => listeners.forEach(l => l());

export const useTabBarHidden = () => useSyncExternalStore(
  (l) => { listeners.add(l); return () => listeners.delete(l); },
  () => hiders.size > 0,
);

export function useHideTabBar(key, hidden) {
  useEffect(() => {
    if (!hidden) return undefined;
    hiders.add(key); emit();
    return () => { hiders.delete(key); emit(); };
  }, [key, hidden]);
}
