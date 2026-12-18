/**
 * useKeyboardHeight — JS-side keyboard height, only subscribed while `active`.
 *
 * Returns the height the keyboard covers *of the window*. If the platform
 * already shrank the window (adjustResize without edge-to-edge), the caller's
 * winH has accounted for it — use `overlapWith(winH)` to avoid subtracting
 * twice.
 */
import { useEffect, useMemo, useState } from 'react';
import { Dimensions, Keyboard, Platform } from 'react-native';

const read = () => (Keyboard.isVisible() ? Keyboard.metrics()?.height ?? 0 : 0);

export function useKeyboardHeight(active = true) {
  const [h, setH] = useState(read);

  useEffect(() => {
    if (!active) { setH(0); return; }
    setH(read());

    const showEvt = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const a = Keyboard.addListener(showEvt, e => setH(e?.endCoordinates?.height ?? 0));
    const b = Keyboard.addListener(hideEvt, () => setH(0));
    return () => { a.remove(); b.remove(); };
  }, [active]);

  return h;
}

/** How much of a container of height `winH` is actually covered. */
export function useKeyboardOverlap(winH, active = true) {
  const kb = useKeyboardHeight(active);
  return useMemo(() => {
    const screenH = Dimensions.get('screen').height;
    const alreadyShrunk = Math.max(0, screenH - winH);
    return Math.max(0, kb - alreadyShrunk);
  }, [kb, winH]);
}

export default useKeyboardHeight;
