/**
 * Preloading = paying a screen's mount cost at idle instead of on the tap.
 *
 * `void SomeScreen` (what AppStack used to do) does nothing: the import is
 * already evaluated at module load. What is actually slow the first time is
 * MOUNTING — building the tree, running the effects, reading the store. So we
 * ask the navigator to instantiate the route while the user is still looking
 * at Rooms. React Navigation 7 exposes this as navigation.preload(name); the
 * PRELOAD action below is the same thing addressed at a specific navigator,
 * which is what we need from outside the tab navigator.
 *
 * Everything is guarded: on a version without PRELOAD support the route simply
 * mounts on first visit, as before.
 */
import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';

export function idle(run, timeout = 1200) {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(run, { timeout });
    return () => cancelIdleCallback(id);
  }
  const t = setTimeout(run, 450);
  return () => clearTimeout(t);
}

/** Preload sibling routes of the navigator this component lives in. */
export function usePreloadRoutes(names) {
  const navigation = useNavigation();
  useEffect(() => idle(() => {
    for (const name of names) {
      try { navigation.preload?.(name); } catch { /* older navigator */ }
    }
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Preload tabs from outside the tab navigator (AppStack's own body). */
export function preloadTabs(navRef, names) {
  return idle(() => {
    // The tabs are NOT the root navigator (they are a screen of the root
    // stack): PRELOAD aimed at the root key named routes it doesn't have —
    // "not handled by any navigator", and the tabs were never preloaded.
    // Find the navigator whose routes include these names, at any depth.
    const find = (state) => {
      if (!state) return null;
      if (names.every(n => (state.routeNames || state.routes?.map(r => r.name) || []).includes(n))) return state;
      for (const r of state.routes || []) {
        const hit = find(r.state);
        if (hit) return hit;
      }
      return null;
    };
    const target = find(navRef?.getRootState?.());
    if (!target?.key) return;   // not mounted yet (or on the landing page)
    for (const name of names) {
      try {
        navRef.dispatch({ type: 'PRELOAD', payload: { name }, target: target.key });
      } catch { /* no-op */ }
    }
  });
}
