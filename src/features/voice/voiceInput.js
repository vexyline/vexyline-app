/**
 * HOW THE MIC LISTENS — one choice (round 96: "hold to speak, tap to speak and hands-free must not
 * conflict, in Settings → Rooms and in a room's settings"). It was two switches (Mic mode, Hands-free)
 * that could both be on: holding the mic in hands-free stopped at release, a tap between two sentences
 * started a second recording. Now one of three, the same everywhere:
 *
 *   'tap'    tap to start, tap to stop — the words wait for you (Send / Edit)
 *   'hold'   hold to speak, release to stop (slide up to cancel)
 *   'hands'  tap once: each pause sends what you said, it keeps listening until you tap again
 *
 *   voiceInputOf(ui) → 'tap' | 'hold' | 'hands'          pure — tested
 *   voiceInputPatch(mode) → { micMode, voiceHandsFree }  what the store keeps
 */
import { setMicMode, setVoiceHandsFree } from '../../store/slices/uiSlice';

export const VOICE_INPUTS = ['tap', 'hold', 'hands'];

export function voiceInputOf(ui) {
  if (ui?.voiceHandsFree) return 'hands';
  return ui?.micMode === 'hold' ? 'hold' : 'tap';
}

export function voiceInputPatch(mode) {
  if (mode === 'hands') return { micMode: 'tap', voiceHandsFree: true };
  return { micMode: mode === 'hold' ? 'hold' : 'tap', voiceHandsFree: false };
}

export function setVoiceInput(dispatch, mode) {
  const p = voiceInputPatch(mode);
  dispatch(setMicMode(p.micMode));
  dispatch(setVoiceHandsFree(p.voiceHandsFree));
}

export const voiceInputLabel = (t, m) => ({
  tap: t('voice.input.tap', 'Tap to talk'),
  hold: t('voice.input.hold', 'Hold to talk'),
  hands: t('voice.input.hands', 'Hands-free'),
}[m] || m);

export const voiceInputHint = (t, m) => ({
  tap: t('voice.input.tapHint', 'Tap to start and to stop; your words wait for Send'),
  hold: t('voice.input.holdHint', 'Hold the mic while you speak; slide up to cancel'),
  hands: t('voice.input.handsHint', 'Tap once; each pause sends what you said until you tap again'),
}[m] || '');
