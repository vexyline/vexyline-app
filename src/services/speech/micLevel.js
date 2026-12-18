/**
 * How loud the microphone is right now, 0..1 — a Reanimated shared value
 * (written from the recogniser's volume events, read on the UI thread by the
 * voice wave: no React render per level). `at` says when it last changed, so
 * the wave can idle by itself when a recogniser sends no levels.
 */
import { makeMutable } from 'react-native-reanimated';

export const micLevel = makeMutable(0);
export const micLevelAt = makeMutable(0);

/** expo-speech-recognition's volume: about -2 (silence) … 10 (loud). */
export function setMicVolume(v) {
  const x = Math.max(0, Math.min(1, (Number(v) + 2) / 12));
  micLevel.value = x;
  micLevelAt.value = Date.now();
}

export function resetMicLevel() { micLevel.value = 0; micLevelAt.value = 0; }
