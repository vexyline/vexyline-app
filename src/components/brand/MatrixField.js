/**
 * The character rain — faint glyphs fading in and out behind a screen's
 * top (the landing page, About). Decoration only: ignores touches, and its
 * endless loops are not "interactions" (they must never stall
 * InteractionManager — see components/ui/BottomSheet).
 */
import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, Dimensions } from 'react-native';

import { useReduceMotion } from '../../ui/motion';
const { width: screenW, height: screenH } = Dimensions.get('window');
const CHARS = '01アイウエオABCDEF∆≈∫∑πλΩβ'.split('');
const NUM_CHARS = 28;

function MatrixField({ theme, height: areaH = null, count = NUM_CHARS }) {
  const height = areaH || screenH;
  const anims = useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;
  const positions = useRef(Array.from({ length: count }, () => ({
    x: Math.random() * screenW,
    y: Math.random() * height * 0.7,
    char: CHARS[Math.floor(Math.random() * CHARS.length)],
    delay: Math.random() * 3000,
    size: 10 + Math.random() * 8,
  }))).current;

  const calm = useReduceMotion();
  useEffect(() => {
    // Round 139: with reduce motion the letters rest, faint, where they are.
    if (calm) { anims.forEach(a => { a.stopAnimation(); a.setValue(0.35); }); return undefined; }
    anims.forEach((anim, i) => {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.delay(positions[i].delay),
          // isInteraction: false — a decoration that loops forever must not
          // count as an "interaction": that kept InteractionManager busy for
          // good, so the language sheet (which waits for it) never opened.
          Animated.timing(anim, { toValue: 1, duration: 500 + Math.random() * 400, useNativeDriver: true, isInteraction: false }),
          Animated.timing(anim, { toValue: 0, duration: 800, useNativeDriver: true, isInteraction: false }),
          Animated.delay(1500 + Math.random() * 2500),
        ])
      );
      loop.start();
    });
    return () => anims.forEach(a => a.stopAnimation());
  }, [calm]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    // Decoration only: hidden from screen readers (they read every drifting letter before the name).
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {positions.map((pos, i) => (
        <Animated.Text
          key={i}
          style={{
            position: 'absolute',
            left: pos.x,
            top: pos.y,
            opacity: anims[i].interpolate({ inputRange: [0, 1], outputRange: [0, 0.18] }),
            fontSize: pos.size,
            fontFamily: 'Courier',
            color: theme.colors.accent,
          }}
        >
          {pos.char}
        </Animated.Text>
      ))}
    </View>
  );
}

export default React.memo(MatrixField);
