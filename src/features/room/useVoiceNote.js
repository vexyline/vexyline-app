/**
 * HOLD THE MIC TO SEND A VOICE MESSAGE (round 38 V1, reworked in 39 V1/V2),
 * in text mode. Sound only — transcription is the speaking mode, not this.
 *
 *   hold        → recording: the wave takes the place of the message box
 *   slide up    → locked: hands free
 *   slide left  → cancelled, nothing kept
 *   release     → the review (listen / redo / send), as after a lock
 *   locked Stop → a spinner where Stop was, the timer stops; then
 *                 Send (right) or Redo (left, where + is); a small bin inline
 *
 * The microphone is read directly (react-native-audio-api); the PCM becomes a
 * WAV (services/speech/voiceNoteCapture), an audio entry in the Library, and
 * rides with the message like a picked audio file. The live state is a tiny
 * store, so the composer does not re-render per frame.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import useMicPermission from '../../hooks/useMicPermission';
import * as capture from '../../services/speech/voiceNoteCapture';
import { micLevel, micLevelAt, resetMicLevel } from '../../services/speech/micLevel';
import { prepareRecordingSession, audioApi } from '../../services/audioSession';
import { importAudio } from '../../services/documents/importDocument';
import { addPending } from './attachments';
import { store } from '../../store';
import { t as tx } from '../../i18n';
import { currentCall } from '../../services/calls/callStore';

const RATE = 16000;
let Haptics = null;
try { Haptics = require('expo-haptics'); } catch { /* no haptics */ }   // eslint-disable-line global-require
const buzz = () => { try { Haptics?.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch { /* none */ } };
const IDLE = { phase: 'idle', startedAt: 0, stoppedAt: 0, durationMillis: 0 };

/** A tiny store: phase ('idle' | 'rec' | 'locked' | 'stopping' | 'review'). */
export function makeVoiceNoteStore() {
  let state = IDLE;
  const subs = new Set();
  return {
    get: () => state,
    set(patch) { state = { ...state, ...patch }; subs.forEach(f => f()); },
    reset() { state = IDLE; subs.forEach(f => f()); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
}

export const useVoiceNoteState = (vs) => useSyncExternalStore(vs.subscribe, vs.get);

/** The WAV as a file in the cache (to send, or to listen to before sending). */
function toFile(audio) {
  // eslint-disable-next-line global-require
  const { File, Paths } = require('expo-file-system');
  const f = new File(Paths.cache, `voice-${Date.now()}.${audio.ext || 'wav'}`);
  f.create();
  f.write(audio.bytes);
  return f.uri;
}

function attach(note, { roomId, assistantId }) {
  const stamp = new Date();
  const name = `${tx('room.voiceNote.fileName', 'Voice message')} ${stamp.toLocaleDateString()} ${stamp.toLocaleTimeString().slice(0, 5)}.wav`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 8000);
    importAudio({
      asset: { uri: note.uri, name, mimeType: 'audio/wav', duration: note.durationMillis / 1000 },
      roomId, assistantId, dispatch: store.dispatch, voiceNote: true,
      onSaved: (att) => {
        clearTimeout(timer);
        addPending(roomId, { ...att, durationMillis: note.durationMillis, voiceNote: true });
        resolve(true);
      },
    });
  });
}

/**
 * @param send   (text) => Promise — sends a message with what waits in the tray
 */
// eslint-disable-next-line global-require
const callMedia = () => require('../../services/calls/mediaEngine');

export function useVoiceNote({ roomId, assistantId = null, send, onDenied, onFailed }) {
  const storeRef = useRef(null);
  if (!storeRef.current) storeRef.current = makeVoiceNoteStore();
  const vs = storeRef.current;
  const ensureMic = useMicPermission();
  const rec = useRef(null);
  const ready = useRef(null);     // { uri, durationMillis } after a locked Stop
  const finishRef = useRef(() => {});

  const stopRecorder = useCallback(() => {
    try { rec.current?.stop(); } catch { /* already stopped */ }
    rec.current = null;
    resetMicLevel();
    // The call's microphone back (round 47 K7).
    if (micLent.current) { micLent.current = false; callMedia().resumeMicAfterRecording().catch(() => {}); }
  }, []);
  const micLent = useRef(false);

  useEffect(() => () => { stopRecorder(); capture.discard(); }, [stopRecorder]);

  const deliver = useCallback(async (note) => {
    vs.reset();
    if (!note?.uri) return;
    if (await attach(note, { roomId, assistantId })) await send?.('');
  }, [vs, roomId, assistantId, send]);

  /** Recorder off → the note as a file (null when nothing was recorded). */
  const finishRecording = useCallback(() => {
    stopRecorder();
    const audio = capture.end();
    if (!audio || audio.durationMillis < 300) return null;
    try { return { uri: toFile(audio), durationMillis: audio.durationMillis }; } catch { return null; }
  }, [stopRecorder]);

  const record = useCallback(async (phase) => {
    // The buzz at the instant the wave appears (round 41 R3) — not after the
    // permission check and the audio session, which took a noticeable moment.
    buzz();
    vs.set({ phase, startedAt: Date.now(), stoppedAt: 0, durationMillis: 0 });
    const ok = await ensureMic();
    if (!ok) { vs.reset(); onDenied?.(); return; }
    if (vs.get().phase === 'idle') return;           // released before the permission came back
    const api = audioApi();
    if (!api?.AudioRecorder || !(await prepareRecordingSession())) { vs.reset(); onFailed?.(); return; }
    if (vs.get().phase === 'idle') return;
    // In a call: its microphone steps aside while this records (round 47 K7) —
    // only one recorder gets the microphone, the other hears silence.
    if (currentCall()) { micLent.current = await callMedia().pauseMicForRecording().catch(() => false); }
    try {
      const r = new api.AudioRecorder();
      capture.begin(RATE);
      r.onAudioReady({ sampleRate: RATE, bufferLength: Math.round(RATE / 10), channelCount: 1 }, (chunk) => {
        const pcm = Float32Array.from(chunk.buffer.getChannelData(0));
        micLevel.value = capture.pcmLevel(pcm); micLevelAt.value = Date.now();
        if (!capture.pushPcm(pcm, RATE)) setTimeout(() => finishRef.current(), 0);    // full: stop at the limit
      });
      rec.current = r;
      await r.start();
      vs.set({ startedAt: Date.now() });
    } catch {
      stopRecorder(); capture.discard(); vs.reset(); onFailed?.();
    }
  }, [vs, ensureMic, onDenied, onFailed, stopRecorder]);

  const start = useCallback(() => { if (vs.get().phase === 'idle') record('rec'); }, [vs, record]);

  const cancel = useCallback(() => {
    stopRecorder();
    capture.discard();
    ready.current = null;
    vs.reset();
  }, [vs, stopRecorder]);

  /** Let go while holding: sent at once. */
  const release = useCallback(() => {
    const { phase, startedAt } = vs.get();
    if (phase !== 'rec') return;
    if (Date.now() - startedAt < 500) { cancel(); return; }    // a slip, not a message
    // Letting go = the same review as after a lock (round 40 B7): listen, redo or send.
    vs.set({ phase: 'stopping', stoppedAt: Date.now() });
    setTimeout(() => {
      const note = finishRecording();
      if (!note) { vs.reset(); return; }
      ready.current = note;
      vs.set({ phase: 'review', durationMillis: note.durationMillis });
    }, 0);
  }, [vs, cancel, finishRecording]);

  const lock = useCallback(() => { if (vs.get().phase === 'rec') vs.set({ phase: 'locked' }); }, [vs]);

  /** Locked → Stop: a spinner, the timer stops, then Send or Redo. */
  const finish = useCallback(() => {
    const { phase } = vs.get();
    if (phase !== 'locked' && phase !== 'rec') return;
    vs.set({ phase: 'stopping', stoppedAt: Date.now() });
    setTimeout(() => {
      const note = finishRecording();
      if (!note) { vs.reset(); return; }
      ready.current = note;
      vs.set({ phase: 'review', durationMillis: note.durationMillis });
    }, 0);
  }, [vs, finishRecording]);
  finishRef.current = finish;

  /** Review → Send. */
  const sendReview = useCallback(() => {
    if (vs.get().phase !== 'review') return;
    const note = ready.current;
    ready.current = null;
    deliver(note);
  }, [vs, deliver]);

  /** Review → Redo: this one is dropped, a new one starts (locked). */
  const redo = useCallback(() => {
    ready.current = null;
    vs.reset();
    record('locked');
  }, [vs, record]);

  const reviewUri = useCallback(() => ready.current?.uri || null, []);

  return { store: vs, start, release, lock, finish, cancel, sendReview, redo, reviewUri };
}

export default useVoiceNote;
