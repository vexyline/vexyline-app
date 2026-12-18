/**
 * Web (round 84): pressing this must not take focus from the text box — holding the mic closed the
 * phone's keyboard (and the room jumped). The press itself still reaches the button and its gestures.
 *
 *   const ref = useNoFocusSteal();  <View ref={ref} …/>
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

export function useNoFocusSteal() {
  const ref = useRef(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const el = ref.current;
    if (!el?.addEventListener) return undefined;
    const keep = (e) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('mousedown', keep);
    el.addEventListener('touchstart', keep, { passive: false });
    return () => { el.removeEventListener('mousedown', keep); el.removeEventListener('touchstart', keep); };
  }, []);
  return ref;
}
export default useNoFocusSteal;
