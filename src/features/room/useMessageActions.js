import { useCallback, useMemo, useRef } from 'react';
import * as Clipboard from 'expo-clipboard';

/**
 * The per-message action set handed to the context menu, plus the two audio
 * callbacks the list needs.
 *
 * useMessageAudio returns a fresh object most renders, so it goes through a
 * ref. Naming it in a dep array here invalidates every memoised cell in the
 * list whenever any playback field changes.
 */
export function useMessageActions({
  currentUserId, ownAccountId = null, t, audio, getSettings, getDraft,
  menuStore, selectionStore,
  translateMessage, removeTranslation, removeMessages,
  onOpenTranslatePicker, onOpenInfo,
  resolveSpeech,            // (message) → the message to speak (a document reply → its document)
}) {
  const audioRef = useRef(audio);
  audioRef.current = audio;
  const resolveRef = useRef(resolveSpeech);
  resolveRef.current = resolveSpeech;

  const playAudio = useCallback((raw) => {
    const m = resolveRef.current?.(raw) || raw;
    return audioRef.current.speak(m, { lang: m.sourceLang, title: m.displayName });
  }, []);
  const cancelAudio = useCallback((m) => audioRef.current.cancel(m.id), []);

  const buildMessageContext = useCallback((raw) => {
    const message = { ...raw, isOwn: raw.userId === currentUserId || raw.isOwn || (!!ownAccountId && raw.userId === ownAccountId && raw.role !== 'assistant') };
    return {
      message,
      t,
      hasAudio: message.audio?.status === 'ready',
      // Every message has info; assistant replies with a snapshot have the
      // full generation record.
      hasGenerationInfo: !!message.snapshotId,
      speak: playAudio,
      copy: (m) => Clipboard.setStringAsync(m.originalText || ''),
      edit: (m) => {
        const draft = getDraft();
        draft.setText(m.originalText || '');
        draft.setEditingId(m.id);
      },
      info: (m) => { menuStore.close(); onOpenInfo?.(m); },
      openTranslatePicker: (m) => { menuStore.close(); onOpenTranslatePicker(m); },
      retranslate: (m) => {
        const lang = Object.keys(m.translations || {})[0] || getSettings().targetLang;
        translateMessage(m, lang, { force: true });
      },
      removeTranslation: (m) => {
        const langs = Object.keys(m.translations || {});
        if (langs.length) removeTranslation(m, langs[langs.length - 1]);
      },
      select: (m) => selectionStore.start(m.id),
      remove: (m) => removeMessages([m.id]),
    };
  }, [currentUserId, ownAccountId, t, playAudio, getDraft, getSettings, menuStore, selectionStore,
      translateMessage, removeTranslation, removeMessages, onOpenTranslatePicker, onOpenInfo]);

  return useMemo(
    () => ({ playAudio, cancelAudio, buildMessageContext }),
    [playAudio, cancelAudio, buildMessageContext],
  );
}

export default useMessageActions;
