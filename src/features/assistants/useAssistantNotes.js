/**
 * The notes an assistant keeps about the user. Loads after the navigation
 * transition (SQLite read) and reloads when the memory writer changes them.
 * Pass null to stay idle (e.g. while a sheet is closed).
 */
import { afterInteractions } from '../../utils/afterInteractions';
import { useCallback, useEffect, useState } from 'react';
import { listMemory, deleteMemory } from '../../db/snapshots';
import { onMemoryChanged } from '../../services/context/memoryWriter';

export function useAssistantNotes(assistantId) {
  const [notes, setNotes] = useState([]);

  useEffect(() => {
    if (!assistantId) return undefined;
    let alive = true;
    const load = () => listMemory(assistantId)
      .then(rows => { if (alive) setNotes(rows || []); })
      .catch(() => {});
    const task = afterInteractions(load);
    const off = onMemoryChanged(assistantId, load);
    return () => { alive = false; task.cancel(); off(); };
  }, [assistantId]);

  const remove = useCallback((id) => {
    setNotes(prev => prev.filter(n => n.id !== id));
    deleteMemory(id).catch(() => {});
  }, []);

  return { notes, remove };
}

export default useAssistantNotes;
