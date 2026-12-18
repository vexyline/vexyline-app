/**
 * App lock — a 6-digit PIN.
 *
 *   Stored:  only a salted SHA-256 hash, in the phone's secure keychain
 *            (expo-secure-store). The PIN itself is never stored.
 *   Locks:   at every app start (if a PIN is set), on the header lock
 *            button, and on returning after more than AWAY_MS away.
 *   Guesses: after 5 wrong attempts it waits 30 s, doubling each time.
 * Lock state lives in memory (a small store with subscribe), not Redux.
 */
import { AppState, Keyboard } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { sha256 } from './sha256';

const KEY = 'vexy.applock.v1';
const AWAY_MS = 60 * 1000;
export const PIN_LENGTH = 6;

let state = { ready: false, enabled: false, locked: false, waitUntil: 0 };
// Failed attempts and the wait are SAVED with the hash (a restart used to
// wipe the countdown — and the protection with it).
const subs = new Set();
const emit = () => subs.forEach(fn => fn(state));
const set = (patch) => {
  // Locking: the keyboard goes down (it showed over the PIN screen).
  if (patch.locked && !state.locked) { try { Keyboard.dismiss(); } catch { /* tests */ } }
  state = { ...state, ...patch }; emit();
};

export const lockState = () => state;
export function subscribeLock(fn) { subs.add(fn); return () => subs.delete(fn); }

const salted = (salt, pin) => sha256(`${salt}:${pin}`);
const newSalt = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
const read = async () => { try { return JSON.parse(await SecureStore.getItemAsync(KEY) || 'null'); } catch { return null; } };
const write = (rec) => SecureStore.setItemAsync(KEY, JSON.stringify(rec));

/** At app start: locked if a PIN is set. */
let initOnce = null;
/** Tests only: a fresh process (a restart) — reads the saved state again. */
export const resetAppLockForRestart = () => { initOnce = null; };
/** Idempotent: the boot gate calls it; later calls return the same promise. */
export function initAppLock() {
  if (!initOnce) initOnce = initAppLockNow();
  return initOnce;
}
async function initAppLockNow() {
  const rec = await read();
  set({ ready: true, enabled: !!rec, locked: !!rec, waitUntil: rec?.waitUntil || 0 });
  let awayAt = 0;
  AppState.addEventListener('change', (s) => {
    if (!state.enabled) return;
    if (s === 'background') awayAt = Date.now();
    if (s === 'active' && awayAt && Date.now() - awayAt > AWAY_MS) set({ locked: true, byHand: false });
  });
}

export async function setPin(pin) {
  if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) throw new Error(`The PIN must be ${PIN_LENGTH} digits.`);
  const salt = newSalt();
  await write({ salt, hash: salted(salt, pin), fails: 0, penalty: 30000, waitUntil: 0 });
  set({ enabled: true, waitUntil: 0 });
}

export async function verifyPin(pin) {
  const rec = await read();
  if (!rec) return { ok: true };
  if (Date.now() < (rec.waitUntil || 0)) {
    set({ waitUntil: rec.waitUntil });
    return { ok: false, waitMs: rec.waitUntil - Date.now() };
  }
  if (salted(rec.salt, pin) === rec.hash) {
    await write({ ...rec, fails: 0, penalty: 30000, waitUntil: 0 });
    set({ waitUntil: 0 });
    return { ok: true };
  }
  const fails = (rec.fails || 0) + 1;
  if (fails >= 5) {
    const penalty = rec.penalty || 30000;
    const waitUntil = Date.now() + penalty;
    await write({ ...rec, fails: 0, penalty: penalty * 2, waitUntil });
    set({ waitUntil });
    return { ok: false, waitMs: penalty };
  }
  await write({ ...rec, fails });
  return { ok: false, left: 5 - fails };
}

export async function unlock(pin) {
  const r = await verifyPin(pin);
  if (r.ok) set({ locked: false });
  return r;
}

export async function removePin(pin) {
  const r = await verifyPin(pin);
  if (!r.ok) return r;
  await SecureStore.deleteItemAsync(KEY);
  set({ enabled: false, locked: false });
  return { ok: true };
}

// `byHand`: the lock button — the fingerprint is not asked for by itself then
// (round 41 L4: you just locked it on purpose); the button on the pad still works.
export const lockNow = () => { if (state.enabled) set({ locked: true, byHand: true }); };

// ── Fingerprint / face (round 40 A6) ──────────────────────────────────────
// The PIN stays the key: biometrics only unlock a lock that has one, never
// during a wait after wrong PINs, and never set or remove it.
function bioModule() {
  try { return require('expo-local-authentication'); } catch { return null; }   // eslint-disable-line global-require
}

/** Can this phone unlock with a fingerprint or face (hardware present and one enrolled)? */
export async function biometricsAvailable() {
  const L = bioModule();
  if (!L) return false;
  try { return (await L.hasHardwareAsync()) && (await L.isEnrolledAsync()); } catch { return false; }
}

/** Ask for the fingerprint / face; unlocks on success. → { ok, reason? } */
export async function unlockWithBiometrics(promptMessage = 'Unlock Vexyline') {
  if (!state.enabled || !state.locked) return { ok: false, reason: 'not-locked' };
  if (Date.now() < (state.waitUntil || 0)) return { ok: false, reason: 'waiting' };
  const L = bioModule();
  if (!L) return { ok: false, reason: 'unavailable' };
  try {
    const r = await L.authenticateAsync({ promptMessage, disableDeviceFallback: true, cancelLabel: 'PIN' });
    if (r.success) {
      const rec = await read();
      if (rec) await write({ ...rec, fails: 0 });
      set({ locked: false });
      return { ok: true };
    }
    return { ok: false, reason: r.error || 'cancelled' };
  } catch (e) { return { ok: false, reason: String(e?.message || e) }; }
}

/**
 * Round 98/99: confirm it is you for ONE action (showing words, sending money) without locking the
 * app — the fingerprint / face prompt, which the system draws above everything, sheets included.
 */
export async function confirmWithBiometrics(promptMessage = 'Confirm it is you') {
  if (Date.now() < (state.waitUntil || 0)) return { ok: false, reason: 'waiting' };
  const L = bioModule();
  if (!L) return { ok: false, reason: 'unavailable' };
  try {
    const r = await L.authenticateAsync({ promptMessage, disableDeviceFallback: true, cancelLabel: 'PIN' });
    return r.success ? { ok: true } : { ok: false, reason: r.error || 'cancelled' };
  } catch (e) { return { ok: false, reason: String(e?.message || e) }; }
}

/** Round 99 — how SecretGate asks before a secret is shown or money sent. Pure — tested. */
export function gateMode({ lockOn, bio }) {
  if (!lockOn) return 'confirm';
  return bio ? 'bio' : 'pin';
}
