/**
 * The logo, animated, for loading: the two halves of the V rise into place
 * one after the other, the sweep draws across them, then the whole mark
 * breathes gently until loading ends. Three layered SVGs animated as views
 * (opacity/transform on the UI thread, Reanimated) — no per-frame path work.
 */
import { t as tx } from '../../i18n';
import React, { memo, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withDelay, withRepeat, withSequence, Easing,
} from 'react-native-reanimated';
import { VIEWBOX, MARK, ACCENT, logoColors } from './logoPaths';

const Layer = ({ size, children, grad }) => (
  <Svg width={size} height={size} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
    {!!grad && (
      <Defs>
        <LinearGradient id="g" x1="0" y1="0" x2={grad.diag ? '1' : '0'} y2="1">
          <Stop offset="0" stopColor={grad.from} /><Stop offset="1" stopColor={grad.to} />
        </LinearGradient>
      </Defs>
    )}
    {children}
  </Svg>
);

function LogoLoader({ size = 96, theme, colors }) {
  const col = colors || logoColors(theme);
  const left = useSharedValue(0);
  const right = useSharedValue(0);
  const sweep = useSharedValue(0);
  const breath = useSharedValue(1);

  useEffect(() => {
    const ease = Easing.out(Easing.cubic);
    left.value = withTiming(1, { duration: 420, easing: ease });
    right.value = withDelay(160, withTiming(1, { duration: 420, easing: ease }));
    sweep.value = withDelay(420, withTiming(1, { duration: 520, easing: Easing.inOut(Easing.cubic) }));
    breath.value = withDelay(1000, withRepeat(withSequence(
      withTiming(1.06, { duration: 900, easing: Easing.inOut(Easing.sin) }),
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }),
    ), -1, false));
  }, [left, right, sweep, breath]);

  const leftStyle = useAnimatedStyle(() => ({ opacity: left.value, transform: [{ translateY: (1 - left.value) * size * 0.12 }] }));
  const rightStyle = useAnimatedStyle(() => ({ opacity: right.value, transform: [{ translateY: (1 - right.value) * size * 0.12 }] }));
  // The sweep "draws" in from the top-left corner.
  const sweepStyle = useAnimatedStyle(() => ({
    opacity: sweep.value,
    transform: [{ translateX: -(1 - sweep.value) * size * 0.25 }, { translateY: -(1 - sweep.value) * size * 0.25 }, { scale: 0.7 + 0.3 * sweep.value }],
  }));
  const whole = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));

  return (
    <Animated.View style={[{ width: size, height: size }, whole]} accessibilityRole="progressbar" accessibilityLabel={tx('common.ui.logoLoader.loading', 'Loading')}>
      <Animated.View style={[StyleSheet.absoluteFill, rightStyle]}>
        <Layer size={size} grad={col.gradient && { from: col.gradient.mark[0], to: col.gradient.mark[1] }}><Path d={MARK[0]} fill={col.gradient ? 'url(#g)' : col.mark} /></Layer>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, leftStyle]}>
        <Layer size={size} grad={col.gradient && { from: col.gradient.mark[0], to: col.gradient.mark[1] }}><Path d={MARK[1]} fill={col.gradient ? 'url(#g)' : col.mark} /></Layer>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, sweepStyle]}>
        <Layer size={size} grad={col.gradient && { from: col.gradient.accent[0], to: col.gradient.accent[1], diag: true }}><Path d={ACCENT} fill={col.gradient ? 'url(#g)' : col.accent} /></Layer>
      </Animated.View>
      <View style={{ width: size, height: size }} />
    </Animated.View>
  );
}

export default memo(LogoLoader);
