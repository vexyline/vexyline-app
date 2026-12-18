import { useMemo, useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  useSharedValue, useAnimatedStyle, useAnimatedScrollHandler,
  withSpring, withTiming, cancelAnimation, interpolate, Extrapolation,
} from 'react-native-reanimated';
import { BAR_H } from './constants';

// Critically damped, and it stops once the motion is invisible instead of
// spending extra frames on sub-pixel movement.
const SPRING = {
  stiffness: 260, damping: 30, mass: 0.8,
  restDisplacementThreshold: 0.5, restSpeedThreshold: 5,
};
const HIDE_AFTER = 24;  // px of continuous downward scroll before the bar hides
const OVERDRAG = 16;    // how far past "shown" a drag can stretch
const PROJECT = 0.12;   // seconds of release velocity used to pick where a flick lands
// Round 122: a browser sends no drag or momentum events (onScrollBeginDrag…) — only onScroll — so
// the bar never hid there. On the web it hides once you scroll far enough, and (asked) scrolling
// never brings it back — like the phone: a pull down on the header or bar does (the drag gesture
// works with a finger or a mouse), and on a computer the mouse wheel turned up over it.
const IS_WEB = Platform.OS === 'web';
const WHEEL_ZONE = 180;   // px from the top of the window: over the header and the bar

/**
 * The web's rule, step by step. Pure — tested.
 *   → { travelled, to: BAR_H | 0 | null }   (null: stays; 0 only when the list is too short to hide it)
 */
export function webStep({ y, dy, maxY, travelled, target, barH = BAR_H, after = HIDE_AFTER }) {
  'worklet';
  if (maxY < barH * 2) return { travelled: 0, to: target !== 0 ? 0 : null };
  if (target === barH || dy === 0) return { travelled: 0, to: null };   // hidden stays hidden
  if (y >= maxY && dy >= 0) return { travelled, to: null };   // the end of the list (a bounce)
  const t = dy > 0 ? Math.max(0, travelled) + dy : Math.min(0, travelled) + dy;
  return t >= after ? { travelled: 0, to: barH } : { travelled: t, to: null };
}

/** The mouse wheel turned up over the header or the bar shows it again (web). Pure — tested. */
export const wheelShows = ({ deltaY, clientY }) => deltaY < 0 && clientY >= 0 && clientY <= WHEEL_ZONE;

/**
 * Scrolling down hides the bar; only a drag on the header or bar brings it
 * back (on the web, round 122: scrolling back up too). Everything here is
 * transform and opacity, so no frame triggers layout.
 */
// anyDirection: scrolling EITHER way hides it (the participants bar); the
// entity bar hides only scrolling down.
export function useCollapsibleBar({ anyDirection = false } = {}) {
  const offset = useSharedValue(0);        // 0 = shown, BAR_H = hidden
  const target = useSharedValue(0);
  const dragging = useSharedValue(false);
  const active = useSharedValue(false);    // a finger or its momentum, not code
  const synced = useSharedValue(false);    // lastY is a valid baseline
  const lastY = useSharedValue(0);
  const travelled = useSharedValue(0);
  // Far enough to hide — but the hide WAITS for the finger to lift (or the
  // fling to end): hiding mid-scroll moved the list under the finger, the
  // "freeze and glitch" at the moment it hid.
  const pendingHide = useSharedValue(false);
  const dragStartY = useSharedValue(0);
  const dragStartOffset = useSharedValue(0);
  const canCollapse = useSharedValue(false);
  const layoutH = useSharedValue(0);

  const onLayout = useCallback((e) => {
    layoutH.value = e.nativeEvent.layout.height;
  }, [layoutH]);

    const onContentSizeChange = useCallback((w, h) => {
    // A list shorter than its viewport must not be able to hide the bar.
    canCollapse.value = h > layoutH.value + BAR_H;
    if (!canCollapse.value) offset.value = withTiming(0, { duration: 140 });
  }, [canCollapse, layoutH, offset]);

  const settle = (to, velocity = 0) => {
    'worklet';
    target.value = to;
    offset.value = withSpring(to, { ...SPRING, velocity });
  };

  const handlers = {
    onBeginDrag: (e) => {
      'worklet';
      // From the list being DRAGGED: Rooms has two lists (all / one entity's)
      // sharing this hook; the hidden one's size events used to overwrite it,
      // and the bar stopped moving until a navigation re-measured.
      canCollapse.value = e.contentSize.height > e.layoutMeasurement.height + BAR_H;
      active.value = true;
      travelled.value = 0;
      pendingHide.value = false;
      lastY.value = e.contentOffset.y;
      synced.value = true;
    },
    onScroll: (e) => {
      'worklet';
      if (IS_WEB) {
        const wy = e.contentOffset.y;
        if (!synced.value) { lastY.value = wy; synced.value = true; return; }
        const wdy = wy - lastY.value;
        lastY.value = wy;
        if (dragging.value) return;
        const r = webStep({ y: wy, dy: wdy, maxY: e.contentSize.height - e.layoutMeasurement.height, travelled: travelled.value, target: target.value });
        travelled.value = r.travelled;
        if (r.to != null) settle(r.to);
        return;
      }
      if (!canCollapse.value) return;
      // Once the bar is hidden this is nearly every event: return before any math.
      if (target.value === BAR_H || dragging.value || !active.value) {
        synced.value = false;
        return;
      }
      const y = e.contentOffset.y;
      if (!synced.value) { lastY.value = y; synced.value = true; return; }
      const dy = y - lastY.value;
      lastY.value = y;

      const maxY = e.contentSize.height - e.layoutMeasurement.height;
      // Bounce at either end, or a list too short to need the room.
      if (y <= 0 || y >= maxY || maxY < BAR_H * 2) return;
      if (anyDirection) travelled.value += Math.abs(dy);
      else if (dy <= 0) { travelled.value = 0; return; }
      else travelled.value += dy;
      if (travelled.value >= HIDE_AFTER) pendingHide.value = true;
    },
    onEndDrag: () => {
      'worklet';
      active.value = false;
      if (pendingHide.value) { pendingHide.value = false; settle(BAR_H); }
    },
    onMomentumBegin: () => { 'worklet'; active.value = true; },
    onMomentumEnd: () => {
      'worklet';
      active.value = false;
      if (pendingHide.value) { pendingHide.value = false; settle(BAR_H); }
    },
  };
  // Empty deps: re-renders (typing, selection) never re-register the handlers.
  const scrollHandler = useAnimatedScrollHandler(handlers, []);
  const entityScrollHandler = useAnimatedScrollHandler(handlers, []);

const makeDrag = () => Gesture.Pan()
  .activeOffsetY([-8, 8])
  .failOffsetX([-12, 12])
  .minPointers(1).maxPointers(1)       // NEW
  .shouldCancelWhenOutside(false)      // NEW: dragging past the bar keeps working
  .onStart((e) => {
      cancelAnimation(offset);   // grab it mid-spring, exactly where it is
      dragging.value = true;
      dragStartY.value = e.absoluteY;
      dragStartOffset.value = offset.value;
    })
    .onUpdate((e) => {
      const next = dragStartOffset.value - (e.absoluteY - dragStartY.value);
      if (next >= 0) {
        offset.value = Math.min(BAR_H, next);
      } else {
        // Past fully shown: resistance that grows as you pull, instead of a hard stop.
        offset.value = -OVERDRAG * (1 - Math.exp(next / (OVERDRAG * 2)));
      }
    })
    .onEnd((e) => {
      // Offset runs opposite to the finger. Carrying the release speed into
      // the spring is what makes it continue the gesture instead of restarting.
      const v = -e.velocityY;
      const projected = offset.value + v * PROJECT;
      settle(projected > BAR_H / 2 ? BAR_H : 0, v);
    })
    .onFinalize(() => { dragging.value = false; });

  // Round 138 ("click on the header in the desktop version or on a wide screen: the entity bar opens
  // if closed"): on the web one click on the header brings the bar back — no drag needed with a mouse.
  const makeHeader = () => {
    const drag = makeDrag();
    if (!IS_WEB) return drag;
    const tap = Gesture.Tap().maxDuration(450).onEnd((_e, ok) => { if (ok && target.value !== 0) settle(0); });
    return Gesture.Race(drag, tap);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const headerGesture = useMemo(makeHeader, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const barGesture = useMemo(makeDrag, []);

  // Whole pixels: a fractional translate drew a 1-px edge half-way between
  // pixels — the "aliased border" on top of the bar.
  const blockStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.round(offset.value) }],
  }));

  // The bubbles fade and shrink slightly as they slide under the header.
  const barContentStyle = useAnimatedStyle(() => ({
    opacity: interpolate(offset.value, [0, BAR_H * 0.7], [1, 0], Extrapolation.CLAMP),
    transform: [{
      scale: interpolate(offset.value, [0, BAR_H], [1, 0.96], Extrapolation.CLAMP),
    }],
  }));

  /** Back to shown (from code: a bar that has just appeared). */
  const show = useCallback(() => {
    target.value = 0;
    pendingHide.value = false;
    offset.value = withTiming(0, { duration: 180 });
  }, [target, pendingHide, offset]);
  // Round 122: a computer's mouse wheel over the header / bar brings it back (web only).
  useEffect(() => {
    if (!IS_WEB || typeof window === 'undefined') return undefined;
    const onWheel = (e) => { if (target.value !== 0 && wheelShows(e)) show(); };
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => window.removeEventListener('wheel', onWheel);
  }, [target, show]);

    return {
    show,
    offset,      // 0 = shown … BAR_H = hidden (for layouts that shrink instead of slide)
    blockStyle, barContentStyle,
    scrollHandler, entityScrollHandler,
    headerGesture, barGesture,
    onLayout, onContentSizeChange,
  };
}

export default useCollapsibleBar;
