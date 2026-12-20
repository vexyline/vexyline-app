/**
 * The web: no keyboard inset to follow (the browser resizes the page; round 133's keyboard band does the
 * rest) — the same shape as Reanimated's, standing still: height 0, state 0 (unknown).
 */
import { useSharedValue } from 'react-native-reanimated';

export default function useKeyboardInset() {
  const height = useSharedValue(0);
  const state = useSharedValue(0);
  return { height, state };
}
