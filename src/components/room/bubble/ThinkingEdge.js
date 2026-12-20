/**
 * AN ASSISTANT AT WORK (round 139 — "something for WOW effects"): while it writes, runs a step or
 * translates, a glint of light runs down the coloured edge of its bubble — the reply is alive, not
 * stuck. One shared value on the UI thread; nothing at all with "reduce motion" or once it is done.
 */
import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '../../../ui/motion';
export const GLINT = 26;
export const GLINT_MS = 1300;

export default function ThinkingEdge({ on, edge = 2.5 }) {
  const reduce = useReduceMotion();
  const [h, setH] = useState(0);
  const t = useSharedValue(0);
  const live = !!on && !reduce;
  useEffect(() => {
    if (!live) { cancelAnimation(t); t.value = 0; return undefined; }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: GLINT_MS, easing: Easing.inOut(Easing.quad) }), -1, false);
    return () => cancelAnimation(t);
  }, [live, t]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -GLINT + t.value * (h + GLINT) }],
    opacity: 0.25 + 0.75 * Math.sin(Math.PI * t.value),
  }));
  if (!live) return null;
  return (
    <View pointerEvents="none" onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[st.lane, { left: -edge, width: edge }]}>
      <Animated.View style={[st.glint, style]} />
    </View>
  );
}

const st = StyleSheet.create({
  lane: { position: 'absolute', top: 6, bottom: 6, overflow: 'hidden', borderRadius: 2 },
  glint: { height: GLINT, width: '100%', borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.9)' },
});
