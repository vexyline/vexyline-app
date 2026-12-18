/**
 * Bottom spacing for screens that live INSIDE the tab navigator.
 *
 * The tab bar is `position: absolute` (styles.barPinned in AppStack), so it
 * does not consume layout height — the bottom TAB_BAR_H + insets.bottom of
 * every tab screen renders behind it. useSafeAreaInsets() cannot know this;
 * it only reports the OS inset, which is smaller than the bar.
 *
 * Screens pushed on the ROOT stack (Room, AssistantEditor) have no bar in
 * their subtree and should pass { tabBar: false }.
 */
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAB_BAR_H } from '../features/rooms/constants';

export function useScreenInsets({ tabBar = true } = {}) {
  const insets = useSafeAreaInsets();
  return {
    top: insets.top,
    // The bar already includes insets.bottom in its height (see barStyle),
    // so adding both would double-count the gesture area.
    bottom: tabBar ? TAB_BAR_H + insets.bottom : insets.bottom,
    left: insets.left,
    right: insets.right,
    rawBottom: insets.bottom,
  };
}

/** Space below the last item of a tab screen's list: just clear of the bar. */
export const LIST_END_GAP = 12;

export default useScreenInsets;
