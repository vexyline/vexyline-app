import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { searchMessages } from '../../db/messages';

// Stable identity for "nothing here", so FlatList doesn't get a new data prop.
const EMPTY = [];
const HIT_LIMIT = 50;

const matchRooms = (list, q) => {
  if (!q) return list;
  const next = list.filter(r =>
    r.title?.toLowerCase().includes(q) || r.code?.toLowerCase().includes(q)
  );
  // Everything matched: keep the identity so no cell re-renders.
  return next.length === list.length ? list : next;
};

/**
 * Three result sets:
 *
 *   all          every room. NOT filtered by the query — it stays mounted and
 *                keeps its scroll offset behind the search layer, so closing
 *                a search is a visibility flip rather than a full re-render.
 *   entityRooms  the selected entity's rooms, same deal.
 *   searchRooms  the filtered set, scoped to the entity when one is selected.
 *                The only thing here that depends on the query.
 *
 * The query is deferred, the entity is not: typing stays at full speed, and a
 * tap on an entity lands in the same frame.
 *
 * Message search is opt-in, because a LIKE over every message per keystroke is
 * not something to do speculatively.
 */
export function useRoomsFilter({ rooms: allRooms, entityId, query }) {
  // A new chat stays out of the list until its first message (`draft`): it
  // used to pop into the list for a moment before the room opened.
  // Identity-stable as well: a new draft (the + button) adds a room to the
  // store, but the visible list is the same — the same array, so the lists and
  // the entity map are NOT rebuilt while the new room is opening.
  const lastRooms = useRef(EMPTY);
  const rooms = useMemo(() => {
    const next = allRooms.some(r => r.draft) ? allRooms.filter(r => !r.draft) : allRooms;
    const prev = lastRooms.current;
    if (prev.length === next.length && next.every((r, i) => r === prev[i])) return prev;
    lastRooms.current = next;
    return next;
  }, [allRooms]);
  const deferredQuery = useDeferredValue(query);
  const raw = deferredQuery.trim();
  const q = raw.toLowerCase();

  const [messageHits, setMessageHits] = useState(null);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const request = useRef(0);

  /** entityId -> rooms, rebuilt only when rooms change. Taps are map lookups. */
  const byEntity = useMemo(() => {
    const map = new Map();
    for (const r of rooms) {
      // A Set, so a room whose contactId is also a participant isn't listed twice.
      // Round 131: its assistants, and the ones that wrote in it (seenAssistantIds, kept by RoomScreen).
      const keys = new Set([r.contactId, r.assistantId, r.serverId, ...(r.participantIds || []), ...(r.assistantIds || []), ...(r.seenAssistantIds || [])]);
      // The people in it by their account too (round 82): contacts are `person:<host>:<account>` since
      // round 80, and a contact's rooms showed zero — the rooms named them by account (guestOf,
      // guestIds) or by the contact's old id.
      for (const acc of [r.guestOf, ...(r.guestIds || [])].filter(Boolean)) {
        keys.add(acc);
        if (r.sync?.instanceId) keys.add(`person:${r.sync.instanceId}:${acc}`);
      }
      keys.forEach((key) => {
        if (!key) return;
        let list = map.get(key);
        if (!list) { list = []; map.set(key, list); }
        list.push(r);
      });
    }
    return map;
  }, [rooms]);

  // Identity-stable: `rooms` itself. These two feed the always-mounted lists.
  const all = rooms;

  const scoped = useMemo(
    () => (entityId ? (byEntity.get(entityId) || EMPTY) : null),
    [byEntity, entityId]
  );
  const entityRooms = scoped || EMPTY;

  // Filtering happens here and nowhere else.
  const searchRooms = useMemo(
    () => (q ? matchRooms(scoped || rooms, q) : EMPTY),
    [scoped, rooms, q]
  );

  // A new query or scope invalidates results, including a search still running.
  useEffect(() => {
    request.current += 1;
    setMessageHits(null);
    setMessagesLoading(false);
  }, [q, entityId]);

  const searchInMessages = useCallback(async () => {
    if (!raw) return;
    const id = ++request.current;
    const scopeIds = scoped ? new Set(scoped.map(r => r.id)) : null;
    setMessagesLoading(true);
    try {
      // Scoping filters after the query, so fetch more when scoped or an
      // entity's hits can be crowded out by other rooms.
      const rows = await searchMessages(raw, { limit: scopeIds ? HIT_LIMIT * 4 : HIT_LIMIT });
      if (id !== request.current) return;
      const titles = new Map(rooms.map(r => [r.id, r.title || r.code]));
      setMessageHits(
        rows
          .filter(m => !scopeIds || scopeIds.has(m.room_id))
          .slice(0, HIT_LIMIT)
          .map(m => ({
            id: m.id,
            roomId: m.room_id,
            roomTitle: titles.get(m.room_id) || '',
            text: m.original_text,
          }))
      );
    } catch (e) {
      if (id !== request.current) return;
      console.warn('[search] messages', e);
      setMessageHits([]);
    } finally {
      if (id === request.current) setMessagesLoading(false);
    }
  }, [raw, scoped, rooms]);

  return {
    all,
    entityRooms,
    searchRooms,
    hasQuery: !!raw,
    messageHits,
    messagesLoading,
    searchInMessages,
    stale: deferredQuery !== query,
  };
}

export default useRoomsFilter;
