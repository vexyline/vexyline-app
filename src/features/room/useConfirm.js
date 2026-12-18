import { useCallback, useRef, useState } from 'react';

/**
 * Confirmation dialog state.
 *
 * `run` and `close` never change identity — the pending descriptor is read
 * from a ref — so ConfirmDialog's props are stable and it doesn't re-render
 * with the rest of the screen.
 *
 * `run` clears the dialog and defers the action by one frame. Running the work
 * inline is what made the dialog sit open for a beat after "Delete": React
 * batched the dismissal with a 40-row list rebuild and painted both together.
 */
export function useConfirm() {
  const [confirm, setConfirm] = useState(null);
  const ref = useRef(null);
  ref.current = confirm;

  const ask = useCallback((descriptor) => setConfirm(descriptor), []);
  const close = useCallback(() => setConfirm(null), []);

  const run = useCallback(() => {
    const fn = ref.current?.onConfirm;
    setConfirm(null);
    if (fn) requestAnimationFrame(fn);
  }, []);

  return { confirm, ask, close, run };
}

export default useConfirm;
