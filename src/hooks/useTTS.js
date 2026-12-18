import { useCallback, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  streamSpeechOnDevice,
  canSpeakOnDevice,
  ttsSampleRate,
} from '../services/executorchService';
import { speechService } from '../services/speechService';

/**
 * useTTS — live, ephemeral speech. Produces no file.
 *
 * ROUTING is per language, not per app. Kokoro presets are single-language, so
 * the resident voice speaks one language and everything else goes to
 * expo-speech (which covers every locale in speechService's map). Routing on
 * "is ExecuTorch available" instead of "can it speak THIS language" is how you
 * get Spanish text read with English phonemes — it produces sound, so nothing
 * errors, it just sounds wrong.
 *
 * CANCELLATION is a run token plus live source cleanup. Dropping queued chunks
 * isn't enough on its own: buffers already handed to `source.start()` keep
 * playing, which is how an interrupted message ends up under the next one.
 *
 * ONE UTTERANCE AT A TIME by default. Every `speak()` cancels the previous one.
 * If you loop over translations calling `speak()` per language, only the last
 * is heard — pass `{ queue: true }` or, better, speak only the language this
 * device actually needs.
 *
 * For a seekable, backgroundable recording, use ttsFileService instead.
 */
export function useTTS() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speed = useSelector(s => s.ui?.ttsSpeed) ?? 1.0;

  const run = useRef(0);
  const sources = useRef(new Set());
  const queue = useRef([]);
  const draining = useRef(false);

  const stopAllSources = useCallback(() => {
    sources.current.forEach(src => { try { src.stop(); } catch {} });
    sources.current.clear();
  }, []);

  /** One utterance, no queue logic. Resolves when playback finishes. */
  const speakNow = useCallback(async (text, lang, opts = {}) => {
    const myRun = ++run.current;
    const alive = () => myRun === run.current;
    const rate = opts.speed ?? speed;

    setIsSpeaking(true);
    try {
      if (canSpeakOnDevice(lang)) {
        const streamed = await streamSpeechOnDevice(
          text,
          async (chunk) => { await playChunk(chunk, sources.current); },
          { speed: rate, shouldContinue: alive },
        );
        if (streamed) return;
        // engine registered but the stream declined — fall through
      }
      if (alive()) await speechService.speak(text, lang, { rate });
    } catch (e) {
      if (alive()) {
        console.warn('[useTTS] on-device speech failed:', e?.message);
        try { await speechService.speak(text, lang, { rate }); } catch {}
      }
    } finally {
      if (alive()) setIsSpeaking(false);
    }
  }, [speed]);

  const drain = useCallback(async () => {
    if (draining.current) return;
    draining.current = true;
    try {
      while (queue.current.length) {
        const next = queue.current.shift();
        await speakNow(next.text, next.lang, next.opts);
      }
    } finally {
      draining.current = false;
    }
  }, [speakNow]);

  /**
   * @param text
   * @param lang   BCP-47-ish; decides on-device vs expo-speech
   * @param opts   { queue?: boolean, speed?: number }
   */
  const speak = useCallback(async (text, lang = 'en', opts = {}) => {
    if (!text?.trim()) return;

    if (opts.queue) {
      queue.current.push({ text, lang, opts });
      return drain();
    }
    queue.current = [];
    stopAllSources();
    return speakNow(text, lang, opts);
  }, [drain, speakNow, stopAllSources]);

  const stop = useCallback(() => {
    run.current += 1;          // queued chunks see a dead run and drop
    queue.current = [];
    stopAllSources();          // buffers already playing
    try { speechService.stop(); } catch {}
    setIsSpeaking(false);
  }, [stopAllSources]);

  return { speak, stop, isSpeaking };
}

// ── Playback via react-native-audio-api (dev/prod builds only) ──────────────
//
// The context is created lazily and pinned to the ENGINE's sample rate, read
// from the registered TTS metadata. Hardcoding 24000 was safe only while the
// English Kokoro preset was the only one loadable; a preset at another rate
// would play pitch-shifted.
let _ctx = null;
let _ctxRate = null;

function getAudioContext(rate) {
  if (_ctx && _ctxRate === rate) return _ctx;
  if (_ctx) { try { _ctx.close?.(); } catch {} _ctx = null; }
  try {
    const { AudioContext } = require('react-native-audio-api');
    _ctx = new AudioContext({ sampleRate: rate });
    _ctxRate = rate;
    return _ctx;
  } catch {
    return null;                 // Expo Go — caller falls back to expo-speech
  }
}

function playChunk(chunk, sources) {
  const rate = ttsSampleRate();
  const ctx = getAudioContext(rate);
  if (!ctx || !chunk?.length) return Promise.resolve();

  return new Promise((resolve) => {
    try {
      const buffer = ctx.createBuffer(1, chunk.length, rate);
      buffer.getChannelData(0).set(chunk);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onEnded = () => { sources?.delete(source); resolve(); };
      sources?.add(source);
      source.start();
    } catch {
      resolve();                 // never block the stream on a playback failure
    }
  });
}

export default useTTS;
