/**
 * CALL SOUNDS (round 137 — "for muting microphone and unmuting (our own) we need some kind of sound …
 * also when someone joins call session or leaves"). Vexyline's own sounds (scripts/call-sounds.py:
 * soft bell notes, made from sine waves): your microphone off / on, someone joining, someone leaving.
 *
 * Calm by design, as good call apps are: join / leave at most once every 1.5 s (ten people arriving
 * at once are one chime), and in a big call (more than 12 people) only for the first ones — after that
 * the roster changing is not news. Off with Settings → Calls → Call sounds.
 */
const FILES = {
  // eslint-disable-next-line global-require
  mute: () => require('../../../assets/sounds/call_mute.wav'),
  // eslint-disable-next-line global-require
  unmute: () => require('../../../assets/sounds/call_unmute.wav'),
  // eslint-disable-next-line global-require
  join: () => require('../../../assets/sounds/call_join.wav'),
  // eslint-disable-next-line global-require
  leave: () => require('../../../assets/sounds/call_leave.wav'),
};

let enabled = null;   // null: as Settings say (ui.callSounds); the tests set it
export const setCallSoundsEnabled = (on) => { enabled = on == null ? null : on !== false; };
export function callSoundsEnabled() {
  if (enabled != null) return enabled;
  try {
    // eslint-disable-next-line global-require
    return require('../../store').store.getState().ui?.callSounds !== false;
  } catch { return true; }
}

const players = new Map();
let lastRoster = 0;
/** For the tests: what was played (newest last). */
export const __played = [];

function player(kind) {
  if (players.has(kind)) return players.get(kind);
  let p = null;
  try {
    // eslint-disable-next-line global-require
    const { createAudioPlayer } = require('expo-audio');
    p = createAudioPlayer(FILES[kind]());
    try { p.volume = kind === 'mute' || kind === 'unmute' ? 0.55 : 0.6; } catch { /* */ }
  } catch { p = null; }
  players.set(kind, p);
  return p;
}

/** Load them before the first is needed (joining a call): the first chime is not late. */
export function preloadCallSounds() { if (callSoundsEnabled()) Object.keys(FILES).forEach(player); }

/** Play one: 'mute' | 'unmute' | 'join' | 'leave'. `now` for the tests. → whether it played. */
export function playCallSound(kind, { now = Date.now() } = {}) {
  if (!callSoundsEnabled() || !FILES[kind]) return false;
  if (kind === 'join' || kind === 'leave') {
    if (now - lastRoster < 1500) return false;
    lastRoster = now;
  }
  __played.push(kind);
  if (__played.length > 20) __played.shift();
  const p = player(kind);
  try { p?.seekTo?.(0); p?.play?.(); } catch { /* sound is a nicety */ }
  return true;
}

/**
 * Who joined and who left between two versions of a call, without yourself (this device).
 * Pure — tested. → { joined: [person], left: [person] }
 */
export function peopleChange(before, after, me, meDevice = null) {
  const key = (p) => `${p.account}:${p.device || ''}`;
  const mine = (p) => p.account === me && (!meDevice || !p.device || p.device === meDevice);
  const a = new Map((before?.people || []).filter(p => !mine(p)).map(p => [key(p), p]));
  const b = new Map((after?.people || []).filter(p => !mine(p)).map(p => [key(p), p]));
  return {
    joined: [...b.entries()].filter(([k]) => !a.has(k)).map(([, p]) => p),
    left: [...a.entries()].filter(([k]) => !b.has(k)).map(([, p]) => p),
  };
}

/** The roster of the call you're in changed: the right sound (or none in a big call). */
export function onRosterChange(before, after, me, meDevice) {
  if (!before || !after) return null;
  const { joined, left } = peopleChange(before, after, me, meDevice);
  const size = (after.people || []).length;
  if (size > 12 && (before.people || []).length > 12) return null;
  if (joined.length && playCallSound('join')) return 'join';
  if (left.length && playCallSound('leave')) return 'leave';
  return null;
}

export const __reset = () => { lastRoster = 0; __played.length = 0; enabled = true; };
