import { useCallback, useRef, useState } from 'react';

/** State for one ConfirmDialog. ask({ title, message, confirmLabel, destructive, onConfirm }). */
export function useConfirmDialog() {
  const [confirm, setConfirm] = useState(null);
  const current = useRef(null);
  current.current = confirm;

  const ask = useCallback(opts => setConfirm(opts), []);
  const close = useCallback(() => setConfirm(null), []);

  const run = useCallback(() => {
    const fn = current.current?.onConfirm;
    setConfirm(null);
    // Paint the dismissal before mutating the list it sits on top of.
    if (fn) requestAnimationFrame(fn);
  }, []);

  return { confirm, ask, close, run };
}

export default useConfirmDialog;
