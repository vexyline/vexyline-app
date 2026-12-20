/**
 * A MOMENT WORTH A SMILE (round 139 — "something for WOW effects"): a short burst of confetti in the
 * theme's colours when something you made goes live — a project that just finished deploying, a
 * payment that went through. One shared value drives every piece on the UI thread (no JavaScript per
 * frame); 1.4 s, then gone. Never with "reduce motion"; at most once every few seconds.
 *
 *   celebrate({ x, y })   — from anywhere (x, y: where it bursts from, default the upper middle)
 *   <CelebrateHost />     — once, over everything (RootNavigator)
 */
import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, runOnJS } from 'react-native-reanimated';
import { useTheme } from '../../theme';
import { celebrate, celebration, onCelebration, celebrationDone, __resetCelebrate } from '../../ui/celebrate';

export { celebrate, __resetCelebrate };

import { useReduceMotion } from '../../ui/motion';
export const BURST_MS = 1400;
export const PIECES = 36;

/** The pieces' flight, fixed per burst (seeded): angle, speed, spin, size, colour. Pure — tested. */
export function pieces(seed, n = PIECES, colours = ['#7c6cff']) {
  let a = seed >>> 0 || 1;
  const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (rnd() - 0.5) * Math.PI * 0.95;   // upwards, fanned out
    const speed = 420 + rnd() * 520;                                  // px/s
    return {
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      spin: (rnd() - 0.5) * 1440, w: 6 + rnd() * 6, h: 9 + rnd() * 8,
      colour: colours[i % colours.length], round: rnd() < 0.3,
    };
  });
}

function Piece({ p, t, x0, y0 }) {
  const style = useAnimatedStyle(() => {
    const s = (t.value * BURST_MS) / 1000;                 // seconds
    const g = 1500;                                        // gravity, px/s²
    const drag = 1 - Math.min(0.55, s * 0.35);            // a little air
    return {
      opacity: t.value < 0.7 ? 1 : Math.max(0, 1 - (t.value - 0.7) / 0.3),
      transform: [
        { translateX: x0 + p.vx * s * drag },
        { translateY: y0 + p.vy * s * drag + 0.5 * g * s * s },
        { rotate: `${p.spin * s}deg` },
      ],
    };
  });
  return <Animated.View style={[st.piece, { width: p.w, height: p.round ? p.w : p.h, borderRadius: p.round ? p.w / 2 : 2, backgroundColor: p.colour }, style]} />;
}

function Burst({ burst }) {
  const { width, height } = useWindowDimensions();
  const theme = useTheme();
  const c = theme.colors;
  const t = useSharedValue(0);
  const colours = useMemo(() => [c.accent, c.success || '#30a46c', c.warning || '#f5a524', '#ff6fa0', '#5cc8ff', c.textPrimary].filter(Boolean), [c]);
  const list = useMemo(() => pieces(burst.id, PIECES, colours), [burst.id, colours]);
  const x0 = burst.x ?? width / 2;
  const y0 = burst.y ?? height * 0.38;
  useEffect(() => {
    t.value = withTiming(1, { duration: BURST_MS, easing: Easing.linear }, (fin) => { if (fin) runOnJS(celebrationDone)(burst.id); });
  }, [burst.id, t]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {list.map((p, i) => <Piece key={i} p={p} t={t} x0={x0} y0={y0} />)}
    </View>
  );
}

export default function CelebrateHost() {
  const burst = useSyncExternalStore(onCelebration, celebration);
  const reduce = useReduceMotion();
  if (!burst || reduce) return null;
  return <Burst key={burst.id} burst={burst} />;
}

const st = StyleSheet.create({
  piece: { position: 'absolute', left: 0, top: 0 },
});
