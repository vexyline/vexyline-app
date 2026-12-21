/**
 * BottomSheet — two-stage (collapsed → expanded) animated sheet.
 *
 * Position is driven by one native-driven `translateY` holding the ABSOLUTE y
 * of the sheet's top edge. Three rest positions:
 *     Y_EXPANDED  = SCREEN_H - FULL_H      (full screen)
 *     Y_COLLAPSED = SCREEN_H - snapTo*H    (default resting position)
 *     Y_CLOSED    = SCREEN_H               (off screen)
 *
 * The content box is ALWAYS FULL_H tall, never COLLAPSED_H. A FlatList inside
 * it therefore lays out its full viewport once and never re-measures while you
 * drag — dragging up reveals rows that are already rendered. Collapsed simply
 * means the bottom of that box is below the screen edge.
 *
 * A CLOSED SHEET MUST NEVER STAY MOUNTED. While mounted it renders a native
 * Modal: a separate window above the whole app. If it outlives its close, the
 * sheet is off-screen but the window is still there, invisible, taking every
 * touch — the "Settings stops responding after going back and forth" bug.
 * Three rules keep it from happening:
 *   1. A close always finishes. An interrupted close animation (finished:
 *      false) still unmounts, unless a reopen superseded it (genRef).
 *   2. A watchdog finishes the close if the animation callback never comes —
 *      native-driven callbacks are not guaranteed for a view whose screen was
 *      frozen or detached mid-animation.
 *   3. Losing focus (navigating away) unmounts immediately, no animation:
 *      nobody sees it, and animating during a screen transition is exactly
 *      when (1) and (2) used to happen.
 */

import { afterInteractions } from '../../utils/afterInteractions';
import { ModalNotify } from './NotifyHost';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import React, { useContext, useEffect, useLayoutEffect, useRef, useCallback, useState } from 'react';
import { onShortcut } from '../../services/shortcuts/shortcuts';
import { View, StyleSheet, Animated, Pressable, PanResponder, Modal, Dimensions, Easing, useWindowDimensions, BackHandler, Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets, initialWindowMetrics } from 'react-native-safe-area-context';
import { useTheme } from '../../theme';
import { NavigationContext } from '@react-navigation/native';
import { sheetWindows } from './sheetWindows';


/**
 * Is the screen under this sheet focused? Round 91: a sheet mounted outside every screen (Report,
 * opened from a message or a profile) has no navigation — useIsFocused threw there and the whole
 * app went black. Outside a screen: always focused.
 */
function useFocusedHere() {
  const nav = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => (nav ? nav.isFocused() : true));
  useEffect(() => {
    if (!nav) return undefined;
    setFocused(nav.isFocused());
    const a = nav.addListener('focus', () => setFocused(true));
    const b = nav.addListener('blur', () => setFocused(false));
    return () => { a(); b(); };
  }, [nav]);
  return focused;
}

const SNAP_FULL     = 0.94;  // expanded height as a fraction of the screen
const DISMISS_RATIO = 0.26;  // drag this much of the sheet down to dismiss
const EXPAND_RATIO  = 0.10;  // drag this much of the sheet up to expand
const COLLAPSE_VEL  = 0.55;  // px/ms — flick speed that changes stage
const DISMISS_VEL   = 0.85;  // px/ms — flick speed that dismisses
const RUBBER        = 0.30;  // resistance factor above the expanded stop
const TOP_DRAG      = 132;   // px from the sheet's top edge where a vertical drag moves the sheet (handle + a header)

const SPRING = {
  stiffness: 260,
  damping: 30,
  mass: 0.9,
  overshootClamping: false,
  restDisplacementThreshold: 0.4,
  restSpeedThreshold: 0.4,
  useNativeDriver: true,
};

/** Android back closes an inline sheet (a Modal gets this for free). */
function BackHandlerBridge({ onBack }) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);
  return null;
}

export default function BottomSheet({
  visible,
  onClose,
  inline = false,   // draw inside the screen (absolute overlay) instead of a Modal — same sheet, same dragging
  // Round 68: every sheet shows its content from the first frame — content popping in after the
  // sheet had opened looked broken (settings, the language picker…). `deferContent` keeps the old
  // way (skeleton first, the content a few frames later) for a sheet that is truly heavy.
  deferContent = false,
  eager = !deferContent,
  children,
  skeleton,  
  header,                 // rendered inside the drag area
  snapTo            = 0.5,
  expandable        = true,
  backgroundColor,
  handleVisible     = true,
  dismissOnBackdrop = true,
  avoidKeyboard     = false,  // lift above the keyboard (a sheet whose field sits low: New folder)
  onStageChange,          // (stage: 'collapsed' | 'expanded') => void
  expandRequest = 0,      // change it (a counter) to OPEN THE SHEET FULLY — e.g. a field got focus
  onClosed
}) {
  const onClosedRef = useRef(onClosed);
  onClosedRef.current = onClosed;

  const [contentReady, setContentReady] = useState(false);

  const theme  = useTheme();
  const insets = useSafeAreaInsets();

  const bg = backgroundColor
    || theme.colors.bgSurface
    || theme.colors.bgElevated;

  // ── Geometry ────────────────────────────────────────────────────────────
  // The window's height NOW (round 77): read once at start, a browser window made smaller later
  // (a tiling window manager, a resized window) cut the sheet's bottom — its buttons half hidden.
  const SCREEN_H = useWindowDimensions().height || Dimensions.get('window').height;
  const FULL_H      = Math.round(SCREEN_H * SNAP_FULL);
  const COLLAPSED_H = Math.min(Math.round(SCREEN_H * snapTo), FULL_H);
  const Y_EXPANDED  = SCREEN_H - FULL_H;
  const Y_COLLAPSED = SCREEN_H - COLLAPSED_H;
  const Y_CLOSED    = SCREEN_H;
  const canExpand   = expandable && FULL_H - COLLAPSED_H > 40;

  // ── State ───────────────────────────────────────────────────────────────
  const [mounted, setMounted]   = useState(visible);
  const [expanded, setExpanded] = useState(false);

  const translateY  = useRef(new Animated.Value(Y_CLOSED)).current;
  const restY       = useRef(Y_CLOSED);
  const dragStart   = useRef(Y_CLOSED);
  const expandedRef = useRef(false);
  const mountedRef  = useRef(visible);

  // Guards against the double-close: once a close is running, the parent's
  // visible=false must not start a second one.
  const closingRef  = useRef(false);
  // Bumped on every open/close so a stale animation callback can't unmount
  // a sheet that has already been reopened.
  const genRef      = useRef(0);

  // PanResponder is created once; live values are read through this ref.
  const geo = useRef({ Y_EXPANDED, Y_COLLAPSED, Y_CLOSED, COLLAPSED_H, canExpand });
  useEffect(() => {
    geo.current = { Y_EXPANDED, Y_COLLAPSED, Y_CLOSED, COLLAPSED_H, canExpand };
  }, [Y_EXPANDED, Y_COLLAPSED, Y_CLOSED, COLLAPSED_H, canExpand]);

  // The window changed height while open (round 77: a browser's address bar, a resized window): the
  // sheet moves to its stop for the NEW height — the old stop left touches in the content counted
  // as drags on the sheet's top, so the content could not scroll.
  const lastH = useRef(SCREEN_H);
  useEffect(() => {
    const was = lastH.current;
    if (was === SCREEN_H) return;
    lastH.current = SCREEN_H;
    if (restY.current >= was || !visible) return;   // closed (it rested at the old bottom)
    const y = expandedRef.current ? Y_EXPANDED : Y_COLLAPSED;
    restY.current = y;
    translateY.setValue(y);
  }, [SCREEN_H, Y_EXPANDED, Y_COLLAPSED, visible, translateY]);

  // Box is always FULL_H. Only the padding changes on snap, so the list's
  // viewport height is constant and it never blanks out mid-drag.
  // Round 172: "when we slide it up to see more the bottom part is not rendered completely unless we
  // release". The padding that keeps a collapsed sheet's last rows scrollable is empty space, so
  // a drag up showed that space until the release. Now the padding goes as soon as a drag starts
  // upward: one re-layout, with the finger still near the old stop. It comes back when the sheet
  // settles collapsed again.
  const [tailOpen, setTailOpen] = useState(false);
  const tailOpenRef = useRef(false);
  const openTail = useRef(null);
  openTail.current = (on) => {
    if (tailOpenRef.current === on) return;
    tailOpenRef.current = on;
    setTailOpen(on);
  };
  const hiddenTail = expanded || tailOpen ? 0 : FULL_H - COLLAPSED_H;

  // ── Animation helpers ───────────────────────────────────────────────────
  const springTo = useCallback((y, vy = 0) => {
    restY.current = y;
    Animated.spring(translateY, {
      toValue: y,
      velocity: vy * 1000, // PanResponder gives px/ms, spring wants px/s
      ...SPRING,
    }).start();
  }, [translateY]);

  // Round 172: a sheet whose content changes its size while open (an action sheet showing "Share a
  // link") goes to its new stop. It stayed where it was: the panel's lower half was under the screen's
  // edge, with nothing to scroll it into view.
  const lastSnap = useRef(snapTo);
  useEffect(() => {
    if (lastSnap.current === snapTo) return;
    lastSnap.current = snapTo;
    if (!visible || !mountedRef.current || closingRef.current || expandedRef.current) return;
    springTo(Y_COLLAPSED);
  }, [snapTo, Y_COLLAPSED, visible, springTo]);

  // Settled collapsed after a drag (or a drag that changed nothing): the padding comes back once the
  // spring has stopped (the same 300 ms as a stage change), so the last rows stay reachable.
  const closeTailSoon = useCallback(() => {
    setTimeout(() => { if (!expandedRef.current) openTail.current(false); }, 300);
  }, []);

  const setStage = useCallback((isExpanded) => {
    if (expandedRef.current === isExpanded) return;
    expandedRef.current = isExpanded;
    // The re-layout (the content's bottom padding) waits until the sheet has stopped moving
    // (round 51): done mid-spring it re-measured the whole content and the sheet hitched.
    // (A timer, not InteractionManager: a looping animation anywhere — a pulse, a skeleton — would hold that forever.)
    setTimeout(() => { if (expandedRef.current === isExpanded) setExpanded(isExpanded); }, 300);
    onStageChange?.(isExpanded ? 'expanded' : 'collapsed');
  }, [onStageChange]);

  /**
   * Slide out, unmount, THEN run `done`. Order matters: unmounting before we
   * notify the parent means the parent's visible=false finds mountedRef
   * already false, so the lifecycle effect stays a no-op instead of starting
   * a second, invisible 240ms close that blocks the next open.
   */
  const watchdog = useRef(null);
  const closeCounted = useRef(false);   // this sheet is counted in sheetWindows while it closes

  const finishClose = useCallback((gen, done) => {
    clearTimeout(watchdog.current);
    if (genRef.current !== gen) return;        // superseded by a reopen
    if (!mountedRef.current) return;           // already finished
    mountedRef.current  = false;
    expandedRef.current = false;
    closingRef.current  = false;
    if (closeCounted.current) { closeCounted.current = false; sheetWindows.closeEnded(); }
    setMounted(false);
    setExpanded(false);
    openTail.current(false);
    done?.();
    onClosedRef.current?.();
  }, []);

  const animateClose = useCallback((vy = 0, done) => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (!closeCounted.current) { closeCounted.current = true; sheetWindows.closeStarted(); }

    const gen = ++genRef.current;
    restY.current = Y_CLOSED;
    const duration = vy > 1.2 ? 150 : 240;

    clearTimeout(watchdog.current);
    watchdog.current = setTimeout(() => finishClose(gen, done), duration + 250);

    Animated.timing(translateY, {
      toValue: Y_CLOSED,
      duration,
      easing: Easing.bezier(0.32, 0.72, 0, 1),
      useNativeDriver: true,
    }).start(() => finishClose(gen, done));   // interrupted or not, a close finishes
  }, [Y_CLOSED, translateY, finishClose]);

  /** Unmount now, no animation. For blur: nobody is looking. */
  const closeNow = useCallback((done) => {
    translateY.stopAnimation();
    closingRef.current = true;
    const gen = ++genRef.current;
    finishClose(gen, done);
  }, [translateY, finishClose]);

  useEffect(() => () => {
    clearTimeout(watchdog.current);
    if (closeCounted.current) { closeCounted.current = false; sheetWindows.closeEnded(); }
  }, []);

const kbWait = useRef(null);
useLayoutEffect(() => {
  if (kbWait.current) { kbWait.current(); kbWait.current = null; }
  // The keyboard goes FIRST (round 58): a Modal opened over an open keyboard
  // takes the keyboard's "hidden" to its own window — the app's window stayed
  // shrunk (a black strip under the rooms list, a composer floating high over
  // no keyboard). The sheet waits for the keyboard to be gone (≤ 280 ms).
  if (visible && !inline && !avoidKeyboard && Keyboard.isVisible()) {
    let done = false;
    const go = () => {
      if (done) return;
      done = true; sub.remove(); clearTimeout(timer); kbWait.current = null;
      openNow();
    };
    const sub = Keyboard.addListener('keyboardDidHide', go);
    const timer = setTimeout(go, 280);
    kbWait.current = () => { done = true; sub.remove(); clearTimeout(timer); };
    Keyboard.dismiss();
    return;
  }
  openNow();
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [visible]);

function openNow() {
  if (visible) {
    mountedRef.current = true;
    setMounted(true);
    // Position and start in the same commit. The old path was
    // setMounted → render → passive effect → setValue → spring, which is two
    // wasted frames before the sheet moves.
    genRef.current++;
    closingRef.current = false;
    if (closeCounted.current) { closeCounted.current = false; sheetWindows.closeEnded(); }   // reopened mid-close
    expandedRef.current = false;
    translateY.setValue(Y_CLOSED);
    springTo(Y_COLLAPSED);
  } else if (mountedRef.current) {
    animateClose(0);
  }
}

useEffect(() => {
  if (!mounted) { setContentReady(false); return undefined; }
  if (eager) { setContentReady(true); return undefined; }
  // Two frames: one for the sheet's first paint, one for the spring to get
  // going. Then the heavy subtree lands while nothing is animating on JS.
  let r1, r2, task;
  r1 = requestAnimationFrame(() => {
    r2 = requestAnimationFrame(() => {
      task = afterInteractions(() => setContentReady(true));
    });
  });
  // Never wait forever: an endless animation elsewhere counts as a running
  // "interaction" and would keep this content from ever appearing (the
  // landing language sheet did exactly that).
  const cap = setTimeout(() => setContentReady(true), 300);
  return () => {
    clearTimeout(cap);
    cancelAnimationFrame(r1); cancelAnimationFrame(r2); task?.cancel?.();
  };
}, [mounted]);

  // Backdrop press / close button / hardware back: animate first, tell the
  // parent afterwards, so its re-render doesn't land on top of the animation.
  const requestClose = useCallback(() => {
    animateClose(0, () => onClose?.());
  }, [animateClose, onClose]);
  // Round 162: Esc closes the sheet (web and desktop), like Back on Android.
  useEffect(() => (visible ? onShortcut('escape', requestClose) : undefined), [visible, requestClose]);

  // Close when the screen LOSES focus while the sheet is open (you navigated
  // away) — only on that transition. The old rule ("not focused → close")
  // also fired when the screen was never reported focused (the landing
  // page), closing every sheet the instant it mounted; and with onClose in
  // the deps it re-ran on every render.
  // The keyboard: a sheet with a text field (New folder, Rename…) was
  // covered by it — a Modal isn't resized on Android. Follow its height.
  const kbLift = useRef(new Animated.Value(0)).current;
  const topInsetRef = useRef(0);
  topInsetRef.current = insets.top;
  // No listener on the sheet's position (round 50): on a native-driven value it sent every frame
  // of every drag and spring back to JavaScript — the lag while swiping. Its rest position is enough.
  useEffect(() => {
    // Only sheets that ask for it: the others stayed put but jumped up and
    // down whenever a keyboard opened anywhere under them.
    if (!avoidKeyboard) return undefined;
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(show, (e) => {
      // Never past the top of the screen (round 48: a half-open sheet lifted by the whole
      // keyboard went off the top) — only as far as there is room above it.
      const kb = e.endCoordinates?.height || 0;
      const room = Math.max(0, restY.current - (topInsetRef.current || 0) - 8);
      Animated.timing(kbLift, { toValue: -Math.min(kb, room), duration: e.duration || 180, useNativeDriver: true, isInteraction: false }).start();
    });
    const b = Keyboard.addListener(hide, (e) => {
      Animated.timing(kbLift, { toValue: 0, duration: e?.duration || 160, useNativeDriver: true, isInteraction: false }).start();
    });
    return () => { a.remove(); b.remove(); };
  }, [kbLift, avoidKeyboard]);

  const focused = useFocusedHere();
  const wasFocused = useRef(focused);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (focused) { wasFocused.current = true; return; }
    if (wasFocused.current && mountedRef.current) closeNow(() => onCloseRef.current?.());
    wasFocused.current = false;
  }, [focused, closeNow]);

  // ── Gestures ────────────────────────────────────────────────────────────
  const panConfig = useRef(null);
  const pan = useRef(
    PanResponder.create(panConfig.current = {
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,

      onPanResponderGrant: () => {
        translateY.stopAnimation();
        dragStart.current = restY.current;
      },

      onPanResponderMove: (_, g) => {
        const { Y_EXPANDED: minY, canExpand: exp } = geo.current;
        let y = dragStart.current + g.dy;
        if (y < minY) y = minY - (minY - y) * RUBBER; // resist above full screen
        translateY.setValue(y);
        if (exp && g.dy < -4 && !expandedRef.current) openTail.current(true);   // round 172
      },

      onPanResponderRelease: (_, g) => {
        const { Y_EXPANDED: minY, Y_COLLAPSED: midY, COLLAPSED_H: h, canExpand: exp } = geo.current;
        const y  = dragStart.current + g.dy;
        const vy = g.vy;

        // Stage 1 → stage 0: from full screen, always land on the default stop.
        if (expandedRef.current) {
          const goingDown = y > minY + (midY - minY) * 0.30 || vy > COLLAPSE_VEL;
          if (goingDown) { setStage(false); springTo(midY, vy); closeTailSoon(); }
          else springTo(minY, vy);
          return;
        }

        // Stage 0 → dismiss
        if (y - midY > h * DISMISS_RATIO || vy > DISMISS_VEL) {
          animateClose(vy, () => onClose?.());
          return;
        }
        // Stage 0 → expand
        if (exp && (midY - y > h * EXPAND_RATIO || vy < -COLLAPSE_VEL)) {
          setStage(true);
          springTo(minY, vy);
          return;
        }
        springTo(midY, vy);
        closeTailSoon();
      },

      onPanResponderTerminate: () => {
        springTo(restY.current);
        if (!expandedRef.current) closeTailSoon();
      },
    })
  ).current;

  // THE TOP OF THE CONTENT DRAGS TOO (round 40 H1): a sheet that draws its own
  // header inside its content (a title, a profile's banner) can be pulled by
  // it — a vertical move that STARTS in the top TOP_DRAG px of the sheet takes
  // the gesture (in the capture phase, so buttons there still get their taps).
  const touchY = useRef(0);
  const bodyPan = useRef(
    PanResponder.create({
      ...panConfig.current,
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: (e) => { touchY.current = e.nativeEvent.pageY - restY.current; return false; },
      onMoveShouldSetPanResponderCapture: (_, g) => touchY.current < TOP_DRAG && Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
    })
  ).current;

  // Asked to open fully (a field focused): to the expanded stop, like a drag up — for a phone's keyboard.
  // Round 133: the web and the desktop app have no keyboard coming up — the sheet stays as it is.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (!expandRequest || !mounted || !geo.current.canExpand || expandedRef.current) return;
    setStage(true);
    springTo(geo.current.Y_EXPANDED);
  }, [expandRequest]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ── Render ──────────────────────────────────────────────────────────────
  if (!mounted) return null;

  const backdropOpacity = translateY.interpolate({
    inputRange: [Y_COLLAPSED, Y_CLOSED],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  // One tree, two hosts: a Modal (default) or an overlay inside the screen
  // (`inline` — the landing page, where the Modal never appeared on some
  // devices). Dragging, snapping and the look are the same.
  const tree = (
      <View style={StyleSheet.absoluteFill}>
        <Animated.View
          pointerEvents="none"
          style={[s.backdrop, { opacity: backdropOpacity }]}
        />
        {dismissOnBackdrop && (
          <Pressable style={StyleSheet.absoluteFill} onPress={requestClose} />
        )}

        <Animated.View
          style={[
            s.sheet,
            {
              // Round 100: twice the screen — whatever lifts the sheet (a keyboard, a web
              // window shrinking under it) never shows a see-through gap below its bottom.
              height: SCREEN_H * 2,
              backgroundColor: bg,
              // Lifted by the keyboard's height while it is open.
              transform: [{ translateY: Animated.add(translateY, kbLift) }],
            },
          ]}
        >
          {/* Always FULL_H — the list measures once and stays measured */}
          <View style={{ height: FULL_H }}>
            {/* Entire header area drags the sheet */}
            <View {...pan.panHandlers}>
              {handleVisible && (
                <View style={s.handleArea}>
                  <View style={[s.handle, { backgroundColor: theme.colors.borderStrong }]} />
                </View>
              )}
              {header}
            </View>

            {/* hiddenTail keeps the last rows scrollable while collapsed */}
            {/* At least the system bar's height from app start (round 40 A2): over an
                immersive app the live inset is 0, but the bar comes back over a sheet. */}
            <View style={[s.body, { paddingBottom: Math.max(insets.bottom, initialWindowMetrics?.insets?.bottom || 0) + hiddenTail }]} {...bodyPan.panHandlers}>
              {contentReady || eager   /* eager: there from the very first frame (round 60) */
                ? (typeof children === 'function' ? children() : children)
                : (skeleton ?? null)}
            </View>
          </View>
        </Animated.View>
      </View>
  );
  if (inline) {
    return (
      <View style={[StyleSheet.absoluteFill, { zIndex: 60, elevation: 60 }]}>
        <BackHandlerBridge onBack={requestClose} />
        {tree}
      </View>
    );
  }
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={requestClose}
    >
      {/* A native Modal is a window of its own: gesture-handler gestures in it
          (the colour picker, sideways tabs) need their own root there, or they
          never receive a touch — the picker in your profile was frozen (round 43 S9). */}
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        {tree}
        {/* Pills over this sheet, not under it (round 43 U1) — inside the one root. */}
        <ModalNotify />
      </GestureHandlerRootView>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    overflow: 'hidden',
  },
  // A profile's picture covers it (round 43 S4 → 44 B2: no handle line over a header).
  handleArea: { alignItems: 'center', paddingTop: 10, paddingBottom: 4 },
  handle: { width: 40, height: 4.5, borderRadius: 3 },
  body: { flex: 1 },
});
