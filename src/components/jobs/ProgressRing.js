import React, { memo, useEffect, useRef } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Feather from '@expo/vector-icons/Feather';

/** Determinate arc when progress is known; otherwise a spinning quarter arc. */
/**
 * active: the job is running. Only then does an unknown progress spin — a
 * failed or cancelled job (progress unknown too) used to spin forever, one
 * endless animation per finished job in the list.
 */
export default memo(function ProgressRing({ size = 28, stroke = 2.5, progress, color, track, icon, done, active = true }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const indeterminate = progress == null && !done && active;
  const p = done ? 1 : indeterminate ? 0.25 : progress == null ? 0 : Math.max(0.02, Math.min(1, progress));

  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!indeterminate) return undefined;
    const loop = Animated.loop(   // Endless loops are not "interactions" (they'd stall InteractionManager)
      Animated.timing(spin, {
      toValue: 1, duration: 1100, easing: Easing.linear, isInteraction: false, useNativeDriver: true,
    }));
    loop.start();
    return () => loop.stop();
  }, [indeterminate, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[StyleSheet.absoluteFill, indeterminate && { transform: [{ rotate }] }]}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2} cy={size / 2} r={r}
            stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
            strokeDasharray={`${C} ${C}`} strokeDashoffset={C * (1 - p)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
      </Animated.View>
      <Feather name={done ? 'check' : icon} size={Math.round(size * 0.42)} color={color} />
    </View>
  );
});
