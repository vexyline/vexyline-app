/**
 * The audio waveform strip — the docked player's background and the audio
 * entry's transport share it, so both look like one family.
 *
 * Skia, on the UI thread:
 *  - PAUSED: the bars of the track (a stable shape from its id), recorded
 *    once into a picture; the played part is the same bars in the accent,
 *    clipped at the position (a shared value 0..1 — no React render while it
 *    moves). That fill IS the progress: there is no seek line.
 *  - PLAYING: a live spectrum like an old Winamp — every bar jumps with its
 *    own rhythm and a small cap falls slowly from its last peak. A frame
 *    callback that exists ONLY while playing (the child is mounted then)
 *    rebuilds one path per frame (30 fps is plenty; every other frame).
 *  - align 'bottom' grows the bars up from the bottom edge (the docked bar);
 *    'center' grows them both ways (the entry).
 * No blur, no shadows; nothing runs when paused.
 */
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Group, Picture, Path, LinearGradient, createPicture, Skia, vec } from '@shopify/react-native-skia';
import { withSkia } from '../../ui/skiaGate';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

const STEP = 5;      // px per bar (bar + gap)
const BAR = 2.6;
const CAP = 1.6;     // the falling peak cap

/** A stable, natural-looking envelope from a string (no audio decoding needed). */
export function waveHeights(seed, n) {
  let h = 2166136261;
  for (let i = 0; i < String(seed).length; i++) { h ^= String(seed).charCodeAt(i); h = Math.imul(h, 16777619); }
  let x = (h >>> 0) || 1;
  const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; };
  const raw = Array.from({ length: n }, () => rnd());
  // Smooth (speech-like phrases), then a slow swell across the track.
  return raw.map((_, i) => {
    let s = 0; let c = 0;
    for (let k = -2; k <= 2; k++) { const v = raw[i + k]; if (v != null) { s += v * (3 - Math.abs(k)); c += 3 - Math.abs(k); } }
    const swell = 0.75 + 0.25 * Math.sin((i / Math.max(1, n)) * Math.PI * 3 + (h % 7));
    return Math.min(1, Math.max(0.12, (s / c) * swell * 1.25));
  });
}

/** Where a bar of height hh sits: from the bottom edge, or centred. */
function barTop(height, hh, bottom) {
  'worklet';
  return bottom ? height - hh - 1 : (height - hh) / 2;
}

function barsPath(heights, height, bottom) {
  const p = Skia.Path.Make();
  heights.forEach((v, i) => {
    const hh = Math.max(2, v * height);
    p.addRRect(Skia.RRectXY(Skia.XYWHRect(i * STEP + 1, barTop(height, hh, bottom), BAR, hh), BAR / 2, BAR / 2));
  });
  return p;
}

/**
 * The spectrum, frame by frame. Pure (a worklet): levels/peaks in, the next
 * ones and the path out. Exported for the tests.
 *  level  each bar eases toward a target made of a few sines at the bar's own
 *         speeds (low bars slower, high bars faster), shaped by the track's
 *         envelope so the strip still looks like THIS recording
 *  peak   jumps up with the level, then falls slowly (the Winamp cap)
 */
export function spectrumStep(levels, peaks, heights, t, dt, on = 1) {
  'worklet';
  const n = heights.length;
  const nl = new Array(n); const np = new Array(n);
  for (let i = 0; i < n; i++) {
    if (!on) {
      // Paused: every bar eases back to the track's calm shape; caps sink onto it.
      const prev0 = levels[i] || 0;
      const lv0 = prev0 + (heights[i] - prev0) * Math.min(1, dt * 9);
      nl[i] = lv0;
      np[i] = Math.max(lv0, (peaks[i] || 0) - dt * 1.6);
      continue;
    }
    const f = i / Math.max(1, n - 1);
    const a = Math.sin(t * (3.1 + f * 4.0) + i * 1.7);
    const b = Math.sin(t * (7.3 + f * 6.0) + i * 0.6);
    const c = Math.sin(t * 1.3 + i * 0.25);
    const beat = Math.max(0, Math.sin(t * 5.2)) ** 6;      // a pulse every ~1.2 s
    let target = 0.18 + 0.32 * Math.abs(a) + 0.22 * Math.abs(b) + 0.14 * (c * 0.5 + 0.5) + 0.22 * beat * (1 - f * 0.6);
    target = Math.min(1, target * (0.55 + 0.6 * heights[i]));
    const prev = levels[i] || 0;
    // Quick to rise, slower to fall: reads as sound, not as noise.
    const k = target > prev ? Math.min(1, dt * 22) : Math.min(1, dt * 7);
    const lv = prev + (target - prev) * k;
    nl[i] = lv;
    const pk = peaks[i] || 0;
    np[i] = lv >= pk ? lv : Math.max(lv, pk - dt * 0.55);
  }
  return { levels: nl, peaks: np };
}

/** Mounted while playing (and a moment after, to settle): its frame callback is the only clock. */
const LiveBars = memo(function LiveBars({ heights, width, height, clip, tint, tintEnd, base, bottom, maxBar, on }) {
  const n = heights.length;
  const empty = useMemo(() => Skia.Path.Make(), []);
  const bars = useSharedValue(empty);
  const caps = useSharedValue(empty);
  const levels = useSharedValue(heights.slice());   // starts from the calm shape: no jump
  const peaks = useSharedValue(heights.slice());
  const tick = useSharedValue(0);
  useFrameCallback((f) => {
    'worklet';
    tick.value += 1;
    if (tick.value % 2) return;                               // ~30 fps is plenty
    const t = (f.timeSinceFirstFrame || 0) / 1000;
    const dt = Math.min(0.1, Math.max(0.008, (f.timeSincePreviousFrame || 16) / 1000 * 2));
    const next = spectrumStep(levels.value, peaks.value, heights, t, dt, on.value);
    levels.value = next.levels;
    peaks.value = next.peaks;
    const p = Skia.Path.Make();
    const c = Skia.Path.Make();
    const top = height * maxBar;
    for (let i = 0; i < n; i++) {
      const hh = Math.max(2, next.levels[i] * top);
      p.addRRect(Skia.RRectXY(Skia.XYWHRect(i * STEP + 1, barTop(height, hh, bottom), BAR, hh), BAR / 2, BAR / 2));
      if (bottom) {
        const py = height - 1 - Math.max(2, next.peaks[i] * top) - CAP - 1.2;
        c.addRect(Skia.XYWHRect(i * STEP + 1, Math.max(0, py), BAR, CAP));
      }
    }
    bars.value = p;
    caps.value = c;
  });
  return (
    <>
      <Path path={bars} color={base} />
      {bottom && <Path path={caps} color={base} />}
      <Group clip={clip}>
        <Path path={bars}>
          <LinearGradient start={vec(0, 0)} end={vec(width, 0)} colors={[tint, tintEnd || tint]} />
        </Path>
        {bottom && <Path path={caps} color={tintEnd || tint} />}
      </Group>
    </>
  );
});

function WaveStrip({ seed, width, height, progress, playing, tint, tintEnd, base, maxBar = 0.62, align = 'center' }) {
  const n = Math.max(1, Math.floor(width / STEP));
  const bottom = align === 'bottom';
  const heights = useMemo(() => waveHeights(seed || 'audio', n), [seed, n]);
  const scaled = useMemo(() => heights.map(v => v * maxBar), [heights, maxBar]);
  const path = useMemo(() => barsPath(scaled, height, bottom), [scaled, height, bottom]);
  const basePic = useMemo(() => createPicture((cv) => {
    const p = Skia.Paint(); p.setAntiAlias(true); p.setColor(Skia.Color(base));
    cv.drawPath(path, p);
  }, Skia.XYWHRect(0, 0, width, height)), [path, base, width, height]);

  const clip = useDerivedValue(() => Skia.XYWHRect(0, 0, Math.max(0, Math.min(1, progress.value)) * width, height));

  // Pausing: the bars keep running a moment longer, easing into the calm
  // shape, and only then is the static picture back (it snapped before).
  const on = useSharedValue(playing ? 1 : 0);
  const [settling, setSettling] = useState(false);
  const wasPlaying = useRef(playing);
  useEffect(() => {
    on.value = playing ? 1 : 0;
    if (wasPlaying.current && !playing) {
      setSettling(true);
      const id = setTimeout(() => setSettling(false), 900);
      wasPlaying.current = playing;
      return () => clearTimeout(id);
    }
    wasPlaying.current = playing;
    if (playing) setSettling(false);
    return undefined;
  }, [playing, on]);

  return (
    <Canvas style={{ ...StyleSheet.absoluteFillObject, width, height }} pointerEvents="none">
      {playing || settling ? (
        <LiveBars heights={heights} width={width} height={height} clip={clip} tint={tint} tintEnd={tintEnd}
          base={base} bottom={bottom} maxBar={maxBar} on={on} />
      ) : (
        <>
          <Picture picture={basePic} />
          <Group clip={clip}>
            <Path path={path}>
              <LinearGradient start={vec(0, 0)} end={vec(width, 0)} colors={[tint, tintEnd || tint]} />
            </Path>
          </Group>
        </>
      )}
    </Canvas>
  );
}

// Round 143: on the web drawn once CanvasKit is in (ui/skiaGate) — its place kept until then.
export default memo(withSkia(WaveStrip, ({ width, height }) => <View style={{ ...StyleSheet.absoluteFillObject, width, height }} pointerEvents="none" />));
