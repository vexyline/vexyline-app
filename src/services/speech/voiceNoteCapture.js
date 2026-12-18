/**
 * VOICE MESSAGES (round 38 V1, reworked in 39 V1): a held mic records SOUND
 * ONLY — no transcription (that is the speaking mode). The microphone's PCM
 * chunks are kept here and become a WAV file when the note stops.
 *
 * Capped at MAX_SECONDS. `pcmLevel` is the loudness for the wave. Pure but for
 * the module state (tested).
 */
import { concatFloat32, encodeWav, durationMillis } from '../../utils/wav';

export const MAX_SECONDS = 300;

let on = false;
let chunks = [];
let samples = 0;
let rate = 16000;

export const isCapturing = () => on;

export function begin(sampleRate = 16000) {
  on = true; chunks = []; samples = 0; rate = sampleRate;
}

/** → false once the note is full (MAX_SECONDS): the caller stops. */
export function pushPcm(pcm, sampleRate) {
  if (!on || !pcm?.length) return on;
  rate = sampleRate || rate;
  if (samples >= MAX_SECONDS * rate) return false;
  chunks.push(pcm);
  samples += pcm.length;
  return true;
}

export const elapsedMillis = () => durationMillis(samples, rate);

/** Root-mean-square loudness of a chunk, 0..1 (speech sits around 0.3–0.8). */
export function pcmLevel(pcm) {
  if (!pcm?.length) return 0;
  let sum = 0;
  const step = pcm.length > 800 ? 2 : 1;
  let n = 0;
  for (let i = 0; i < pcm.length; i += step) { sum += pcm[i] * pcm[i]; n += 1; }
  const rms = Math.sqrt(sum / n);
  return Math.max(0, Math.min(1, rms * 6));
}

/** Stop keeping sound → { bytes, durationMillis, mime, ext } (a WAV), or null when nothing was heard. */
export function end() {
  const wasOn = on;
  on = false;
  if (!wasOn || samples === 0) { chunks = []; samples = 0; return null; }
  const pcm = concatFloat32(chunks);
  const n = samples;
  chunks = []; samples = 0;
  return { bytes: encodeWav(pcm, rate, 1), durationMillis: durationMillis(n, rate), mime: 'audio/wav', ext: 'wav' };
}

/** Throw away what was kept (a cancelled note). */
export function discard() { on = false; chunks = []; samples = 0; }
