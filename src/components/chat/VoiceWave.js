/**
 * The recording wave in the mic button (and voice mode): Skia, on the UI
 * thread, driven by the microphone's real level (services/speech/micLevel)
 * — louder speech, taller bars, each bar with its own rhythm, easing up fast
 * and down slowly. When the recogniser sends no levels it breathes gently by
 * itself. Mounted only while recording, so its frame callback stops with it.
 */
import React, { memo, useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { withSkia } from '../../ui/skiaGate';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { micLevel, micLevelAt } from '../../services/speech/micLevel';

const N = 7;

function VoiceWave({ width = 34, height = 24, color }) {
  const empty = useMemo(() => Skia.Path.Make(), []);
  const path = useSharedValue(empty);
  const lv = useSharedValue(new Array(N).fill(0.2));
  const level = micLevel;
  const at = micLevelAt;
  useFrameCallback((f) => {
    'worklet';
    const t = (f.timeSinceFirstFrame || 0) / 1000;
    const dt = Math.min(0.05, Math.max(0.008, (f.timeSincePreviousFrame || 16) / 1000));
    const fresh = Date.now() - at.value < 400;
    const base = fresh ? level.value : 0.25 + 0.12 * Math.sin(t * 2.4);
    const prev = lv.value;
    const next = new Array(N);
    const p = Skia.Path.Make();
    const step = width / N;
    const bw = Math.max(2, step * 0.55);
    for (let i = 0; i < N; i++) {
      const mid = 1 - Math.abs(i - (N - 1) / 2) / ((N - 1) / 2 + 0.6);   // taller in the middle
      const wob = 0.65 + 0.35 * Math.abs(Math.sin(t * (5 + i * 1.3) + i * 1.9));
      const target = Math.max(0.12, Math.min(1, base * (0.55 + 0.6 * mid) * wob * 1.5));
      const k = target > prev[i] ? Math.min(1, dt * 26) : Math.min(1, dt * 9);
      const v = prev[i] + (target - prev[i]) * k;
      next[i] = v;
      const h = Math.max(3, v * height);
      p.addRRect(Skia.RRectXY(Skia.XYWHRect(i * step + (step - bw) / 2, (height - h) / 2, bw, h), bw / 2, bw / 2));
    }
    lv.value = next;
    path.value = p;
  });
  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      <Path path={path} color={color} />
    </Canvas>
  );
}

// Round 143: on the web drawn once CanvasKit is in (ui/skiaGate) — its place kept until then.
export default memo(withSkia(VoiceWave, ({ width = 34, height = 24 }) => <View style={{ width, height }} />));
