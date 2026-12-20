/**
 * A FIRST, EMPTY LIST THAT SAYS HELLO (round 139 — "something for WOW effects"): with no rooms yet, a
 * greeting softly turns through the languages Vexyline speaks — what the app is about, before a word of
 * explanation. One native-driver fade; with "reduce motion" it rests on your own language's hello.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text } from 'react-native';

import { useReduceMotion } from '../../ui/motion';
// Each in its own script, so the line shows the whole range: Latin, Cyrillic, Han, Arabic, Hebrew, kana.
export const HELLOS = [
  ['en', 'Hello'], ['es', 'Hola'], ['ru', 'Привет'], ['zh', '你好'], ['fr', 'Bonjour'], ['de', 'Hallo'],
  ['pl', 'Cześć'], ['ar', 'مرحبا'], ['fa', 'سلام'], ['he', 'שלום'], ['ja', 'こんにちは'],
];
export const HELLO_MS = 1800;

/** Your language's hello first, then the rest in order. Pure — tested. */
export function hellosFrom(lang) {
  const base = String(lang || 'en').toLowerCase().split(/[-_]/)[0];
  const i = Math.max(0, HELLOS.findIndex(([l]) => l === base));
  return [...HELLOS.slice(i), ...HELLOS.slice(0, i)];
}

export default function HelloCycle({ lang, style, paused = false }) {
  const reduce = useReduceMotion();
  const list = useRef(hellosFrom(lang)).current;
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    // Round 140: nothing turns while the list is not in view (another tab, a room over it).
    if (reduce || paused) return undefined;
    let alive = true;
    const timer = setInterval(() => {
      Animated.timing(fade, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true, isInteraction: false }).start(() => {
        if (!alive) return;
        setI(x => (x + 1) % list.length);
        Animated.timing(fade, { toValue: 1, duration: 340, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }).start();
      });
    }, HELLO_MS);
    return () => { alive = false; clearInterval(timer); fade.stopAnimation(); };
  }, [reduce, paused, fade, list.length]);
  const [l, word] = list[reduce ? 0 : i];
  return (
    <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}
      accessible accessibilityLabel={list[0][1]}>
      <Text style={style} lang={l} numberOfLines={1}>{word}</Text>
    </Animated.View>
  );
}
