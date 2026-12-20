/** "Mia is typing…" above the composer (round 36 B5). */
import React, { memo, useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet } from 'react-native';

import { useReduceMotion } from '../../ui/motion';
function Dots({ color }) {
  const v = useRef(new Animated.Value(0)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (calm) { v.setValue(0.5); return undefined; }   // round 139: one dot lit, still
    const loop = Animated.loop(Animated.timing(v, { toValue: 3, duration: 900, useNativeDriver: true, isInteraction: false }));
    loop.start();
    return () => loop.stop();
  }, [v, calm]);
  return (
    <View style={st.dots}>
      {[0, 1, 2].map(i => (
        <Animated.View key={i} style={[st.dot, { backgroundColor: color, opacity: v.interpolate({ inputRange: [i, i + 0.5, i + 1, 3], outputRange: [0.3, 1, 0.3, 0.3], extrapolate: 'clamp' }) }]} />
      ))}
    </View>
  );
}

function TypingLine({ names, theme, t }) {
  const c = theme.colors;
  const text = names.length === 1
    ? t('room.typing.one', '{{name}} is typing', { name: names[0] })
    : names.length === 2
      ? t('room.typing.two', '{{a}} and {{b}} are typing', { a: names[0], b: names[1] })
      : t('room.typing.many', '{{n}} people are typing', { n: names.length });
  return (
    <View style={st.row} accessibilityLiveRegion="polite">
      <Dots color={c.textGhost} />
      <Text style={{ fontSize: 12.5, color: c.textGhost }} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 3 },
  dots: { flexDirection: 'row', gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});

export default memo(TypingLine);
