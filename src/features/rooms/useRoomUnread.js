/**
 * How many messages of a room I have not seen (round 56) — people's and assistants', like a
 * messenger's badge. Counted in SQLite when the room's newest message or my read mark changes
 * (not on every render); a room never opened before starts at "seen up to its newest".
 */
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useStore } from 'react-redux';
import { messageStore } from '../../db/store';
import { useSelector, useDispatch } from 'react-redux';
import { unreadCount } from '../../db/messages';
import { markRoomRead } from '../../store/slices/roomsSlice';
import { useRoomPreview } from './useRoomPreview';

// Me = this device's identity AND my account on every linked host (round 64: what I write from a
// call's chat is sent as my host account — it is still mine, never "unread").
const selectMe = (st) => [st.auth?.user?.id, st.auth?.guestId, ...(st.instances?.list || []).map(i => i.accountId)].filter(Boolean).join('|');

/**
 * Everything that arrives while this screen is in front counts as read (round 56 in the room;
 * round 64 also the call screen, whose chat shows the room's lines).
 */
export function useReadWhileFocused(roomId) {
  const store = useStore();
  useFocusEffect(useCallback(() => {
    if (!roomId) return undefined;
    const mark = () => {
      const p = messageStore.preview(roomId);
      const now = new Date().toISOString();
      store.dispatch(markRoomRead({ roomId, at: p?.createdAt && p.createdAt > now ? p.createdAt : now }));
    };
    mark();
    let t = null;
    const off = messageStore.subscribePreview(roomId, () => { if (!t) t = setTimeout(() => { t = null; mark(); }, 800); });
    return () => { off?.(); clearTimeout(t); mark(); };
  }, [roomId, store]));
}

export function useRoomUnread(roomId) {
  const dispatch = useDispatch();
  const readAt = useSelector(st => st.rooms?.readAt?.[roomId] || null);
  const me = useSelector(selectMe);
  const last = useRoomPreview(roomId);
  const [n, setN] = useState(0);
  const lastAt = last?.createdAt || null;
  useEffect(() => {
    if (!roomId || last === undefined) return undefined;
    if (!readAt) {
      // Never marked: everything there now counts as seen (no flood of old "unread" on update).
      dispatch(markRoomRead({ roomId, at: lastAt || new Date().toISOString() }));
      setN(0);
      return undefined;
    }
    if (!lastAt || lastAt <= readAt) { setN(0); return undefined; }
    let live = true;
    unreadCount(roomId, readAt, me.split('|')).then(c => { if (live) setN(c); });
    return () => { live = false; };
  }, [roomId, readAt, lastAt, me, last === undefined]);   // eslint-disable-line react-hooks/exhaustive-deps
  return n;
}
