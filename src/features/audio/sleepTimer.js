/**
 * SLEEP TIMER (round 60): playback pauses by itself after 15, 30 or 60
 * minutes — tap the moon in the player to cycle off → 15 → 30 → 60 → off.
 * One timer for the app; pausing by hand does not cancel it (it pauses whatever
 * plays then). Pure parts tested.
 */
import { useSyncExternalStore } from 'react';
import audioService from '../../services/audioService';

export const SLEEP_STEPS = [0, 15, 30, 60, 120];   // minutes; 0 = off (round 82: two hours too)

let minutes = 0;
let timer = null;
const subs = new Set();
const emit = () => subs.forEach(fn => fn());

/** The step after `m` (off after the longest). Pure. */
export const nextSleepStep = (m) => SLEEP_STEPS[(SLEEP_STEPS.indexOf(m) + 1) % SLEEP_STEPS.length] ?? 0;

export function setSleepTimer(m) {
  clearTimeout(timer);
  timer = null;
  minutes = SLEEP_STEPS.includes(m) ? m : 0;
  if (minutes) {
    timer = setTimeout(() => {
      timer = null; minutes = 0;
      try { audioService.pause(); } catch { /* nothing playing */ }
      emit();
    }, minutes * 60000);
  }
  emit();
}

export const sleepMinutes = () => minutes;
const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
/** The minutes it was set to (0: off). */
export function useSleepTimer() { return useSyncExternalStore(subscribe, sleepMinutes, sleepMinutes); }
