import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The entity actions sheet. A picked action runs after the sheet has finished
 * sliding out (BottomSheet's onClosed), never underneath it.
 */
export function useEntitySheet({ entityId, onAction }) {
  const [visible, setVisible] = useState(false);
  const pending = useRef(null);
  const actionRef = useRef(onAction);
  actionRef.current = onAction;

  // Clearing the entity closes the sheet, so re-selecting doesn't reopen it.
  useEffect(() => {
    if (!entityId) { pending.current = null; setVisible(false); }
  }, [entityId]);

  const open = useCallback(() => setVisible(true), []);
  const close = useCallback(() => { pending.current = null; setVisible(false); }, []);
  const pick = useCallback((id) => { pending.current = id; setVisible(false); }, []);

  const onClosed = useCallback(() => {
    const id = pending.current;
    pending.current = null;
    if (id) actionRef.current?.(id);
  }, []);

  return { visible, open, close, pick, onClosed };
}

export default useEntitySheet;
