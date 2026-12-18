/**
 * Pull past the end of an entry → "Next: <title>"; release → it opens.
 * Pull past the top → "Previous: <title>". The list is the Notebook's, as it
 * was shown (features/notebook/browseOrder): its filters, search and folder.
 *
 * The page follows the finger with resistance; a label fades in at the edge
 * and says "Release to open" once far enough. Everything runs on the UI
 * thread (one shared value); JS only hears the crossing and the release.
 *
 * Android ScrollViews cannot over-scroll, so the pull is a pan that runs
 * together with the scroll view's own gesture and only engages at an edge.
 *
 * Usage: <NeighborPull prev next onGo>{(scroll) => <Animated.ScrollView {...scroll} />}</NeighborPull>
 * — `scroll` carries onScroll / onLayout / onContentSizeChange / bounces.
 * onNearEnd (with watchEnd) fires when the reader nears the end of the content.
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue, useAnimatedStyle, useAnimatedScrollHandler, withTiming, runOnJS, interpolate, Extrapolation,
} from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';

// React Native's own ScrollView, under a Gesture.Native(): a gesture-handler
// ScrollView already carries its own native handler, and a second one around
// it took the scrolling away — "the report doesn't scroll any more".
export const PullScrollView = Animated.ScrollView;

const TH = 84;       // px of pull that opens the neighbour
const K = 0.5;       // resistance
const REVEAL = 44;   // px the page moves to show the cue (then a stiff rubber band)

export default function NeighborPull({ prev, next, onGo, onNearEnd, watchEnd = false, theme, tr, bottomInset = 0, children }) {
  const c = theme.colors;
  const y = useSharedValue(0);
  const maxY = useSharedValue(0);
  const layoutH = useSharedValue(0);
  const contentH = useSharedValue(0);
  const pull = useSharedValue(0);          // > 0 next (content moves up), < 0 previous
  const base = useSharedValue(0);          // translation when the pull engaged
  const engaged = useSharedValue(0);       // 1 bottom, -1 top, 0 not
  const hasPrev = useSharedValue(!!prev);
  const hasNext = useSharedValue(!!next);
  hasPrev.value = !!prev; hasNext.value = !!next;
  const watch = useSharedValue(watchEnd);
  watch.value = watchEnd;
  const asked = useSharedValue(0);         // contentSize when onNearEnd last fired (once per size)

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      y.value = e.contentOffset.y;
      maxY.value = Math.max(0, e.contentSize.height - e.layoutMeasurement.height);
      // A long text renders in windows: say when the reader nears the end (once per size).
      if (watch.value && onNearEnd && asked.value !== e.contentSize.height
        && e.contentSize.height - (e.contentOffset.y + e.layoutMeasurement.height) < e.layoutMeasurement.height * 1.2) {
        asked.value = e.contentSize.height;
        runOnJS(onNearEnd)();
      }
    },
  });
  // Round 126: the window of text did not fill the page (a wide desktop window: long lines), so there
  // was nothing to scroll and the rest never came — grey lines under the text for good. Short
  // content asks for more by itself, once per size, until it fills the page or ends.
  const askedJs = useRef(0);
  const askIfShort = useCallback(() => {
    const h = contentH.value; const lh = layoutH.value;
    if (!watchEnd || !onNearEnd || !h || !lh || askedJs.current === h) return;
    if (h - (y.value + lh) < lh * 1.2) { askedJs.current = h; asked.value = h; onNearEnd(); }
  }, [watchEnd, onNearEnd, contentH, layoutH, y, asked]);
  const onLayout = useCallback((e) => {
    layoutH.value = e.nativeEvent.layout.height;
    maxY.value = Math.max(0, contentH.value - layoutH.value);
    askIfShort();
  }, [layoutH, contentH, maxY, askIfShort]);
  const onContentSizeChange = useCallback((_w, h) => {
    contentH.value = h;
    maxY.value = Math.max(0, h - layoutH.value);
    askIfShort();
  }, [contentH, layoutH, maxY, askIfShort]);

  const go = useCallback((dir) => { onGo?.(dir); }, [onGo]);

  // MANUAL activation: the pull claims the touch only when the page is at an
  // edge and the finger moves away from the content. Any other movement fails
  // it at once, so ordinary scrolling never meets it.
  const startY = useSharedValue(0);
  const gesture = useMemo(() => {
  const native = Gesture.Native();
  const pan = Gesture.Pan().manualActivation(true)
    .onTouchesDown((e, mgr) => {
      startY.value = e.allTouches[0]?.absoluteY ?? 0;
      engaged.value = 0;
      // Mid-page: not ours at all — the scroll starts with no delay.
      const end = Math.max(0, contentH.value - layoutH.value);
      const atTop = y.value <= 2;
      const atEnd = y.value >= end - 2;
      if (!(atTop && hasPrev.value) && !(atEnd && hasNext.value)) mgr.fail();
    })
    .onTouchesMove((e, mgr) => {
      if (engaged.value !== 0) return;
      if ((e.allTouches?.length || 0) > 1) { mgr.fail(); return; }
      const dy = (e.allTouches[0]?.absoluteY ?? 0) - startY.value;
      if (Math.abs(dy) < 10) return;
      const end = Math.max(0, contentH.value - layoutH.value);
      if (dy < 0 && hasNext.value && y.value >= end - 2) { engaged.value = 1; mgr.activate(); return; }
      if (dy > 0 && hasPrev.value && y.value <= 2) { engaged.value = -1; mgr.activate(); return; }
      mgr.fail();
    })
    .onStart((e) => { base.value = e.translationY; })
    .onUpdate((e) => {
      if (engaged.value === 0) return;
      const d = e.translationY - base.value;
      const p = engaged.value === 1 ? Math.max(0, -d * K) : Math.min(0, -d * K);
      // NO React state while pulling: a state change re-rendered the whole
      // page (the children) twice per pull — the lag. Colours are animated styles.
      pull.value = p;
    })
    .onEnd(() => {
      if (pull.value >= TH) runOnJS(go)('next');
      else if (pull.value <= -TH) runOnJS(go)('prev');
    })
    .onFinalize(() => {
      pull.value = withTiming(0, { duration: 180 });
      engaged.value = 0;
    });
  // EXCLUSIVE: while the pull holds the finger, the page itself does not
  // scroll (moving back used to scroll the content under the cue — "it looks
  // scrolled"). It fails at once mid-page, so normal scrolling is untouched.
  return Gesture.Exclusive(pan, native);
  }, [go]); // eslint-disable-line react-hooks/exhaustive-deps

  // Round 131: the mouse wheel (web and desktop) — scrolling on past the end pulls the same cue, and once
  // past the threshold the neighbour opens when the wheel rests; it only follows the finger before.
  const wheelRef = useRef(null);
  useEffect(() => {
    const el = wheelRef.current;
    if (Platform.OS !== 'web' || !el || typeof el.addEventListener !== 'function') return undefined;
    let acc = 0; let rest = null;
    const settle = () => {
      if (acc >= TH && next) go('next');
      else if (acc <= -TH && prev) go('prev');
      acc = 0; pull.value = withTiming(0, { duration: 180 });
    };
    const onWheel = (e) => {
      const atEnd = y.value >= maxY.value - 2;
      const atTop = y.value <= 2;
      const d = e.deltaY * K * (e.deltaMode === 1 ? 16 : 1);
      if ((d > 0 && atEnd && next) || (d < 0 && atTop && prev)) {
        acc = d > 0 ? Math.max(0, acc) + d : Math.min(0, acc) + d;
        pull.value = Math.max(-TH * 1.4, Math.min(TH * 1.4, acc));
        clearTimeout(rest); rest = setTimeout(settle, 220);
      } else if (acc) { acc = 0; pull.value = withTiming(0, { duration: 120 }); }
    };
    el.addEventListener('wheel', onWheel, { passive: true });
    return () => { el.removeEventListener('wheel', onWheel); clearTimeout(rest); };
  }, [go, next, prev]); // eslint-disable-line react-hooks/exhaustive-deps

  // The page moves only as far as the cue needs (a rubber band beyond), and
  // it is CLIPPED to its own area: dragging up never draws text over the
  // app header or the status bar, and no big empty gap opens.
  const pageStyle = useAnimatedStyle(() => {
    const p = pull.value;
    const a = Math.abs(p);
    const shown = a <= REVEAL ? a : REVEAL + (a - REVEAL) * 0.25;
    return { flex: 1, transform: [{ translateY: p >= 0 ? -shown : shown }] };
  });
  const nextStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pull.value, [8, TH], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(pull.value, [0, TH], [24, 0], Extrapolation.CLAMP) }],
  }));
  const prevStyle = useAnimatedStyle(() => ({
    opacity: interpolate(-pull.value, [8, TH], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(-pull.value, [0, TH], [-24, 0], Extrapolation.CLAMP) }],
  }));

  // No text: a thin strip that stretches with the pull and an arrow that
  // nudges toward it; past the threshold both turn the accent colour.
  const stripNext = useAnimatedStyle(() => {
    const f = Math.min(1, Math.max(0, pull.value) / TH);
    return { width: 24 + f * 96, backgroundColor: f >= 1 ? c.accent : c.border, opacity: 0.4 + 0.6 * f };
  });
  const stripPrev = useAnimatedStyle(() => {
    const f = Math.min(1, Math.max(0, -pull.value) / TH);
    return { width: 24 + f * 96, backgroundColor: f >= 1 ? c.accent : c.border, opacity: 0.4 + 0.6 * f };
  });
  const arrowNext = useAnimatedStyle(() => {
    const f = Math.min(1, Math.max(0, pull.value) / TH);
    return { transform: [{ translateY: -6 * f }, { scale: 0.8 + 0.3 * f }] };
  });
  const arrowPrev = useAnimatedStyle(() => {
    const f = Math.min(1, Math.max(0, -pull.value) / TH);
    return { transform: [{ translateY: 6 * f }, { scale: 0.8 + 0.3 * f }] };
  });
  // The accent arrow over the grey one, shown once past the threshold.
  const armedNext = useAnimatedStyle(() => ({ opacity: pull.value >= TH ? 1 : 0 }));
  const armedPrev = useAnimatedStyle(() => ({ opacity: -pull.value >= TH ? 1 : 0 }));
  const cue = (dir, item) => (
    <View style={st.cue} accessible accessibilityLabel={`${dir === 'next' ? tr('notebook.pull.next', 'Next') : tr('notebook.pull.prev', 'Previous')}: ${item?.title || ''}`}>
      {dir === 'prev' && <Animated.View style={[st.strip, stripPrev]} />}
      <Animated.View style={dir === 'next' ? arrowNext : arrowPrev}>
        <Feather name={dir === 'next' ? 'chevron-up' : 'chevron-down'} size={20} color={c.textGhost} />
        <Animated.View style={[StyleSheet.absoluteFill, dir === 'next' ? armedNext : armedPrev]}>
          <Feather name={dir === 'next' ? 'chevron-up' : 'chevron-down'} size={20} color={c.accent} />
        </Animated.View>
      </Animated.View>
      {dir === 'next' && <Animated.View style={[st.strip, stripNext]} />}
    </View>
  );

  return (
    <View style={st.clip}>
      {!!prev && <Animated.View pointerEvents="none" style={[st.edge, st.top, prevStyle]}>{cue('prev', prev)}</Animated.View>}
      {!!next && <Animated.View pointerEvents="none" style={[st.edge, { bottom: bottomInset + 10 }, nextStyle]}>{cue('next', next)}</Animated.View>}
      {/* flex: 1 (round 43 P1): without it this page was only as tall as its
          content, so the scroll view's measured height WAS the content — an
          app's starter took its own guess as its area, and its icon and
          background sat high instead of in the middle. */}
      <Animated.View style={[st.page, pageStyle]} ref={wheelRef}>
        <GestureDetector gesture={gesture}>
          {children({ onScroll, onLayout, onContentSizeChange, scrollEventThrottle: 16, bounces: false, overScrollMode: 'never' })}
        </GestureDetector>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  edge: { position: 'absolute', left: 24, right: 24, alignItems: 'center', zIndex: 2 },
  top: { top: 10 },
  clip: { flex: 1, overflow: 'hidden' },
  page: { flex: 1 },
  cue: { alignItems: 'center', gap: 4 },
  strip: { height: 4, borderRadius: 2 },
});
