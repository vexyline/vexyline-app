import { useCallback, useRef, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { translate } from '../services/translationService';
import { isPrivateRoom } from '../services/e2e/privacy';
import { resolveTargets } from '../constants/roomSettings';
import { generateLocalId } from '../utils/guestId';
import { messageStore } from '../db/store';
import { detectLanguage } from '../services/translationService';
import { setParticipantLang } from '../store/slices/roomsSlice';
import { appGetState } from '../services/appState';

/** Round 133: the room's assistant (its own Translation order, when it has one), or null. */
function roomAssistant(roomId) {
  try {
    const st = appGetState();
    const room = (st?.rooms?.rooms || []).find(r => r.id === roomId);
    const id = room?.assistantId || room?.assistantIds?.[0];
    return id ? (st?.contacts?.contacts || []).find(c => c.id === id && c.type === 'assistant') || null : null;
  } catch { return null; }
}

const MIN_DETECT_CHARS = 12;   // MLKit is unreliable below this

/**
 * useTranslationPipeline — live bubble lifecycle + the translation chain.
 *
 * Fixed here:
 *
 * 1. `participants` is defaulted. RoomScreen wasn't passing it, so
 *    `participants.filter(...)` threw "Cannot read property 'filter' of
 *    undefined" on the first message.
 *
 * 2. Translations run in PARALLEL. The old `for` loop awaited each target in
 *    turn, so a three-language room waited three round trips before anything
 *    appeared.
 *
 * 3. One target failing no longer kills the whole message. Each target
 *    resolves independently and falls back to an annotated string.
 *
 * 4. TTS is QUEUED, not fired in a loop. Every `speak()` cancels the previous
 *    one, so the old loop over `Object.entries(translations)` meant only the
 *    last language was ever heard. Now they play in sequence.
 *
 * 5. Short text skips detection. MLKit guesses badly under ~12 characters and
 *    a wrong guess poisons `lastLangRef`, which is also the STT hint — so one
 *    bad detection sends the next recording to the wrong recognizer.
 *
 * 6. Stale results are dropped. Leaving a room or starting a new utterance
 *    mid-translation no longer writes into a bubble that's gone.
 */
export function useTranslationPipeline({
  roomId,
  currentUserId,
  displayName,
  participants = [],
  targetLang,          // room default, used when the roster has no languages yet
  langRoutes = {}, 
  hints = null,        // { formality, domain } — honoured by LLM + server tiers
  translateOn = true,
  ttsEnabled,
  speak,
  fallbackLang = 'en',
}) {
  const dispatch = useDispatch();
  const liveMsgId = useRef(null);
  const lastLangRef = useRef(fallbackLang);   // this speaker's language — also the STT hint
  const run = useRef(0);


  // Recomputed only when the roster actually changes, not on every render.
  const targetLangs = useMemo(() => {
    const others = (participants || []).filter(p => p.userId !== currentUserId);
    const known = others.map(p => p.lastDetectedLang).filter(Boolean);
    // A room with nobody else yet (or nobody who has spoken) still needs a
    // target, or the first message translates to nothing.
    return [...new Set(known.length ? known : [targetLang || fallbackLang])];
  }, [participants, currentUserId, targetLang, fallbackLang]);

  const rosterLangs = useMemo(() => (
    (participants || [])
      .filter(p => p.userId !== currentUserId)
      .map(p => p.lastDetectedLang)
      .filter(Boolean)
  ), [participants, currentUserId]);

  // ── Detection + translation ──────────────────────────────────────────────
  const detectLang = useCallback(async (text) => {
    if (text.trim().length < MIN_DETECT_CHARS) return lastLangRef.current;
    // Returns null when detection is off or the result is 'und'.
    return (await detectLanguage(text)) || lastLangRef.current;
  }, []);

  const translateForRoom = useCallback(async (text) => {
    if (!translateOn) {
      const detectedLang = await detectLang(text);
      lastLangRef.current = detectedLang;
      dispatch(setParticipantLang({ participantId: currentUserId, lang: detectedLang }));
      return { detectedLang, translations: {} };
    }
    const detectedLang = await detectLang(text);
    lastLangRef.current = detectedLang;
    dispatch(setParticipantLang({ participantId: currentUserId, lang: detectedLang }));

    const targets = resolveTargets(
      detectedLang,
      { langRoutes, targetLang: targetLang || fallbackLang },
      rosterLangs,
    );
    if (!targets.length) return { detectedLang, translations: {} };
    // Which engine produced each translation — shown in Message info (this
    // is the main path, sending; it never recorded it).
    const engines = {};
    const results = await Promise.all(
      targets.map(async (lang) => {
        try {
          const out = await translate(text, detectedLang, lang, hints, { localOnly: isPrivateRoom(roomId), assistant: roomAssistant(roomId), onEngine: (e) => { engines[lang] = e; } });   // round 120: by the room, not the screen; round 133: its assistant's own order
          return out ? [lang, out] : null;
        } catch { return null; }
      })
    );

    const ok = results.filter(Boolean);
    return {
      detectedLang,
      translations: Object.fromEntries(ok),
      translationEngines: Object.keys(engines).length ? engines : null,
      // Every target failed — the UI shows "couldn't translate", not a fake.
      translationFailed: targets.length > 0 && ok.length === 0,
    };

  }, [detectLang, dispatch, currentUserId, rosterLangs, langRoutes, targetLang, fallbackLang, hints, translateOn]);

  /**
   * Speak translations one after another. In a face-to-face room the
   * translations ARE the output, so they must queue — firing them in a loop
   * means each cancels the last and only one is heard.
   */
  // Each translation saved WITH the engine that produced it (Message info
  // shows it); a plain patch had nowhere to keep that.
  const saveResults = useCallback((id, detectedLang, translations, engines) => {
    messageStore.patch(roomId, id, { sourceLang: detectedLang, isTranslating: false });
    Object.entries(translations || {}).forEach(([lang, text]) => {
      messageStore.setTranslation(roomId, id, lang, text, engines?.[lang] || null);
    });
    if (!Object.keys(translations || {}).length) messageStore.patch(roomId, id, { translations: {}, isTranslating: false });
  }, [roomId]);

  const speakTranslations = useCallback((translations, original) => {
    if (!ttsEnabled || !speak) return;
    for (const [lang, txt] of Object.entries(translations)) {
      if (txt && txt !== original) speak(txt, lang, { queue: true });
    }
  }, [ttsEnabled, speak]);

  // ── Voice: finalize the live bubble ──────────────────────────────────────
  const finalize = useCallback(async (text) => {
    const msgId = liveMsgId.current;
    liveMsgId.current = null;

    if (!text?.trim()) {
      if (msgId) messageStore.remove(roomId, [msgId]);
      return;
    }

    const myRun = ++run.current;
    const alive = () => myRun === run.current;

    if (msgId) {
      messageStore.patch(roomId, msgId, { originalText: text, isPartial: false, isTranslating: true });
    }

    const out = await translateSafely(translateForRoom, text);
    // ALWAYS settle this message — its translations belong to it even if a
    // newer message started or the room was left (returning early left it
    // "translating" forever). Only SPEAKING is for the current run.
    if (msgId) saveResults(msgId, out.detectedLang, out.translations, out.translationEngines);
    if (alive()) speakTranslations(out.translations, text);
  }, [dispatch, roomId, translateForRoom, speakTranslations, saveResults]);

  // ── Text: same chain, no live bubble ─────────────────────────────────────
  // `attachments`: what goes with it (pasted text as an entry card, photos).
  const sendText = useCallback(async (text, { attachments = null, extra = null } = {}) => {
    const hasAtt = Array.isArray(attachments) && attachments.length > 0;
    if (!text?.trim() && !hasAtt) return null;

    const myRun = ++run.current;
    const alive = () => myRun === run.current;

    const id = generateLocalId();
    messageStore.add(roomId, {
      id, clientMessageId: id,
      userId: currentUserId, displayName,
      originalText: text || '', sourceLang: null,
      translations: {}, role: 'user', isOwn: true,
      isTranslating: !!text?.trim(), createdAt: new Date().toISOString(),
      ...(hasAtt ? { attachments } : {}),
      ...(extra || {}),
    });
    if (!text?.trim()) return id;   // attachments only: nothing to translate

    const out = await translateSafely(translateForRoom, text);
    saveResults(id, out.detectedLang, out.translations, out.translationEngines);   // always settles (see finalize)
    if (alive()) speakTranslations(out.translations, text);
    return id;
  }, [dispatch, roomId, currentUserId, displayName, translateForRoom, speakTranslations, saveResults]);

  /** Cancel anything in flight — call when leaving the room. */
  const cancel = useCallback(() => {
    run.current += 1;
    liveMsgId.current = null;
  }, []);

  const currentSpeakerLangHint = useCallback(() => lastLangRef.current, []);

  /** Let the UI override detection (the flag badge in ChatInput). */
  const setSpeakerLang = useCallback((lang) => {
    if (!lang) return;
    lastLangRef.current = lang;
    dispatch(setParticipantLang({ participantId: currentUserId, lang }));
  }, [dispatch, currentUserId]);

  return {
    finalize,
    sendText,
    cancel,
    currentSpeakerLangHint,
    setSpeakerLang,
    targetLangs,
  };
}

export default useTranslationPipeline;

/**
 * A translation that cannot hang the bubble: errors and a stuck provider
 * (45 s) end as "no translation" — the message then shows its text as is.
 */
const TRANSLATE_TIMEOUT_MS = 45000;
async function translateSafely(fn, text) {
  let timer = null;
  try {
    return await Promise.race([
      fn(text),
      new Promise((resolve) => { timer = setTimeout(() => resolve({ detectedLang: null, translations: {}, translationEngines: {} }), TRANSLATE_TIMEOUT_MS); }),
    ]);
  } catch {
    return { detectedLang: null, translations: {}, translationEngines: {} };
  } finally { clearTimeout(timer); }
}
