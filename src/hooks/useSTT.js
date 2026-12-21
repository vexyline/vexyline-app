import { useCallback, useRef, useState, useEffect } from 'react';
import {
  isSTTAvailable, sttHandles, sttSampleRate, sttStatus,
} from '../services/executorchService';
import { prepareRecordingSession, audioApi } from '../services/audioSession';
import { pcmLevel } from '../services/speech/voiceNoteCapture';
import { livePlan, joinWords, LIVE_EVERY_MS, pauseAfterSpeech } from '../services/speech/livePlan';
import { encodeWav } from '../utils/wav';
import { transcriptionConnection, transcribeHosted } from '../services/llm/transcribe';
import { t as tx } from '../i18n';
import { micLevel, micLevelAt } from '../services/speech/micLevel';
import {
  startRecognition, stopRecognition, abortRecognition, setCallbacks, phoneRecognizer,
} from '../services/speechRecognitionService';
import { engineOrder, cannotRecognize } from '../services/speech/phoneSpeech';
import { store } from '../store';

// Round 177: the phone's recogniser said it cannot work here — not tried again until the app restarts.
let phoneCannot = false;

/**
 * useSTT — transcription, on-device first.
 *
 * Ordering that matters, learned the hard way:
 *
 * 1. THE STREAM OPENS BEFORE THE RECORDER. `stream()` is the consumer; if
 *    audio is inserted before it exists, the first chunks land nowhere and
 *    Whisper decodes a truncated window ("decode did not succeed").
 *
 * 2. AUDIO IS COPIED, NEVER PASSED BY VIEW. `getChannelData(0)` points into a
 *    buffer the recorder reuses on the next callback. insert() reads it on the
 *    native side after we return, so a view is a data race.
 *
 * 3. THE NATIVE STREAM IS A SINGLETON. Not calling stop() on the way out
 *    leaves it "in progress" forever and every later start() fails.
 *
 * 4. START RESOLVES WHEN AUDIO FLOWS, not when the stream ends. Hold-to-talk
 *    releases in ~300 ms; the consumption loop is detached and a stop/abort
 *    that arrives during startup is replayed by start()'s finally block.
 *
 * Fallback order: ExecuTorch Whisper → expo-speech-recognition → simulation.
 */
export function useSTT({ onPartial, onFinal, onError } = {}) {
  const [isRecording, setIsRecording] = useState(false);
  const [engine, setEngineState] = useState(null);   // 'hosted' | 'ondevice' | 'native' | null

  const recordingRef = useRef(false);
  const run = useRef(0);
  const recorder = useRef(null);
  const engineRef = useRef(null);
  const starting = useRef(false);
  const pending = useRef(null);                      // 'stop' | 'abort' | null
  const stopRef = useRef(() => {});
  const startRef = useRef(async () => {});
  // Hands-free (round 86): the utterance ends by itself at a pause after speech (VAD).
  const endAtPauseRef = useRef(false);
  const abortRef = useRef(() => {});
  const streamActive = useRef(false);
  const streamDone = useRef(Promise.resolve());
  const vadDisabled = useRef(false);                 // sticky once VAD has failed

  const setRecording = useCallback((v) => {
    recordingRef.current = v;
    setIsRecording(v);
  }, []);
  const setEngine = useCallback((e) => { engineRef.current = e; setEngineState(e); }, []);

  const cbs = useRef({ onPartial, onFinal, onError });
  cbs.current = { onPartial, onFinal, onError };

  const teardownRecorder = useCallback(() => {
    try { recorder.current?.stop(); } catch {}
    recorder.current = null;
  }, []);

  useEffect(() => () => {
    run.current += 1;
    teardownRecorder();
    try { sttHandles()?.stop?.(); } catch {}
    abortRecognition();
  }, [teardownRecorder]);

  // ── On-device ─────────────────────────────────────────────────────────────
  const startOnDevice = useCallback(async (lang) => {
    const stt = sttHandles();
    if (!stt) { if (__DEV__) console.log('[STT] on-device: no handles'); return false; }

    const api = audioApi();
    if (!api?.AudioRecorder) { if (__DEV__) console.log('[STT] on-device: no audio api'); return false; }

    const ok = await prepareRecordingSession();
    if (!ok) { if (__DEV__) console.log('[STT] on-device: session refused'); return false; }

    // A press landing while the previous stream unwinds must wait, not open a
    // second stream against the same model.
    if (streamActive.current) {
      try { stt.stop?.(); } catch {}
      await streamDone.current;
    }
    if (streamActive.current) {
      console.warn('[STT] previous stream still active');
      return false;
    }

    const myRun = ++run.current;
    const alive = () => myRun === run.current;
    const rate = sttSampleRate() || 16000;
    const { hasVAD, multilingual } = sttStatus();

    // ---- consumer -----------------------------------------------------------
    // What has been recognised so far in this recording, across a retry.
    let soFar = '';
    const consume = async (useVAD, prefix = '') => {
      let finalized = prefix;
      for await (const { committed, nonCommitted } of stt.stream({
        // Only the multilingual weights accept (and require) a language.
        ...(multilingual ? { language: !lang || lang === 'auto' ? 'en' : lang } : {}),
        verbose: false,        // word timestamps are extra work we never read
        timeout: 400,
        ...(useVAD ? { useVAD: true, vadDetectionMargin: 400 } : {}),
      })) {
        if (!alive()) break;
        if (committed?.text) finalized += committed.text;
        soFar = finalized + (nonCommitted?.text || '');
        cbs.current.onPartial?.(soFar);
      }
      return finalized;
    };

    const isVadFailure = (e) => /VoiceActivityDetection/i.test(String(e?.message || e));

    const runStream = async () => {
      let finalized = '';
      const wantVAD = hasVAD && !vadDisabled.current;
      try {
        try {
          finalized = await consume(wantVAD);
        } catch (e) {
          if (!wantVAD || !isVadFailure(e)) throw e;
          vadDisabled.current = true;   // next recording goes without VAD
          if (soFar.trim()) {
            // It failed with text already recognised — typically while
            // flushing at stop. Finish with what the user watched appear.
            // (Restarting here began an EMPTY stream: the bubble went blank,
            // then showed only the last buffered part.)
            finalized = soFar;
          } else {
            console.warn('[STT] VAD rejected the input — retrying without it');
            try { stt.stop?.(); } catch {}
            finalized = await consume(false, soFar);
          }
        }
        if (alive()) cbs.current.onFinal?.(finalized);
      } catch (e) {
        console.warn('[STT] stream error', e);
        if (alive()) cbs.current.onError?.(e);
      } finally {
        teardownRecorder();
        try { stt.stop?.(); } catch {}
        streamActive.current = false;
        setRecording(false);            // unconditional: a dead stream isn't recording
        if (alive()) setEngine(null);
      }
    };

    // ---- recorder -----------------------------------------------------------
    const levels = [];
    let pauseSeen = false;
    let rec;
    try {
      rec = new api.AudioRecorder();
      recorder.current = rec;
      rec.onAudioReady(
        { sampleRate: rate, bufferLength: Math.round(rate / 10), channelCount: 1 },
        (chunk) => {
          if (!alive()) return;
          try {
            const pcm = Float32Array.from(chunk.buffer.getChannelData(0));
            stt.insert(pcm);
            const lv = pcmLevel(pcm);
            micLevel.value = lv; micLevelAt.value = Date.now();   // the wave follows your voice
            // Round 96: hands-free on the on-device engine too — speech, then a pause, ends this
            // sentence (it only worked with a provider's speech to text).
            if (endAtPauseRef.current && !pauseSeen) {
              levels.push(lv);
              if (pauseAfterSpeech(levels)) { pauseSeen = true; setTimeout(() => { if (alive()) stopRef.current?.(); }, 0); }
            }
          } catch (e) { console.warn('[STT] insert', e); }
        },
      );
    } catch (e) {
      console.warn('[STT] recorder construct failed', e);
      teardownRecorder();
      return false;
    }

    setEngine('ondevice');
    setRecording(true);
    streamActive.current = true;
    streamDone.current = runStream();     // consumer first — see note 1

    try {
      await rec.start();
    } catch (e) {
      console.warn('[STT] recorder start failed', e);
      try { stt.stop?.(); } catch {}
      await streamDone.current;           // runStream's finally does the cleanup
      return false;
    }

    if (__DEV__) console.log('[STT] on-device streaming', { lang, rate, vad: hasVAD && !vadDisabled.current });
    return true;
  }, [teardownRecorder, setEngine, setRecording]);

  // ── Hosted (round 83) ─────────────────────────────────────────────────────
  // Speech to text routed to a provider (Vexyline Cloud's, Settings → Routing): the voice is recorded
  // here and sent when you stop — one request, its text the message. While you speak: "Listening…".
  const hostedPcm = useRef(null);
  // Hands-free (round 86): the utterance ends by itself at a pause after speech (declared above).
  const finishRef = useRef(null);
  const hostedRate = useRef(16000);
  const startHosted = useCallback(async (lang) => {
    const api = audioApi();
    if (!api?.AudioRecorder) return false;
    if (!(await prepareRecordingSession())) return false;
    const myRun = ++run.current;
    const alive = () => myRun === run.current;
    const rate = 16000;
    hostedRate.current = rate;
    hostedPcm.current = { chunks: [], levels: [], lang, alive, seg: 0, committed: '', busy: false, timer: null };
    let rec;
    try {
      rec = new api.AudioRecorder();
      recorder.current = rec;
      rec.onAudioReady({ sampleRate: rate, bufferLength: Math.round(rate / 10), channelCount: 1 }, (chunk) => {
        if (!alive() || !hostedPcm.current) return;
        try {
          const pcm = Float32Array.from(chunk.buffer.getChannelData(0));
          hostedPcm.current.chunks.push(pcm);
          const lv = pcmLevel(pcm);
          hostedPcm.current.levels.push(lv);
          micLevel.value = lv; micLevelAt.value = Date.now();
        } catch { /* a dropped chunk */ }
      });
      setEngine('hosted');
      setRecording(true);
      cbs.current.onPartial?.(tx('stt.listening', 'Listening…'));
      await rec.start();
      // The words AS YOU SPEAK (round 85, asked for — only "Listening…" until you stopped): every few
      // seconds the part since the last pause-cut is written down; a long part is cut at its quietest
      // moment and kept, so each second is sent only a few times.
      const h0 = hostedPcm.current;
      // Hands-free listens for the pause more often; the words are still written every LIVE_EVERY_MS.
      h0.timer = setInterval(() => { liveTick(h0).catch(() => {}); }, endAtPauseRef.current ? 400 : LIVE_EVERY_MS);
      return true;
    } catch (e) {
      console.warn('[STT] hosted recorder failed', e?.message);
      teardownRecorder();
      hostedPcm.current = null;
      setEngine(null); setRecording(false);
      return false;
    }
  }, [teardownRecorder, setEngine, setRecording]);

  /** Chunks [from, to) as text (a WAV in the cache, sent once). */
  const writeDown = async (h, from, to) => {
    const part = h.chunks.slice(from, to);
    const total = part.reduce((n, c) => n + c.length, 0);
    if (total < hostedRate.current * 0.4) return '';   // under 0.4 s: nothing said
    const all = new Float32Array(total);
    let at = 0;
    for (const c of part) { all.set(c, at); at += c.length; }
    // eslint-disable-next-line global-require
    const { File, Paths } = require('expo-file-system');
    const f = new File(Paths.cache, `voice-${Date.now()}-${from}.wav`);
    f.create(); f.write(encodeWav(all, hostedRate.current, 1));
    try { return String((await transcribeHosted(f.uri, { lang: h.lang && h.lang !== 'auto' ? h.lang : null })) || '').trim(); }
    finally { try { f.delete(); } catch { /* cache */ } }
  };
  const liveTick = async (h) => {
    if (!h.alive() || hostedPcm.current !== h) { clearInterval(h.timer); return; }
    if (h.busy) return;
    // Hands-free: speech, then a pause → this utterance is done (it is sent, listening goes on).
    if (endAtPauseRef.current && pauseAfterSpeech(h.levels)) { finishRef.current?.(); return; }
    if (Date.now() - (h.lastLive || 0) < LIVE_EVERY_MS - 50) return;
    h.lastLive = Date.now();
    const plan = livePlan(h.levels, h.seg);
    if (!plan) return;
    h.busy = true;
    try {
      const text = await writeDown(h, h.seg, plan.to);
      if (!h.alive() || hostedPcm.current !== h) return;
      if (plan.cut) { h.committed = joinWords(h.committed, text); h.seg = plan.to; }
      const shown = plan.cut ? h.committed : joinWords(h.committed, text);
      if (shown) cbs.current.onPartial?.(shown);
    } finally { h.busy = false; }
  };

  /** Stop recording and send what is left: the whole text arrives as onFinal. */
  const finishHosted = useCallback(async () => {
    const h = hostedPcm.current;
    hostedPcm.current = null;
    if (h?.timer) clearInterval(h.timer);
    teardownRecorder();
    setRecording(false);
    if (!h || !h.alive()) { setEngine(null); return; }
    const total = h.chunks.reduce((n, c) => n + c.length, 0);
    if (total < hostedRate.current * 0.4) { setEngine(null); cbs.current.onFinal?.(''); return; }   // under 0.4 s: nothing said
    try {
      cbs.current.onPartial?.(h.committed || tx('stt.writing', 'Writing it down…'));
      // A part being written down now finishes first (its words are kept).
      for (let i = 0; i < 50 && h.busy; i++) await new Promise(r => setTimeout(r, 100));
      const rest = await writeDown(h, h.seg, h.chunks.length);
      if (h.alive()) cbs.current.onFinal?.(joinWords(h.committed, rest));
    } catch (e) {
      if (h.alive()) cbs.current.onError?.(e);
    } finally { setEngine(null); }
  }, [teardownRecorder, setEngine, setRecording]);   // eslint-disable-line react-hooks/exhaustive-deps
  finishRef.current = () => finishHosted();

  // ── Fallback ──────────────────────────────────────────────────────────────
  // Round 177: also the phone's own recogniser first (`provider: false`: its words are the result, at
  // once). If it cannot work here, `onCannot` tries the other ways instead of showing an error.
  const startFallback = useCallback(async (lang, { provider = true, onCannot = null } = {}) => {
    const myRun = ++run.current;
    const alive = () => myRun === run.current;

    setEngine(provider ? 'native' : 'phone');
    setRecording(true);
    let heard = false;

    setCallbacks({
      onPartial: (t) => { if (alive()) { if (t) heard = true; cbs.current.onPartial?.(t); } },
      onFinal: (t) => {
        if (!alive()) return;
        setRecording(false); setEngine(null);
        cbs.current.onFinal?.(t);
      },
      onError: (e) => {
        if (!alive()) return;
        setRecording(false); setEngine(null);
        if (onCannot && !heard && cannotRecognize(e)) { onCannot(e); return; }
        cbs.current.onError?.(e);
      },
    });

    try {
      await startRecognition(lang === 'auto' ? undefined : lang, { provider });
    } catch (e) {
      if (alive()) {
        setRecording(false); setEngine(null);
        cbs.current.onError?.(e);
      }
    }
  }, [setEngine, setRecording]);

  const start = useCallback(async (lang = 'en', { endAtPause = false } = {}) => {
    endAtPauseRef.current = !!endAtPause;
    if (recordingRef.current || starting.current) return;
    starting.current = true;
    pending.current = null;
    try {
      // Round 177: on a phone its own recogniser first (Settings → Conversation can turn that off); then,
      // as before, the provider routed for Speech to text (round 83), the model in the app, the fallback.
      const order = engineOrder({
        phone: !phoneCannot && phoneRecognizer(),
        phoneFirst: store.getState().ui?.sttPhoneFirst !== false,
        provider: !!transcriptionConnection(),
        onDevice: isSTTAvailable(),
      });
      for (const way of order) {
        if (way === 'phone') {
          await startFallback(lang, {
            provider: false,
            onCannot: (e) => {
              if (__DEV__) console.log('[STT] the phone cannot recognise here:', e);
              phoneCannot = true;
              setTimeout(() => startRef.current(lang, { endAtPause: endAtPauseRef.current }), 0);
            },
          });
          return;
        }
        if (way === 'hosted' && await startHosted(lang)) return;
        if (way === 'ondevice') {
          if (await startOnDevice(lang)) return;
          if (__DEV__) console.log('[STT] on-device declined, falling back');
        }
        if (way === 'native') { await startFallback(lang); return; }
      }
    } finally {
      starting.current = false;
      const p = pending.current;
      pending.current = null;
      if (p === 'abort') abortRef.current();
      else if (p === 'stop') stopRef.current();
    }
  }, [startOnDevice, startFallback, startHosted]);

  /** Finish cleanly — the stream flushes and onFinal fires. */
  const stop = useCallback(() => {
    if (starting.current) { pending.current = 'stop'; return; }
    if (engineRef.current === 'hosted') { finishHosted(); return; }
    if (engineRef.current === 'ondevice') {
      // Recorder first so no more audio arrives, then end the iterator.
      teardownRecorder();
      try { sttHandles()?.stop?.(); } catch {}
    } else {
      stopRecognition();
    }
    setRecording(false);
  }, [teardownRecorder, setRecording, finishHosted]);

  /** Discard — no onFinal, nothing committed. */
  const abort = useCallback(() => {
    if (starting.current) { pending.current = 'abort'; return; }
    run.current += 1;                       // invalidates the loop's alive()
    if (engineRef.current === 'hosted') { if (hostedPcm.current?.timer) clearInterval(hostedPcm.current.timer); hostedPcm.current = null; teardownRecorder(); }
    else if (engineRef.current === 'ondevice') {
      teardownRecorder();
      try { sttHandles()?.stop?.(); } catch {}
    } else {
      abortRecognition();
    }
    setRecording(false);
    setEngine(null);
  }, [teardownRecorder, setEngine, setRecording]);

  stopRef.current = stop;
  abortRef.current = abort;
  startRef.current = start;

  return { start, stop, abort, isRecording, engine };
}

export default useSTT;
