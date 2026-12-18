/**
 * The controls around a running app — out of the app's way until wanted.
 *
 *   EdgePanel       a small tip on an edge; drag it in (or tap it) and a panel
 *                   slides out with its buttons (full screen, reload…). It
 *                   stays open while its buttons are used and slides back once
 *                   left alone for a few seconds (round 31 L14).
 *                   LONG-PRESS the tip and drag it: it moves to any edge and
 *                   any place along it, and stays there for this app (round 36
 *                   A2 — `dock` / `onDock`, kept in the app's settings).
 *
 * All movement on the UI thread (Reanimated + gesture handler).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

const EASE = { duration: 200 };
const PANEL_W = 56;
const AUTO_CLOSE_MS = 3500;
const TIP_LONG = 72;   // the tip's length along its edge
const TIP_SHORT = 18;  // and across it
const SIDE_INSET = 6;  // in from a side edge (the back-gesture strip)
export const DEFAULT_DOCK = { edge: 'right', at: 0.8 };
const EDGES = ['left', 'right', 'top', 'bottom'];

/** The nearest edge to a point, and where along it (0…1) — pure, tested. */
export function dockFor(x, y, w, h) {
  const d = { left: x, right: w - x, top: y, bottom: h - y };
  const edge = EDGES.reduce((a, b) => (d[b] < d[a] ? b : a), 'right');
  const along = edge === 'left' || edge === 'right' ? y / Math.max(1, h) : x / Math.max(1, w);
  return { edge, at: Math.max(0.08, Math.min(0.92, along)) };
}

export function EdgePanel({ buttons, c, bottom = 0, dock: dockProp = null, onDock = null }) {
  const [dock, setDock] = useState(dockProp || DEFAULT_DOCK);
  useEffect(() => { if (dockProp) setDock(dockProp); }, [dockProp?.edge, dockProp?.at]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [box, setBox] = useState({ w: 0, h: 0 });
  const x = useSharedValue(0);          // 0 closed … 1 open
  const start = useSharedValue(0);
  const timer = useRef(null);
  const close = useCallback(() => { x.value = withTiming(0, EASE); }, [x]);
  const arm = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(close, AUTO_CLOSE_MS); }, [close]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const vertical = dock.edge === 'left' || dock.edge === 'right';
  // Opening direction: from the right edge the panel comes in leftwards, etc.
  const sign = dock.edge === 'right' || dock.edge === 'bottom' ? -1 : 1;
  // Dragging the tip around (after a long press): its centre follows the finger.
  const dragging = useSharedValue(0);
  const dx = useSharedValue(0); const dy = useSharedValue(0);
  // Where on the tip the finger took it (round 41 L3): the tip keeps that
  // offset, instead of its centre jumping under the finger — and the place it
  // lands is the TIP's, not the finger's.
  const gx = useSharedValue(0); const gy = useSharedValue(0);
  const W = useSharedValue(0); const H = useSharedValue(0);
  useEffect(() => { W.value = box.w; H.value = box.h; }, [box, W, H]);
  // Letting go: the new place is set FIRST (the tip stays under the finger,
  // measured from it), then the tip glides into it — it used to glide back to
  // the old place and jump when the new one arrived (round 40 A3).
  const settling = useRef(false);
  const finishDrag = useCallback((px, py) => {
    // The same height the resting place is measured in (it was the whole box
    // here and box − bottom there: the tip landed lower than it was let go).
    const d = dockFor(px, py, box.w || 1, Math.max(1, box.h - bottom));
    settling.current = true;
    setDock({ ...d });
    onDock?.(d);
  }, [box, bottom, onDock]);
  const buzz = useCallback(() => {
    try { const H = require('expo-haptics'); H.impactAsync(H.ImpactFeedbackStyle.Light); } catch { /* no haptics */ }   // eslint-disable-line global-require
  }, []);

  // Where this view sits on screen (the drag works in screen coordinates).
  const originX = useSharedValue(0); const originY = useSharedValue(0);
  const wrapRef = useRef(null);
  const measure = useCallback(() => {
    wrapRef.current?.measureInWindow?.((ox, oy, w, h) => { originX.value = ox || 0; originY.value = oy || 0; if (w && h) setBox(b => (Math.abs(b.w - w) < 1 && Math.abs(b.h - h) < 1 ? b : { w, h })); });
  }, [originX, originY]);

  // The tip's resting centre for a dock.
  const centre = useMemo(() => {
    const w = box.w; const h = Math.max(0, box.h - bottom);
    switch (dock.edge) {
      // A little in from the side edges: the system's back gesture owns the
      // last pixels there, which made the right-hand tip hard to hold.
      case 'left': return { cx: TIP_SHORT / 2 + SIDE_INSET, cy: dock.at * h };
      case 'top': return { cx: dock.at * w, cy: TIP_SHORT / 2 };
      case 'bottom': return { cx: dock.at * w, cy: h - TIP_SHORT / 2 };
      default: return { cx: w - TIP_SHORT / 2 - SIDE_INSET, cy: dock.at * h };
    }
  }, [dock, box, bottom]);

  useEffect(() => {
    if (!settling.current) return;
    settling.current = false;
    dragging.value = withTiming(0, EASE);
  }, [centre]);   // eslint-disable-line react-hooks/exhaustive-deps

  // A bigger place to touch than the thin tip (round 40 A3), reaching INTO the
  // screen rather than off it (round 41 L3).
  const SLOP = dock.edge === 'right' ? { left: 30, right: 6, top: 14, bottom: 14 }
    : dock.edge === 'left' ? { left: 6, right: 30, top: 14, bottom: 14 }
      : dock.edge === 'top' ? { left: 14, right: 14, top: 6, bottom: 30 }
        : { left: 14, right: 14, top: 30, bottom: 6 };
  const gesture = useMemo(() => Gesture.Exclusive(
    // Long-press (a light buzz), then drag: move the tip to another edge / place —
    // open or closed (the panel fades while it moves).
    Gesture.Pan().activateAfterLongPress(260).hitSlop(SLOP)
      .onStart((e) => {
        gx.value = e.absoluteX - originX.value - centre.cx; gy.value = e.absoluteY - originY.value - centre.cy;
        dragging.value = 1; dx.value = e.absoluteX; dy.value = e.absoluteY; runOnJS(buzz)();
      })
      .onUpdate((e) => { dx.value = e.absoluteX; dy.value = e.absoluteY; })
      .onEnd((e) => { runOnJS(finishDrag)(e.absoluteX - originX.value - gx.value, e.absoluteY - originY.value - gy.value); })
      .onFinalize((_, ok) => { if (!ok && dragging.value === 1) dragging.value = withTiming(0, EASE); }),
    // A swipe inwards opens; outwards closes.
    Gesture.Pan().hitSlop(SLOP).activeOffsetX(vertical ? [-10, 10] : [-1000, 1000]).activeOffsetY(vertical ? [-1000, 1000] : [-10, 10])
      .onBegin(() => { start.value = x.value; })
      .onUpdate((e) => {
        const t = vertical ? e.translationX : e.translationY;
        x.value = Math.max(0, Math.min(1, start.value + (sign * t) / PANEL_W));
      })
      .onEnd((e) => {
        const v = sign * (vertical ? e.velocityX : e.velocityY);
        const to = v > 300 || (v > -300 && x.value > 0.5) ? 1 : 0;
        x.value = withTiming(to, EASE);
        if (to) runOnJS(arm)();
      }),
    Gesture.Tap().hitSlop(SLOP).maxDuration(250).onEnd(() => { const to = x.value > 0.5 ? 0 : 1; x.value = withTiming(to, EASE); if (to) runOnJS(arm)(); }),
  ), [x, start, arm, vertical, sign, dragging, dx, dy, finishDrag, buzz, centre, dock.edge]);   // eslint-disable-line react-hooks/exhaustive-deps

  const panelOff = PANEL_W + 8;
  const panel = useAnimatedStyle(() => {
    const off = (1 - x.value) * panelOff * -sign;
    return { opacity: x.value * (1 - dragging.value), transform: vertical ? [{ translateX: off }] : [{ translateY: off }] };
  });
  const tipStyle = useAnimatedStyle(() => {
    const free = dragging.value > 0.01;
    return {
      opacity: 1 - x.value * 0.6,
      transform: [
        { translateX: free ? (dx.value - originX.value - gx.value - centre.cx) * dragging.value : 0 },
        { translateY: free ? (dy.value - originY.value - gy.value - centre.cy) * dragging.value : 0 },
        { scale: 1 + dragging.value * 0.25 },
      ],
    };
  });

  // Layout: the tip and the panel next to it, on the chosen edge.
  const tipBox = vertical ? { width: TIP_SHORT, height: TIP_LONG } : { width: TIP_LONG, height: TIP_SHORT };
  const tipPos = { left: centre.cx - tipBox.width / 2, top: centre.cy - tipBox.height / 2 };
  const panelLen = buttons.length * 44 + 8;
  const panelPos = vertical
    ? { top: Math.max(4, Math.min((box.h - bottom) - panelLen - 4, centre.cy - panelLen / 2)), ...(dock.edge === 'right' ? { right: TIP_SHORT + 4 + SIDE_INSET } : { left: TIP_SHORT + 4 + SIDE_INSET }) }
    : { left: Math.max(4, Math.min(box.w - panelLen - 4, centre.cx - panelLen / 2)), ...(dock.edge === 'bottom' ? { top: (box.h - bottom) - TIP_SHORT - 4 - PANEL_W } : { top: TIP_SHORT + 4 }) };
  return (
    <View ref={wrapRef} onLayout={measure} pointerEvents="box-none" style={[StyleSheet.absoluteFill, { bottom: 0 }]}>
      {box.w > 0 && (<>
        <Animated.View pointerEvents="box-none" style={[st.panel, vertical ? st.panelV : st.panelH, { backgroundColor: c.bgElevated, borderColor: c.border }, panelPos, panel]}>
          {buttons.map(b => (
            <Pressable key={b.id} onPress={() => { b.onPress(); arm(); }} hitSlop={6} style={({ pressed }) => [st.btn, pressed && { backgroundColor: c.bgBase }]}
              accessibilityRole="button" accessibilityLabel={b.label}>
              <Feather name={b.icon} size={18} color={c.textPrimary} />
            </Pressable>
          ))}
        </Animated.View>
        <GestureDetector gesture={gesture}>
          <Animated.View style={[st.tipZone, tipBox, tipPos, tipStyle]} accessibilityRole="button" accessibilityLabel={buttons.map(b => b.label).join(', ')}
            accessibilityHint="Long-press and drag to move it to another edge">
            <View style={[vertical ? st.tipV : st.tipH, { backgroundColor: c.textGhost }]} />
          </Animated.View>
        </GestureDetector>
      </>)}
    </View>
  );
}

const st = StyleSheet.create({
  panel: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 4 },
  panelV: { flexDirection: 'column' },
  panelH: { flexDirection: 'row' },
  btn: { width: PANEL_W - 8, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  tipZone: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  tipV: { width: 4, height: 40, borderRadius: 2 },
  tipH: { width: 40, height: 4, borderRadius: 2 },
});
