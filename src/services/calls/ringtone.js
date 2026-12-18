/**
 * The ringtone (round 47 K5): an incoming call rings with the app's own sound,
 * looped, with a vibration — until it is picked up, declined or stops ringing.
 * The same sound is the "calls" notification channel's, for when the app is
 * in the background or closed (the host's push uses that channel).
 */
import { Vibration, AppState } from 'react-native';
import { showIncomingCall, cancelIncomingCall } from '../../../modules/vexy-call';
import { t as tx } from '../../i18n';

let player = null;
let ringingFor = null;   // the local room id that rings

export const ringingRoom = () => ringingFor;

/**
 * info (round 50): { hostRoomId, caller, text } — the ring also waits in the
 * notification shade, quietly (no sound, no pop-up), with Answer / Decline:
 * put the incoming screen away and it is still there until the ring ends.
 */
export function startRinging(localRoomId, info = null) {
  if (ringingFor === localRoomId) return;
  stopRinging();
  ringingFor = localRoomId;
  // Away from the app (still connected): the notification itself rings, loud, over the lock screen —
  // and the app plays nothing of its own on top of it.
  const away = AppState.currentState !== 'active';
  if (info?.hostRoomId) {
    showIncomingCall({ room: info.hostRoomId, caller: info.caller || '', text: info.text || tx('call.incomingText', 'is calling you'), loud: away,
      labels: { answer: tx('call.pickUp', 'Pick up'), decline: tx('call.decline', 'Decline') } });
    if (away) { setTimeout(() => { if (ringingFor === localRoomId) stopRinging(); }, 45000); return true; }
  }
  try {
    // eslint-disable-next-line global-require
    const { createAudioPlayer } = require('expo-audio');
    // eslint-disable-next-line global-require
    player = createAudioPlayer(require('../../../assets/sounds/call_ring.mp3'));
    player.loop = true;
    player.play();
  } catch (e) { player = null; console.warn('[ring]', e?.message); }
  try { Vibration.vibrate([0, 600, 400, 600, 1200], true); } catch { /* */ }
  // A ring is never longer than the host's (40 s).
  setTimeout(() => { if (ringingFor === localRoomId) stopRinging(); }, 45000);
  return true;
}

/** The ring ended (picked up, declined, timed out, the caller left): sound, vibration and its notification. */
export function stopRinging(localRoomId = null) {
  if (localRoomId && ringingFor !== localRoomId) return;
  ringingFor = null;
  silenceRinging();
  cancelIncomingCall(null);
}

/** Quiet, but still ringing (round 50: the incoming screen put away) — its notification stays. */
export function silenceRinging(localRoomId = null) {
  if (localRoomId && ringingFor !== localRoomId) return;
  try { player?.pause(); player?.remove?.(); } catch { /* */ }
  player = null;
  try { Vibration.cancel(); } catch { /* */ }
}
