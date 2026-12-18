/**
 * The keyboard across leaving and coming back to the app.
 *
 *   Going away with a text field focused: on return the field is focused
 *   again, so the keyboard comes back (Android hides it in the background,
 *   and it used to flash up and vanish, leaving the composer raised).
 *   Coming back to the app LOCK: no keyboard — it showed over the PIN screen.
 */
import { AppState, Keyboard, TextInput } from 'react-native';
import { lockState } from './security/appLock';

let wasFocused = null;
let started = false;
let resumed = 0;

/** When the app last came back to the foreground (ms) — a keyboard hide right
 *  after it is Android's own shuffle, not the person closing the keyboard. */
export const resumedAt = () => resumed;

export function startKeyboardResume() {
  if (started) return;
  started = true;
  AppState.addEventListener('change', (s) => {
    if (s === 'background') {
      wasFocused = TextInput.State?.currentlyFocusedInput?.() || null;
      return;
    }
    if (s !== 'active') return;
    resumed = Date.now();
    const input = wasFocused;
    wasFocused = null;
    setTimeout(() => {
      if (lockState().locked) { dismissKeyboard(); return; }
      if (!input) return;
      // Android often brings the keyboard back by itself: then leave it. A
      // blur + focus on top of that was the hide / show / hide flicker.
      if (Keyboard.isVisible?.()) return;
      try {
        if (TextInput.State?.currentlyFocusedInput?.() === input) input.blur?.();
        input.focus?.();
      } catch { /* gone */ }
    }, 280);
  });
}

/** Keyboard down and no field focused (the lock screen, a modal over everything). */
export function dismissKeyboard() {
  try { TextInput.State?.currentlyFocusedInput?.()?.blur?.(); } catch { /* none */ }
  Keyboard.dismiss();
}
