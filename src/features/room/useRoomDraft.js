/**
 * useRoomDraft — keeps the input text (and any in-progress edit) per room, so
 * leaving and re-entering a conversation restores what you were typing.
 *
 * The text itself lives in local state for typing performance; it's mirrored
 * into Redux on a 400 ms debounce and once more on unmount.
 * Persist `rooms.drafts` with redux-persist to survive app restarts.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setDraft } from '../../store/slices/roomsSlice';

const DEBOUNCE = 400;

export function useRoomDraft(roomId) {
  const dispatch = useDispatch();
  const saved = useSelector(s => s.rooms.drafts?.[roomId]);

  const [text, setText] = useState(saved?.text || '');
  const [editingId, setEditingId] = useState(saved?.editingId || null);

  const latest = useRef({ text, editingId });
  latest.current = { text, editingId };
  const timer = useRef(null);

  // re-hydrate when switching rooms without unmounting the screen
  useEffect(() => {
    setText(saved?.text || '');
    setEditingId(saved?.editingId || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const persist = useCallback(() => {
    dispatch(setDraft({
      roomId,
      text: latest.current.text,
      editingId: latest.current.editingId,
    }));
  }, [dispatch, roomId]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(persist, DEBOUNCE);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [text, editingId, persist]);

  useEffect(() => () => { persist(); }, [persist]);

  const clear = useCallback(() => {
    setText('');
    setEditingId(null);
    dispatch(setDraft({ roomId, text: '', editingId: null }));
  }, [dispatch, roomId]);

  return { text, setText, editingId, setEditingId, clear };
}

export default useRoomDraft;
