/**
 * The launch screen: the SAME image as the native splash (same size, same
 * place, same black), so the hand-over has nothing to redraw — no Skia
 * canvas waiting for its surface (that was the black frame between the
 * splash, the lock screen and the app).
 *
 *   waiting   the mark breathes, very gently (one Reanimated value)
 *   ready     a quick grow-and-fade; the app (already mounted underneath)
 *             appears, then this unmounts
 *
 * Cheap on purpose: one Image, one opacity and one scale, both on the UI thread.
 */
import React, { memo, useEffect } from 'react';
import { StyleSheet, Image } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withSequence, withTiming, Easing, runOnJS, cancelAnimation } from 'react-native-reanimated';
import { NEUTRAL } from './logoPaths';
import Glitch from './Glitch';
import { t as tx } from '../../i18n';

// eslint-disable-next-line global-require
const MARK_PNG = require('../../../assets/icons/splash-mark.png');
const SIZE = 160;   // app.json → expo-splash-screen imageWidth: the same pixels

function BootScreen({ ready = false, onDone }) {
  const scale = useSharedValue(1);
  const fade = useSharedValue(1);
  useEffect(() => {
    if (!ready) {
      scale.value = withRepeat(withSequence(
        withTiming(1.035, { duration: 900, easing: Easing.inOut(Easing.sin) }),
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }),
      ), -1);
      return;
    }
    cancelAnimation(scale);
    scale.value = withTiming(1.1, { duration: 260, easing: Easing.out(Easing.cubic) });
    fade.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) }, (done) => { if (done && onDone) runOnJS(onDone)(); });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const markStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const wrapStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, st.wrap, { backgroundColor: NEUTRAL.background }, wrapStyle]} pointerEvents={ready ? 'none' : 'auto'}
      accessibilityRole="progressbar" accessibilityLabel={tx('common.ui.logoLoader.loading', 'Loading')}>
      <Animated.View style={markStyle}>
        {/* A light random glitch while it waits (round 40 A5) — none once ready. */}
        <Glitch active={!ready} strength={7} renderGhost={(tint) => <Image source={MARK_PNG} style={[st.mark, { tintColor: tint }]} fadeDuration={0} resizeMode="contain" />}>
          <Image source={MARK_PNG} style={st.mark} fadeDuration={0} resizeMode="contain" />
        </Glitch>
      </Animated.View>
    </Animated.View>
  );
}

export default memo(BootScreen);

const st = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  mark: { width: SIZE, height: SIZE },
});

