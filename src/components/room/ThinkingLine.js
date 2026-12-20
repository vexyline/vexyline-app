/**
 * Who is thinking (round 85): the assistants working on a reply that has nothing to show yet — their
 * pictures, overlapping, and "Vexy is thinking" — above the composer, beside "… is typing".
 */
import React, { memo, useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FastImage from '../ui/FastImage';

import { useReduceMotion } from '../../ui/motion';
function Pulse({ children }) {
  const v = useRef(new Animated.Value(0.55)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (calm) { v.setValue(0.85); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true, isInteraction: false }),
      Animated.timing(v, { toValue: 0.55, duration: 700, useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, calm]);
  return <Animated.View style={{ opacity: v }}>{children}</Animated.View>;
}

function Face({ p, c }) {
  const color = p.color || c.llm || c.accent;
  return (
    <View style={[st.face, { backgroundColor: color, borderColor: c.bgBase }]}>
      {p.uri ? <FastImage source={{ uri: p.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : p.icon ? <Feather name={p.icon} size={10} color="#fff" />
          : <Text style={st.letter}>{String(p.name || '?').slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
}

function ThinkingLine({ people, theme, t }) {
  const c = theme.colors;
  if (!people?.length) return null;
  const names = people.map(p => p.name || t('room.thinking.someone', 'An assistant'));
  const text = names.length === 1 ? (people[0].activity ? `${names[0]} · ${people[0].activity}` : t('room.thinking.one', '{{name}} is thinking', { name: names[0] }))
    : names.length === 2 ? t('room.thinking.two', '{{a}} and {{b}} are thinking', { a: names[0], b: names[1] })
      : t('room.thinking.many', '{{n}} assistants are thinking', { n: names.length });
  return (
    <View style={st.row} accessibilityLiveRegion="polite" accessibilityLabel={text}>
      <Pulse>
        <View style={st.faces}>{people.slice(0, 4).map((p, i) => <View key={p.id} style={i ? { marginLeft: -6 } : null}><Face p={p} c={c} /></View>)}</View>
      </Pulse>
      <Text style={{ fontSize: 12.5, color: c.textGhost, flexShrink: 1 }} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 3 },
  faces: { flexDirection: 'row' },
  face: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letter: { color: '#fff', fontSize: 9, fontWeight: '800' },
});

export default memo(ThinkingLine);
