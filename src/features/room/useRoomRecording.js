import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { useSTT } from '../../hooks/useSTT';
import { quietSttError } from '../../services/speech/phoneSpeech';
import { useLivePartialTranslate } from '../../hooks/useLivePartialTranslate';
import { translate } from '../../services/translationService';
import { resolveSTTLanguage } from '../../constants/languages';
import { transcriptionConnection } from '../../services/llm/transcribe';
import useMicPermission from '../../hooks/useMicPermission';

const BARS = 5;

/**
 * Everything between the mic button and a held transcript: permission, STT,
 * live partial translation, and the waveform.
 *
 * `settingsRef` rather than `settings`: the recording callbacks would
 * otherwise re-key on every settings change and invalidate ChatInput's props
 * mid-utterance.
 */
export function useRoomRecording({
  liveStore,
  pipeline,
  getSettings,
  translateOn,
  liveTranslateOn,
  targetLang,
  minChars,
  hints,
  isAssistantRoom,
  appLanguage,
  ask,
  t,
  handsFree = false,     // round 86: each pause sends what was said, and it keeps listening
  onAutoSend = null,
}) {
  const [arming, setArming] = useState(false);
  // Round 96 ("hands-free is still not working and the button behaves weirdly"): hands-free is ONE
  // session from the first tap to the last — the button stays "listening" between sentences (it
  // flickered back to a mic, and a tap in that gap started another recording instead of stopping).
  const [session, setSession] = useState(false);
  const handsRef = useRef(handsFree);
  handsRef.current = handsFree && !!onAutoSend;
  const sendRef = useRef(onAutoSend);
  sendRef.current = onAutoSend;
  const userStopped = useRef(false);
  const restartRef = useRef(null);
  const ensureMic = useMicPermission();

  const live = useLivePartialTranslate({
    enabled: translateOn && liveTranslateOn,
    // Partials are always 'auto' — detection is per-utterance, and the
    // language of a half-finished sentence isn't known yet anyway.
    sourceLang: 'auto',
    targetLang,
    hints,
    // noQueue: a failed partial must not enqueue an offline retry. The text is
    // still being spoken and will be superseded within ~400 ms.
    translate: (text, from, to, h) => translate(text, from, to, h, { noQueue: true }),
    minChars,
    onResult: (translated) => liveStore.setTranslated(translated),
  });

  const stt = useSTT({
    onPartial: (text) => {
      liveStore.setText(text);            // one small subtree, no dispatch
      if (!isAssistantRoom) live.push(text);
    },
    onFinal: (text) => {
      live.reset();
      const clean = (text || '').trim();
      // Never discard what the user watched appear. A short or empty final
      // means the recogniser flushed badly, not that they said nothing.
      const partial = liveStore.get().text.trim();
      const final = clean.length >= partial.length ? clean : (clean || partial);
      // Hands-free (round 86): sent at once, and it listens for the next thing you say.
      if (handsRef.current) {
        // Round 138 ("when I clicked the mic again it emptied the whole bubble and then it was made
        // again some seconds later with another text … it shouldn't make the transcribed and
        // translated text disappear for a single second"): the bubble keeps the text — the final one
        // — and its translation while it is sent; it goes when the message is in the room (or the
        // next sentence begins).
        if (!final) { liveStore.reset(); } else {
          liveStore.sending(final);
          Promise.resolve().then(() => sendRef.current?.(final)).catch(() => {}).finally(() => { if (liveStore.get().phase === 'sending') liveStore.reset(); });
        }
        if (!userStopped.current) setTimeout(() => { if (!userStopped.current) restartRef.current?.({ again: true }); }, 250);
        else setSession(false);
        return;
      }
      if (!final) { liveStore.reset(); return; }
      liveStore.hold(final);              // waits for the user; nothing is sent
    },
    onError: (e) => {
      // Round 177: silence is not a failure — the phone's recogniser reports "no speech" after a few
      // quiet seconds, and that ended hands-free with an error box. Hands-free listens again; otherwise
      // the mic quietly stops.
      if (quietSttError(e)) {
        live.reset();
        if (liveStore.get().phase !== 'sending') liveStore.reset();
        if (handsRef.current && !userStopped.current) { setTimeout(() => { if (!userStopped.current) restartRef.current?.({ again: true }); }, 250); return; }
        setSession(false);
        return;
      }
      console.warn('[STT] error', e);
      live.reset();
      liveStore.reset();
      userStopped.current = true;
      setSession(false);
      ask({
        title: t('room.stt.failedTitle', 'Could not transcribe'),
        message: t('room.stt.failedBody', 'Speech recognition stopped. Try again.'),
        confirmLabel: t('common.ok', 'OK'),
        onConfirm: () => {},
      });
    },
  });

  const isRecording = stt.isRecording || arming || session;

  // ── Waveform ────────────────────────────────────────────────────────────
  const waveValues = useRef(
    Array.from({ length: BARS }, () => new Animated.Value(0.3))
  ).current;
  const waveTick = useRef(null);

  useEffect(() => {
    if (isRecording) {
      waveTick.current = setInterval(() => {
        waveValues.forEach((v, i) => Animated.timing(v, {
          toValue: 0.15 + Math.random() * 0.85,
          duration: 150 + i * 20,
          useNativeDriver: true,
        }).start());
      }, 180);
    } else {
      clearInterval(waveTick.current);
      // Settle to a flat idle bar. Same driver as above — an Animated.Value
      // cannot switch between drivers once it has run natively.
      waveValues.forEach(v => Animated.timing(v, {
        toValue: 0.3, duration: 200, useNativeDriver: true,
      }).start());
    }
    return () => clearInterval(waveTick.current);
  }, [isRecording, waveValues]);

  // ── Transport ───────────────────────────────────────────────────────────
  const start = useCallback(async ({ again = false } = {}) => {
    if (again && userStopped.current) return;
    userStopped.current = false;
    if (handsRef.current) setSession(true);
    setArming(true);
    liveStore.begin();                    // bubble appears immediately too

    const ok = await ensureMic();
    if (!ok) {
      setArming(false);
      setSession(false);
      liveStore.reset();
      ask({
        title: t('room.mic.denied', 'Microphone unavailable'),
        message: t('room.mic.deniedBody', 'Enable microphone access in system settings.'),
        confirmLabel: t('common.ok', 'OK'),
        onConfirm: () => {},
      });
      return;
    }

    // Round 96: a provider's speech to text (Settings → Routing) hears every language by itself —
    // it is asked with no language, so speaking another one mid-conversation is written right.
    const lang = transcriptionConnection() ? 'auto' : resolveSTTLanguage(getSettings().sttHint, {
      speakerHint: pipeline.currentSpeakerLangHint(),
      appLanguage,
    });

    try {
      await stt.start(lang, { endAtPause: handsRef.current });
    } catch (e) {
      console.warn('[STT] start failed', e);
      liveStore.reset();
      setSession(false);
    } finally {
      setArming(false);                   // stt.isRecording has taken over
    }
    }, [ensureMic, liveStore, pipeline, stt, getSettings, appLanguage, ask, t]);

  restartRef.current = start;

  const stop = useCallback(() => {
    // Hands-free: stopping ends the listening; what is being said now is still sent.
    if (handsRef.current || session) userStopped.current = true;
    setSession(false);
    setArming(false);                     // stop is instant even mid-arming
    if (stt.isRecording) { liveStore.finishing(); stt.stop(); }   // between two sentences: nothing to finish
    else liveStore.reset();
  }, [stt, liveStore, session]);

  const cancel = useCallback(() => {
    userStopped.current = true;
    setSession(false);
    setArming(false);
    stt.abort(); live.reset(); liveStore.reset();
  }, [stt, live, liveStore]);

  const toggle = useCallback(() => {
    if (isRecording) stop(); else start();
  }, [isRecording, start, stop]);

  // Teardown reads the CURRENT handles, not the ones captured on first render.
  const teardownRef = useRef(() => {});
  teardownRef.current = () => { userStopped.current = true; setSession(false); stt.abort(); live.reset(); liveStore.reset(); };

  // A stable wrapper, never the ref object itself. Returning the ref put it
  // inside a memoised return value, which dev-mode deep-freezing then made
  // read-only — and the next render's `.current =` threw.
  const teardown = useCallback(() => { teardownRef.current?.(); }, []);

  return {
    isRecording, waveValues, handsFree: handsRef.current,
    start, stop, cancel, toggle,
    teardown,
  }
}

export default useRoomRecording;
