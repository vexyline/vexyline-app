/**
 * SERVER MODE (round 30 S2): with a server picked in the Rooms entity bar,
 * the whole app is "inside" it — the tab headers show the server's avatar
 * and name instead of the Vexyline logo, Rooms lists its rooms and the entity
 * bar its members, Settings leads with the server's own settings, and the
 * Notebook says whose it is (a server's shared Notebook is phase 4).
 *
 * Outside React state on purpose: the three tab screens read it with
 * useSyncExternalStore, so entering / leaving re-renders only their headers.
 */
import { useContext, useEffect, useRef, useState, useSyncExternalStore, startTransition } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { useSelector } from 'react-redux';

let spaceId = null;
const listeners = new Set();

export const getSpace = () => spaceId;
export function setSpace(id) {
  const next = id || null;
  if (next === spaceId) return;
  spaceId = next;
  listeners.forEach(l => { try { l(); } catch { /* */ } });
}
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** For HEADERS: changes in the same frame as the tap (the ✕ answers at once). */
export const useSpaceIdNow = () => useSyncExternalStore(subscribe, getSpace);

/**
 * For screen BODIES (round 40 N3): the change arrives as a TRANSITION — the
 * header has already switched, the heavy lists follow without blocking the
 * tap (useSyncExternalStore alone made every tab re-render synchronously, so
 * leaving server mode waited for all three).
 */
export function useSpaceId() {
  const [id, setId] = useState(getSpace);
  // The tab in view FIRST (round 59): all three tab screens are mounted, and their changes were
  // one transition — the Library's heavy list held back Settings (and the other way round).
  // The screen you are looking at follows at once; the others a moment later, on their own.
  const nav = useContext(NavigationContext);
  const timer = useRef(null);
  useEffect(() => {
    const apply = () => { const next = getSpace(); startTransition(() => setId(next)); };
    const off = subscribe(() => {
      clearTimeout(timer.current);
      if (!nav || nav.isFocused()) apply();
      else timer.current = setTimeout(apply, 450);
    });
    // Looked at before its turn came: now.
    const offFocus = nav?.addListener?.('focus', () => { clearTimeout(timer.current); apply(); });
    return () => { off(); offFocus?.(); clearTimeout(timer.current); };
  }, [nav]);
  useEffect(() => { if (id !== getSpace()) setId(getSpace()); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return id;
}

/** The server we are inside, or null (left, kicked, or not a remote server). `now`: for headers. */
export function useSpace({ now = false } = {}) {
  const urgent = useSpaceIdNow();
  const later = useSpaceId();
  const id = now ? urgent : later;
  const server = useSelector(st => (id ? (st.contacts?.servers || []).find(s => s.id === id) : null)) || null;
  return id && server?.instanceId ? server : null;
}
