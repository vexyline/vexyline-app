/**
 * A LIGHT RANDOM GLITCH (round 40 A5) — for the logo while the app loads.
 *
 * Every 1.4–3.6 s, at random, a burst of ~200 ms: the mark jitters sideways in
 * steps, two ghost copies split off in red and cyan, and it flickers once.
 * Between bursts nothing moves. Cheap: three shared values animated on the UI
 * thread, one JS timer per burst, no per-frame JS.
 *
 *   <Glitch renderGhost={(tint) => <Image … tintColor={tint} />}>{mark}</Glitch>
 *
 * Without renderGhost (an SVG mark), the ghosts are plain copies of the
 * children at a low opacity — still a split, just not coloured.
 */
import React, { memo, useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSequence, withTiming, cancelAnimation } from 'react-native-reanimated';

const STEP = { duration: 40 };
const rand = (a, b) => a + Math.random() * (b - a);

function Glitch({ children, renderGhost = null, strength = 6, active = true, style }) {
  const jit = useSharedValue(0);
  const split = useSharedValue(0);
  const flick = useSharedValue(1);
  const timer = useRef(null);
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const burst = () => {
      if (!alive) return;
      const s = strength;
      jit.value = withSequence(
        withTiming(rand(-s, s), STEP), withTiming(rand(-s, s), STEP), withTiming(rand(-s / 2, s / 2), STEP), withTiming(0, STEP),
      );
      split.value = withSequence(withTiming(rand(0.6, 1), STEP), withTiming(rand(0.2, 0.9), { duration: 80 }), withTiming(0, { duration: 90 }));
      flick.value = withSequence(withTiming(rand(0.55, 0.8), { duration: 30 }), withTiming(1, { duration: 60 }));
      timer.current = setTimeout(burst, rand(1400, 3600));
    };
    timer.current = setTimeout(burst, rand(500, 1400));
    return () => { alive = false; clearTimeout(timer.current); cancelAnimation(jit); cancelAnimation(split); cancelAnimation(flick); };
  }, [active, strength, jit, split, flick]);

  const base = useAnimatedStyle(() => ({ opacity: flick.value, transform: [{ translateX: jit.value }] }));
  const red = useAnimatedStyle(() => ({ opacity: split.value * 0.75, transform: [{ translateX: -split.value * strength - jit.value * 0.5 }, { translateY: split.value * 1.5 }] }));
  const cyan = useAnimatedStyle(() => ({ opacity: split.value * 0.75, transform: [{ translateX: split.value * strength + jit.value * 0.5 }, { translateY: -split.value * 1.5 }] }));

  return (
    <View style={style}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, red]}>{renderGhost ? renderGhost('#FF2D55') : children}</Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, cyan]}>{renderGhost ? renderGhost('#00E5FF') : children}</Animated.View>
      <Animated.View style={base}>{children}</Animated.View>
    </View>
  );
}

export default memo(Glitch);
