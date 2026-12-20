/**
 * Skeletons: the shape of what is coming, shown at once, instead of an empty
 * screen with a spinner. One pulse (opacity, on the native driver — it keeps
 * running while JS is busy loading), and a few shapes built on it.
 *
 *   <Skeleton.Block w h r />      any bar or box
 *   <Skeleton.Rows rows rowH />   list rows (title + subtitle); `avatar` (px) adds the
 *                                 round picture and a time at the right — a room card's shape
 *   <Skeleton.Found rows />       search results (round 96): picture, name, a line, a description
 *   <Skeleton.Graph />            node graph: dots joined by lines
 *   <Skeleton.Code lines />       numbered source lines
 */
import React, { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, View, StyleSheet } from 'react-native';
import { useTheme } from '../../theme';

import { useReduceMotion } from '../../ui/motion';
export function usePulse() {
  const v = useRef(new Animated.Value(0.55)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (calm) { v.setValue(0.8); return undefined; }   // round 139: still with reduce motion
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(v, { toValue: 0.55, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, calm]);
  return v;
}

const Pulse = memo(function Pulse({ children, style }) {
  const opacity = usePulse();
  return <Animated.View style={[style, { opacity }]} pointerEvents="none">{children}</Animated.View>;
});

const Block = memo(function Block({ w = '100%', h = 12, r = 6, style }) {
  const c = useTheme().colors;
  return <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: c.bgElevated }, style]} />;
});

const Rows = memo(function Rows({ rows = 6, rowH = 56, gap = 1, inset = 16, avatar = 0, avatarGap = 12, avatarRadius = null }) {
  return (
    <Pulse>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ height: rowH, marginBottom: gap, flexDirection: 'row', alignItems: 'center', gap: avatarGap, paddingHorizontal: inset }}>
          {avatar > 0 && <Block w={avatar} h={avatar} r={avatarRadius ?? avatar / 2} />}
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Block w={`${55 - (i % 3) * 9}%`} h={12} />
              {avatar > 0 && <Block w={30} h={9} r={4} style={{ opacity: 0.6 }} />}
            </View>
            <Block w={`${32 + (i % 2) * 10}%`} h={10} r={5} style={{ marginTop: 8, opacity: 0.6 }} />
          </View>
        </View>
      ))}
    </Pulse>
  );
});

/**
 * Round 96 — "loading skeletons the same size and layout as the found elements": a search result's
 * row — a 40 px picture (`radius` 12: a box; 20: round), a name, a line under it and, with `desc`, a
 * description — with the same paddings as the rows it stands for; `trailing` a pill at the right.
 */
const Found = memo(function Found({ rows = 4, radius = 12, desc = true, trailing = false }) {
  return (
    <Pulse>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 9 }}>
          <Block w={40} h={40} r={radius} />
          <View style={{ flex: 1, minWidth: 0, gap: 6, paddingVertical: 2 }}>
            <Block w={`${52 - (i % 3) * 8}%`} h={13} />
            <Block w={`${30 + (i % 2) * 12}%`} h={10} r={5} style={{ opacity: 0.7 }} />
            {desc && <Block w={`${68 - (i % 2) * 14}%`} h={10} r={5} style={{ opacity: 0.5 }} />}
          </View>
          {trailing ? <Block w={64} h={32} r={16} style={{ opacity: 0.6 }} /> : <Block w={10} h={14} r={3} style={{ opacity: 0.4 }} />}
        </View>
      ))}
    </Pulse>
  );
});

// A fixed, pleasant constellation (fractions of the box), not random: the
// placeholder must not jump between renders.
const DOTS = [[0.5, 0.45, 22], [0.28, 0.3, 14], [0.72, 0.28, 16], [0.2, 0.62, 12], [0.4, 0.72, 15], [0.66, 0.66, 13], [0.82, 0.5, 11], [0.55, 0.18, 10], [0.12, 0.42, 9], [0.86, 0.78, 9]];
const LINKS = [[0, 1], [0, 2], [0, 4], [0, 5], [1, 3], [1, 8], [2, 6], [2, 7], [5, 9], [4, 3], [5, 6]];

const Graph = memo(function Graph({ width, height }) {
  const c = useTheme().colors;
  const lines = useMemo(() => LINKS.map(([a, b]) => {
    const [x1, y1] = [DOTS[a][0] * width, DOTS[a][1] * height];
    const [x2, y2] = [DOTS[b][0] * width, DOTS[b][1] * height];
    const len = Math.hypot(x2 - x1, y2 - y1);
    return { left: (x1 + x2) / 2 - len / 2, top: (y1 + y2) / 2 - 1, width: len, angle: `${Math.atan2(y2 - y1, x2 - x1)}rad` };
  }), [width, height]);
  return (
    <Pulse style={{ width, height }}>
      {lines.map((l, i) => (
        <View key={`l${i}`} style={{ position: 'absolute', left: l.left, top: l.top, width: l.width, height: 2, borderRadius: 1, backgroundColor: c.border, transform: [{ rotate: l.angle }] }} />
      ))}
      {DOTS.map(([x, y, r], i) => (
        <View key={`d${i}`} style={{ position: 'absolute', left: x * width - r, top: y * height - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: c.bgElevated, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }} />
      ))}
    </Pulse>
  );
});

const Code = memo(function Code({ lines = 12 }) {
  return (
    <Pulse style={{ gap: 7 }}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <Block w={16} h={10} r={3} style={{ opacity: 0.5 }} />
          <Block w={`${[62, 80, 45, 70, 30, 88, 55][i % 7]}%`} h={10} r={3} style={{ marginLeft: (i % 4) * 10 }} />
        </View>
      ))}
    </Pulse>
  );
});

const Skeleton = { Block, Rows, Found, Graph, Code, Pulse };
export default Skeleton;
