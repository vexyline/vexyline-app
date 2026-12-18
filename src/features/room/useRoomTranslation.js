import { useCallback, useMemo } from 'react';
import { messageStore } from '../../db/store';
import { hasTranslation } from '../../db/messages';
import { startJob } from '../../services/jobs/jobs';
import { store } from '../../store';

/** True when only the provider could translate and it's switched off. */
import { translate, hostedTranslationOn } from '../../services/translationService';
import { isPrivateRoom } from '../../services/e2e/privacy';
const tiersOff = () => !hostedTranslationOn(store.getState());

/** On-demand translation of an existing message, plus the view-lang memory. */
export function useRoomTranslation({ roomId, hints, setRoute }) {
  /**
   * Writes into translations[lang]; the bubble picks it up as another view in
   * its cycle list. The disk check matters after a cold start — the window may
   * hold a row whose translations haven't been hydrated yet, and without it we
   * re-translate text that is already on disk.
   */
  const translateMessage = useCallback(async (message, lang, opts = {}) => {
    const { force = false, remember = false } = opts;
    if (!message?.originalText || !lang) return;

    if (!force) {
      if (message.translations?.[lang]) return;
      if (await hasTranslation(message.id, lang)) return;
    }
    if (remember && message.sourceLang) setRoute(message.sourceLang, lang);

    messageStore.patch(roomId, message.id, { isTranslating: true });
    try {
      let engine = null;
      let reason = null;
      // A job like every other piece of work (visible in Jobs, cancellable).
      const job = startJob({ kind: 'translate', title: `Translate to ${String(lang).toUpperCase()}`, roomId });
      // A stuck engine must not leave the bubble spinning: 45 s, then "failed".
      let timer = null;
      const out = await Promise.race([
        translate(
          message.originalText, message.sourceLang || 'auto', lang, hints,
          { localOnly: isPrivateRoom(roomId), onEngine: (e) => { engine = e; job.detail(e); }, onError: (r) => { reason = r; } },
        ),
        new Promise((resolve) => { timer = setTimeout(() => { reason = reason || 'Timed out — the translation engine did not answer.'; resolve(null); }, 45000); }),
      ]).catch((e) => { job.fail(e?.message || 'failed'); throw e; }).finally(() => clearTimeout(timer));
      if (out) job.done({ result: { engine, chars: out.length } });
      else job.fail(reason || (tiersOff() ? 'Provider translation is off (Settings → Translation).' : 'No translation came back.'));
      if (!out) {
        messageStore.patch(roomId, message.id, {
          isTranslating: false, translationFailed: true,
          translationTarget: lang,   // what "tap to retry" retries
          // WHY it failed, shown on the message (it used to be log-only).
          translationError: reason || (tiersOff() ? 'Provider translation is off — Settings → Translation.' : null),
        });
        return;
      }
      messageStore.setTranslation(roomId, message.id, lang, out, engine);
    } catch {
      messageStore.patch(roomId, message.id, { isTranslating: false });
    }
  }, [roomId, hints, setRoute]);

  /**
   * Drop one on-demand translation. The room's automatic targets come back on
   * the next message; this only removes what the reader added themselves.
   */
  const removeTranslation = useCallback((message, lang) => {
    messageStore.removeTranslation(roomId, message.id, lang);
  }, [roomId]);

  /** Persist which view the reader cycled to, so it survives leaving. */
  const setViewLang = useCallback((messageId, lang) => {
    messageStore.patch(roomId, messageId, { viewLang: lang });
  }, [roomId]);

  return useMemo(
    () => ({ translateMessage, removeTranslation, setViewLang }),
    [translateMessage, removeTranslation, setViewLang]
  );
}

export default useRoomTranslation;
