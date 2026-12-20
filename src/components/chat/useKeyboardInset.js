/**
 * The keyboard's height and state, frame by frame on the UI thread (Reanimated's useAnimatedKeyboard).
 * Round 168: its own module so the web takes `useKeyboardInset.web.js` — Reanimated has no keyboard there
 * (it warned on every room), and the browser moves the page for the keyboard itself.
 */
import { useAnimatedKeyboard } from 'react-native-reanimated';

export default function useKeyboardInset() {
  return useAnimatedKeyboard();
}
