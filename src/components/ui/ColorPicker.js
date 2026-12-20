/**
 * THE colour picker (round 38 M6) — one for the image editor's pen and a
 * room's colour: a saturation × brightness square for the hue, and a hue bar.
 * Everything moves on the UI thread (Skia + Reanimated); `onPick(hex)` on
 * release. `onLive` (optional): a shared value that follows the colour live.
 */
import React, { useCallback, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { withSkia } from '../../ui/skiaGate';
import { Canvas, RoundedRect, Circle, LinearGradient, vec } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useDerivedValue, useAnimatedStyle, runOnJS } from 'react-native-reanimated';
import { hsvHex, hexHsv } from '../../features/notebook/drawColors';

const HUES = ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'];

/** A horizontal 0..1 slider on a SHARED VALUE; `onEnd(v)` once, on release. */
function TrackDrawn({ sv, onEnd, children, height = 28 }) {
  const Wd = useSharedValue(1);
  const pick = (x) => { 'worklet'; return Math.max(0, Math.min(1, x / Math.max(1, Wd.value))); };
  const g = Gesture.Pan().minDistance(0)
    .onBegin((e) => { sv.value = pick(e.x); })
    .onUpdate((e) => { sv.value = pick(e.x); })
    .onFinalize(() => { if (onEnd) runOnJS(onEnd)(sv.value); });
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: Math.max(0, Math.min(Wd.value - 22, sv.value * Wd.value - 11)) }] }));
  return (
    <GestureDetector gesture={g}>
      <View style={{ height, justifyContent: 'center' }} onLayout={(e) => { Wd.value = e.nativeEvent.layout.width; }}>
        {children}
        <Animated.View pointerEvents="none" style={[st.knob, { top: (height - 22) / 2 }, knob]} />
      </View>
    </GestureDetector>
  );
}

function ColorPicker({ initial = '#7B6EF6', width, height = 150, onLive = null, onPick, hint = null, hintColor = '#888' }) {
  const start = useMemo(() => hexHsv(initial), [initial]);
  const hue = useSharedValue(start.h / 360);
  const sat = useSharedValue(start.s);
  const val = useSharedValue(start.v);
  const hex = useDerivedValue(() => hsvHex(hue.value * 360, sat.value, val.value));
  useDerivedValue(() => { if (onLive) onLive.value = hex.value; });
  const pure = useDerivedValue(() => ['#ffffff', hsvHex(hue.value * 360, 1, 1)]);
  const knobX = useDerivedValue(() => sat.value * width);
  const knobY = useDerivedValue(() => (1 - val.value) * height);
  const done = useCallback(() => onPick?.(hsvHex(hue.value * 360, sat.value, val.value)), [onPick, hue, sat, val]);
  const sq = Gesture.Pan().minDistance(0)
    .onBegin((e) => { sat.value = Math.max(0, Math.min(1, e.x / width)); val.value = Math.max(0, Math.min(1, 1 - e.y / height)); })
    .onUpdate((e) => { sat.value = Math.max(0, Math.min(1, e.x / width)); val.value = Math.max(0, Math.min(1, 1 - e.y / height)); })
    .onFinalize(() => { runOnJS(done)(); });
  const preview = useAnimatedStyle(() => ({ backgroundColor: hex.value }));
  return (
    <View style={{ gap: 12 }}>
      <GestureDetector gesture={sq}>
        <View style={{ height }}>
          <Canvas style={{ width, height }} pointerEvents="none">
            <RoundedRect x={0} y={0} width={width} height={height} r={10}>
              <LinearGradient start={vec(0, 0)} end={vec(width, 0)} colors={pure} />
            </RoundedRect>
            <RoundedRect x={0} y={0} width={width} height={height} r={10}>
              <LinearGradient start={vec(0, 0)} end={vec(0, height)} colors={['rgba(0,0,0,0)', '#000000']} />
            </RoundedRect>
            <Circle cx={knobX} cy={knobY} r={9} color="#ffffff" style="stroke" strokeWidth={3} />
          </Canvas>
        </View>
      </GestureDetector>
      <Track sv={hue} onEnd={done} height={26}>
        <Canvas style={{ height: 14, width }} pointerEvents="none">
          <RoundedRect x={0} y={0} width={width} height={14} r={7}>
            <LinearGradient start={vec(0, 0)} end={vec(width, 0)} colors={HUES} />
          </RoundedRect>
        </Canvas>
      </Track>
      {!!hint && (
        <View style={st.previewRow}>
          <Animated.View style={[st.preview, preview]} />
          <Text style={{ color: hintColor, fontSize: 12 }}>{hint}</Text>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  knob: { position: 'absolute', left: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', borderWidth: 2, borderColor: 'rgba(0,0,0,0.35)' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  preview: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#fff' },
});

// Round 143: on the web drawn once CanvasKit is in (ui/skiaGate) — its place kept until then.
export const Track = withSkia(TrackDrawn, ({ height = 28 }) => <View style={{ height }} />);
export default withSkia(ColorPicker, ({ width, height = 150 }) => <View style={{ width, height: height + 40 }} />);
