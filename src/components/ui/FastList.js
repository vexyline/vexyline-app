/**
 * FastList — the app's long lists: Reanimated's FlatList (a UI-thread scroll
 * handler) with settings tuned for fixed-height rows.
 *
 * FlashList v2 was tried (round 22) and was worse here: slower to open and no
 * smoother when flinging. FlatList with exact getItemLayout, a modest first
 * render and a wider window AFTER the first paint does better: the screen
 * opens with one screenful, and the window grows once it has shown.
 */
import { afterInteractions } from '../../utils/afterInteractions';
import React, { forwardRef, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import Animated from 'react-native-reanimated';

export const hasFlashList = false;
const WEB = Platform.OS === 'web';

/** A screenful first (fast open), then ~8 screens around the visible rows (fast flings). */
const FastList = forwardRef(function FastList(props, ref) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const t = afterInteractions(() => setWide(true));
    return () => t.cancel();
  }, []);
  return (
    // The web (round 91: rooms missing from the list until it was filtered, while the list changed
    // under it after signing in): its window is wider from the start — a browser has the room.
    <Animated.FlatList
      ref={ref}
      initialNumToRender={WEB ? 30 : 10}
      maxToRenderPerBatch={wide || WEB ? 16 : 6}
      updateCellsBatchingPeriod={wide ? 24 : 50}
      windowSize={wide || WEB ? 21 : 5}
      {...props}
    />
  );
});
export default FastList;

/** Kept for callers: nothing to strip any more. */
export const listProps = (p) => p;
