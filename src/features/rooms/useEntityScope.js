import { useCallback, useEffect, useMemo, useState } from 'react';

/** Which contact, assistant or server the list is scoped to. */
export function useEntityScope({ contacts, servers, selectionStore }) {
  const [entityId, setEntityId] = useState(null);
  // Someone who is not (yet) a contact, picked from their profile's Message
  // (round 43 S6): held here while picked.
  const [temp, setTemp] = useState(null);

  const entity = useMemo(() => {
    if (!entityId) return null;
    const c = contacts.find(x => x.id === entityId);
    if (c) return c;
    const sv = servers.find(x => x.id === entityId);
    if (sv) return { ...sv, type: 'server' };
    return temp && temp.id === entityId ? temp : null;
  }, [entityId, contacts, servers, temp]);

  // The entity was removed while selected: drop the scope instead of showing
  // an empty list with no way to see what it belonged to.
  useEffect(() => {
    if (entityId && !entity) setEntityId(null);
  }, [entityId, entity]);

  const select = useCallback((e) => {
    if (selectionStore.isActive()) return;
    // URGENT: the header (and the ring) change on the tap. The list swap is
    // the deferred part — the screen reads useDeferredValue(entityId) for it.
    setEntityId(prev => (prev === e.id ? null : e.id));
  }, [selectionStore]);

  const clear = useCallback(() => { setEntityId(null); setTemp(null); }, []);
  /** Pick exactly this one (never a toggle), a contact or not. */
  const show = useCallback((e) => { if (!contacts.some(x => x.id === e.id)) setTemp(e); setEntityId(e.id); }, [contacts]);

  return { entity, select, clear, show };
}

export default useEntityScope;
