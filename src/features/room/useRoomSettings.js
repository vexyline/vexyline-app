/**
 * useRoomSettings — the single read path for anything language-related.
 *
 * Selectors are deliberately narrow (settings object + the two ui defaults);
 * `useSelector(s => s.rooms)` would re-render the whole room on every token.
 */
import { useMemo, useCallback } from 'react';
import { useSelector, useDispatch, shallowEqual } from 'react-redux';
import { updateRoomSettings } from '../../store/slices/roomsSlice';
import { resolveRoomSettings } from '../../constants/roomSettings';

export function useRoomSettings(roomId) {
  const dispatch = useDispatch();

  const raw = useSelector(s => (
    s.rooms.activeRoom?.id === roomId
      ? s.rooms.activeRoom
      : s.rooms.rooms.find(r => r.id === roomId)
  ), shallowEqual);

  const defaultSourceLang = useSelector(s => s.ui.defaultSourceLang);
  const defaultTargetLang = useSelector(s => s.ui.defaultTargetLang);
  const defaultTranslationMode = useSelector(s => s.ui.defaultTranslationMode);
  const defaultTranscribeVoice = useSelector(s => !!s.ui.defaultTranscribeVoice);

  const settings = useMemo(
    () => resolveRoomSettings(raw, { defaultSourceLang, defaultTargetLang, defaultTranslationMode, defaultTranscribeVoice }),
    [raw?.settings, raw?.sourceLang, raw?.targetLang, defaultSourceLang, defaultTargetLang, defaultTranslationMode, defaultTranscribeVoice]
  );

  const setRoute = useCallback((from, to) => {
    if (!from || !to || from === to) return;
    dispatch(updateRoomSettings({
      roomId,
      settings: { langRoutes: { ...(settings.langRoutes || {}), [from]: to } },
    }));
  }, [dispatch, roomId, settings.langRoutes]);

  const update = useCallback(
    (patch) => dispatch(updateRoomSettings({ roomId, settings: patch })),
    [dispatch, roomId]
  );

  return [settings, update, setRoute];
}
