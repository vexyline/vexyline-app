/**
 * Pinch to zoom (1–5×) toward the fingers, pan while zoomed (bounded),
 * double-tap to zoom to 2.5× at that point or back to 1×. Runs on the UI
 * thread (gesture-handler + Reanimated); Android's ScrollView can't zoom.
 */
import React, { memo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Skeleton from '../ui/Skeleton';
import { useLiveUri } from '../../ui/LiveImage';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, useAnimatedReaction, withTiming, Easing, runOnJS } from 'react-native-reanimated';

const MAX = 5;
// Settling is a short ease-out — no springs (they bounced: "wobble").
const SETTLE = { duration: 180, easing: Easing.out(Easing.cubic) };

/**
 * onZoomChange(zoomed): tell the parent (the viewer turns paging off while zoomed).
 * fullBleed: no rounded corners (full-screen viewer).
 */
function ZoomableImage({ uri, ratio = 1, height, backgroundColor = '#000', onZoomChange, fullBleed = false }) {
  // Round 132: the desktop app shows this device's files through a live address (the artifact screen was blank).
  const liveUri = useLiveUri(uri);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [loaded, setLoaded] = useState(false);
  const [shownUri, setShownUri] = useState(uri);
  if (shownUri !== uri) { setShownUri(uri); setLoaded(false); }
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const W = useSharedValue(0);
  const H = useSharedValue(0);

  // The image's drawn size inside the box ("contain").
  const fit = () => {
    'worklet';
    const boxRatio = W.value / Math.max(1, H.value);
    return ratio > boxRatio ? { w: W.value, h: W.value / ratio } : { w: H.value * ratio, h: H.value };
  };
  const clamp = (x, y, s) => {
    'worklet';
    const { w, h } = fit();
    const maxX = Math.max(0, (w * s - W.value) / 2);
    const maxY = Math.max(0, (h * s - H.value) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  };

  // Anchored at where the fingers STARTED; moving both fingers also pans.
  // Held within 1×…MAX while pinching, so nothing has to snap back.
  const fx0 = useSharedValue(0);
  const fy0 = useSharedValue(0);
  // The pinch owns the image while it runs; a pan that outlives it re-bases
  // (it used to resume from its own start: the jump after lifting a finger).
  const pinching = useSharedValue(false);
  const rebase = useSharedValue(false);
  const pinch = Gesture.Pinch()
    .onStart((e) => {
      pinching.value = true;
      savedScale.value = scale.value; savedX.value = tx.value; savedY.value = ty.value;
      fx0.value = e.focalX - W.value / 2;
      fy0.value = e.focalY - H.value / 2;
    })
    .onUpdate((e) => {
      // As a finger lifts, the focal point jumps to the other finger: ignore that update.
      if (e.numberOfPointers < 2) return;
      const s = Math.min(MAX, Math.max(1, savedScale.value * e.scale));
      const k = s / savedScale.value;
      const fx = e.focalX - W.value / 2;
      const fy = e.focalY - H.value / 2;
      const c = clamp(fx0.value - (fx0.value - savedX.value) * k + (fx - fx0.value),
        fy0.value - (fy0.value - savedY.value) * k + (fy - fy0.value), s);
      tx.value = c.x; ty.value = c.y;
      scale.value = s;
    })
    .onEnd(() => {
      pinching.value = false; rebase.value = true;
      if (scale.value <= 1.02) {
        scale.value = withTiming(1, SETTLE); tx.value = withTiming(0, SETTLE); ty.value = withTiming(0, SETTLE);
      }
    });

  // Pan only while zoomed: at 1× the page around it must still scroll.
  const pan = Gesture.Pan()
    .averageTouches(true)
    .manualActivation(true)
    .onTouchesMove((_e, state) => {
      if (scale.value > 1.01) state.activate(); else state.fail();
    })
    .onStart(() => { savedX.value = tx.value; savedY.value = ty.value; rebase.value = false; })
    .onUpdate((e) => {
      if (scale.value <= 1.01 || pinching.value) return;
      if (rebase.value) { rebase.value = false; savedX.value = tx.value - e.translationX; savedY.value = ty.value - e.translationY; }
      const c = clamp(savedX.value + e.translationX, savedY.value + e.translationY, scale.value);
      tx.value = c.x; ty.value = c.y;
    });

  const doubleTap = Gesture.Tap().numberOfTaps(2).onEnd((e) => {
    if (scale.value > 1.05) {
      scale.value = withTiming(1, SETTLE); tx.value = withTiming(0, SETTLE); ty.value = withTiming(0, SETTLE);
      return;
    }
    const s = 2.5;
    const fx = e.x - W.value / 2;
    const fy = e.y - H.value / 2;
    const c = clamp(-fx * (s - 1), -fy * (s - 1), s);
    const zoom = { duration: 220, easing: Easing.out(Easing.cubic) };
    scale.value = withTiming(s, zoom); tx.value = withTiming(c.x, zoom); ty.value = withTiming(c.y, zoom);
  });

  const gesture = Gesture.Simultaneous(pinch, pan, doubleTap);
  // Zoomed or not, reported once per change (not per frame).
  useAnimatedReaction(() => scale.value > 1.02, (zoomed, was) => {
    if (onZoomChange && zoomed !== was) runOnJS(onZoomChange)(zoomed);
  }, [onZoomChange]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <View
      style={[st.box, { height, backgroundColor }, fullBleed && { borderRadius: 0 }]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        W.value = w; H.value = h; setBox({ w, h });
      }}
    >
      <GestureDetector gesture={gesture}>
        <Animated.View style={StyleSheet.absoluteFill} collapsable={false}>
          {box.w > 0 && (
            <Animated.Image source={{ uri: liveUri || undefined }} style={[st.img, style]} resizeMode="contain" onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
          )}
        </Animated.View>
      </GestureDetector>
      {/* Until the picture is decoded (round 57): a skeleton at its own shape, not a black box. */}
      {!loaded && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, st.wait]}>
          {box.w > 0 && (() => {
            const w = Math.min(box.w, box.h * (ratio || 1));
            return <Skeleton.Block w={w} h={w / (ratio || 1)} r={10} />;
          })()}
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  box: { width: '100%', overflow: 'hidden', borderRadius: 14 },
  img: { width: '100%', height: '100%' },
  wait: { alignItems: 'center', justifyContent: 'center' },
});

export default memo(ZoomableImage);
