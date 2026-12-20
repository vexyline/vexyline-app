/**
 * KeyboardShell — the keyboard never resizes the layout; the whole content
 * block slides instead.
 *
 * Structure:
 *
 *   outer   flex: 1, participates in the screen's column layout. Its box is
 *           CONSTANT and unpadded, so its bottom edge is a stable reference:
 *           the true bottom of the available area.
 *   inner   absolutely positioned, top/left/right pinned, `bottom` animated.
 *           Raising `bottom` lifts the block off the keyboard without
 *           changing any child's height.
 *
 * Animating paddingBottom on the outer box instead shrinks its content box
 * from below, which re-lays-out the list and the composer every frame — the
 * composer's own sheet sizing then fights the animation. Moving the inner
 * layer keeps every child's height untouched for the whole slide.
 *
 * This component applies NO safe-area inset. `bottom` is exactly the measured
 * overlap, so with the keyboard down the block is flush with the bottom of
 * the box the parent gave it, and with the keyboard up it clears the keys by
 * exactly the right amount. Every inset variant tried here produced a visible
 * gap on devices where the window already excludes the nav bar. If a screen
 * needs to clear a home indicator, that padding belongs on the screen's own
 * root or on the composer bar — somewhere the overlap measurement can see it,
 * not stacked on top of it here.
 *
 * The parent screen has a FIXED height (see useStableScreenHeight), so a
 * platform window resize changes nothing we measure. All we need from the
 * platform is a signal that the keyboard appeared or disappeared.
 *
 * The overlap (now from Reanimated's per-frame keyboard height, see below):
 *
 *   overlap = (outer's bottom edge, in screen coords)
 *           - (the keyboard's top edge, in screen coords)
 *
 * Both numbers arrive in the same coordinate space, so this holds whether the
 * window pans, resizes, runs edge-to-edge, or sits above a nav bar.
 * `endCoordinates.height` is deliberately unused: it says how tall the
 * keyboard is, not how much of THIS view it covers, and the two differ by the
 * nav bar on exactly the devices that were breaking.
 *
 * The overlap is published through KeyboardOverlapContext so the composer and
 * the menus can size themselves without each mounting their own listener.
 */
import React, {
  useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { AppState, Dimensions, Keyboard, Platform, StyleSheet, TextInput, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import Animated, {
  useAnimatedStyle, useSharedValue, useDerivedValue,
} from 'react-native-reanimated';
import useKeyboardInset from './useKeyboardInset';

/** Shared value: px of this container covered by the keyboard. */
export const KeyboardOverlapContext = React.createContext(null);
export const useKeyboardOverlapSV = () => useContext(KeyboardOverlapContext);


const REST_OFFSET = 0;
const UP_OFFSET = 0;

/**
 * The height the window has with the keyboard DOWN. Re-read only while the
 * keyboard is down, so an Android `resize` shrink never poisons it — a screen
 * sized from this stays put when the keyboard arrives.
 */
export function useStableScreenHeight() {
  const [h, setH] = useState(() => Dimensions.get('window').height);
  useEffect(() => {
    // Read a moment AFTER a change, and again once the keyboard has gone
    // (round 43 U8): Android reports the shrunk window before it says the
    // keyboard is up, and the grown one before it says it is down — read at
    // once, the small height stuck: the composer hung high over no keyboard
    // and the bottom of other screens was cut off, until the app restarted.
    let t = null;
    const settle = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const w = Dimensions.get('window');
        if (w?.height && !Keyboard.isVisible()) setH(w.height);
      }, 260);
    };
    const sub = Dimensions.addEventListener('change', settle);
    const hide = Keyboard.addListener('keyboardDidHide', settle);
    const app = AppState.addEventListener('change', (st) => { if (st === 'active') settle(); });
    return () => { clearTimeout(t); sub.remove(); hide.remove(); app.remove(); };
  }, []);
  return h;
}

// useAnimatedKeyboard().state: 0 unknown · 1 opening · 2 open · 3 closing · 4 closed
const OPEN = 2;
const CLOSING = 3;
const CLOSED = 4;

/**
 * `glide` (the conversation): the block only MOVES with the keyboard (a
 * transform on the UI thread) — its layout never changes while the keyboard
 * slides, so nothing is re-laid-out per frame (the old `bottom` animation
 * re-measured the whole message list every frame: the freeze; changing the
 * height once at the end made the messages and the empty hint jump).
 *
 * What moving the block costs is its top edge going under the header (the
 * outer box clips). Two helpers cover that:
 *   <KeyboardPinned>              stays where it was (the participants row)
 *   <KeyboardPinned factor={0.5}> stays centred in what is still visible
 *                                 (the empty-room hint)
 *   useKeyboardSettledSV()        the keyboard's height once it is fully up
 *                                 (0 while moving / closed) — the message
 *                                 list adds it as room at its top, so the
 *                                 oldest messages can still be scrolled to.
 */
export const KeyboardSettledContext = React.createContext(null);
export const useKeyboardSettledSV = () => useContext(KeyboardSettledContext);

export function KeyboardPinned({ factor = 1, style, children, ...rest }) {
  const kb = useKeyboardOverlapSV();
  const pinned = useAnimatedStyle(() => ({ transform: [{ translateY: (kb ? kb.value : 0) * factor }] }), [factor]);
  return <Animated.View style={[style, pinned]} {...rest}>{children}</Animated.View>;
}

export default function KeyboardShell({ children, style, extra = 0, enabled = true, glide = false, settle: settleMode = false }) {
  const outerRef = useRef(null);

  // FRAME BY FRAME, ON THE UI THREAD. The keyboard's height comes from
  // Reanimated (the system's inset animation), so the block rises WITH the
  // keyboard. The old listeners heard keyboardDidShow only once the keyboard
  // had finished opening on Android: the composer jumped after it, and the
  // room seemed to freeze for that moment.
  const keyboard = useKeyboardInset();   // round 168: on the web a still one (Reanimated has no keyboard there)
  const kbHeight = keyboard.height;   // the shared value itself: worklets capture only that

  // How far the outer box's bottom edge is above the bottom of the screen
  // (a nav bar, a tab bar): that part of the keyboard covers nothing of ours.
  const gap = useSharedValue(0);
  const on = useSharedValue(enabled ? 1 : 0);
  useEffect(() => { on.value = enabled ? 1 : 0; }, [enabled, on]);

  const measure = useCallback(() => {
    const node = outerRef.current;
    if (!node?.measureInWindow) return;
    node.measureInWindow((x, y, w, h) => {
      if (h > 0) gap.value = Math.max(0, Dimensions.get('screen').height - (y + h));
    });
  }, [gap]);
  // Re-measured when coming back to the app (the window may have changed).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') setTimeout(measure, 300); });
    return () => sub.remove();
  }, [measure]);

  // The keyboard's own word that it is gone wins over a stale height: after
  // the app was in the background the inset could stay at the last value
  // and the composer hung in mid-air over no keyboard.
  const gone = useSharedValue(0);
  const lastH = useSharedValue(0);
  // Round 85: a keyboard closed under a sheet (its own window) leaves BOTH the inset height and
  // Keyboard.isVisible() stale — a room opened again later rose over no keyboard. Nothing of ours is
  // focused → no keyboard is ours: the height seen now is a stale one.
  const noFocus = () => !TextInput.State?.currentlyFocusedInput?.();
  useEffect(() => {
    if (!Keyboard.isVisible() || noFocus()) { gone.value = 1; lastH.value = kbHeight.value; }
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const hide = Keyboard.addListener('keyboardDidHide', () => { gone.value = 1; });
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => { gone.value = 0; });
    const app = AppState.addEventListener('change', (st) => {
      if (st === 'active') setTimeout(() => { if (!Keyboard.isVisible()) gone.value = 1; }, 450);
    });
    return () => { hide.remove(); show.remove(); app.remove(); };
  }, [gone]);
  // Coming back to this screen (the keyboard was closed somewhere else while
  // it was covered): the last height is stale — drop it, re-measure.
  const nav = React.useContext(NavigationContext);
  useEffect(() => {
    if (!nav?.addListener) return undefined;
    return nav.addListener('focus', () => {
      // Round 64: the stale height is remembered as "the last one", NOT reset to 0 — from 0 the
      // stale height looked like a keyboard rising again, cleared `gone`, and the Rooms screen
      // kept a bottom margin after a sheet had closed the keyboard in a room (Android reports a
      // keyboard closed under a sheet's window to that window, not to ours).
      if (!Keyboard.isVisible() || noFocus()) { gone.value = 1; lastH.value = kbHeight.value; }
      setTimeout(measure, 120);
    });
  }, [nav, gone, measure, lastH, kbHeight]);
  // Rising again (a new keyboard animation) clears it, frame by frame.

  // px of this box covered by the keyboard — published for the composer and menus.
  const kb = useDerivedValue(() => {
    const h = kbHeight.value;
    if (h > lastH.value + 1) gone.value = 0;
    lastH.value = h;
    return on.value && !gone.value ? Math.max(0, h - gap.value) : 0;
  });

  // `bottom`, not translateY: a transform would move the block but leave its
  // layout height unchanged, so the list would keep scrolling content into
  // the area now off the bottom of the screen.
  const kbState = keyboard.state;
  // Fully up: its height; moving or closed: 0 (glide's list room, `settle`'s layout).
  const settled = useDerivedValue(() => {
    const o = kb.value;
    const st = kbState.value;
    if (o <= 0 || st === CLOSING || st === CLOSED) return 0;
    if (st === OPEN || st === 0) return o;
    return 0;
  });
  const animated = useAnimatedStyle(() => {
    const o = kb.value;
    if (glide) return { bottom: extra, transform: [{ translateY: -o }] };
    // settle: ONE layout change when the keyboard is up, one as it starts to
    // close — never per frame (search: the results list re-measured each frame).
    if (settleMode) return { bottom: settled.value + extra };
    return { bottom: o + (o > 0 ? UP_OFFSET : REST_OFFSET) + extra };
  }, [extra, glide, settleMode]);

  const outerStyle = useMemo(() => [styles.fill, glide && styles.clip, style], [style, glide]);

  return (
    <KeyboardOverlapContext.Provider value={kb}>
      <KeyboardSettledContext.Provider value={settled}>
      <View ref={outerRef} onLayout={measure} style={outerStyle} collapsable={false}>
        <Animated.View style={[styles.inner, animated]}>
          {children}
        </Animated.View>
      </View>
      </KeyboardSettledContext.Provider>
    </KeyboardOverlapContext.Provider>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fill: { flex: 1 },
  inner: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
