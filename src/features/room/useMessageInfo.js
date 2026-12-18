/**
 * Everything "Message info" shows about one message, loaded only while the
 * sheet is open. The snapshot is found by the message id; its pointers are
 * resolved against what exists NOW, so deleted sources show as deleted.
 */
import { useEffect, useState } from 'react';
import { snapshotForMessage, resolvePointers } from '../../db/snapshots';

const EMPTY = {
  loading: false, snapshot: null, messages: [], memory: [], chunks: [], failed: false,
};

export function useMessageInfo(message, visible) {
  const [state, setState] = useState(EMPTY);
  const messageId = message?.id || null;
  const isAssistant = message?.role === 'assistant';

  useEffect(() => {
    if (!visible || !messageId || !isAssistant) { setState(EMPTY); return undefined; }
    let alive = true;
    setState({ ...EMPTY, loading: true });

    (async () => {
      try {
        const snapshot = await snapshotForMessage(messageId);
        const resolved = snapshot
          ? await resolvePointers(snapshot.pointers)
          : { messages: [], memory: [], chunks: [] };
        if (alive) setState({ loading: false, snapshot, ...resolved, failed: false });
      } catch {
        if (alive) setState({ ...EMPTY, failed: true });
      }
    })();

    return () => { alive = false; };
    // messageId + snapshot presence: re-read when a streaming reply settles.
  }, [messageId, isAssistant, visible, message?.snapshotId]);

  return state;
}

export default useMessageInfo;
