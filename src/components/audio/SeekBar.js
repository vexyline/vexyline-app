/**
 * The seek bar — on react-native-gesture-handler, like every other gesture in
 * the app. The old PanResponder version lost the touch to the screen's own
 * gesture-handler views (the scroll view, swipe-back): it got "terminate"
 * instead of "release", so no seek was ever sent. Coordinates are relative to
 * the bar (no window measuring). Tap anywhere to jump; drag to scrub.
 *
 * `pendingMillis` holds the seek target until the service reports a position
 * near it, so the fill never snaps backwards after release.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';

const clampMs = (ms, dur) => Math.max(0, Math.min(dur || 0, Math.round(ms || 0)));

/**
 * Over a waveform that IS the bar: gestures only, on the UI THREAD. The drag
 * moves `progress` (a shared value 0..1) directly — no React render per move
 * (scrubbing the audio entry lagged) — and seeks once, on release.
 */
function BareSeek({ progress, duration, onSeek, dragging = null }) {
  const W = useSharedValue(1);
  // While a finger is on the wave (holding or dragging), the PLAYER's position
  // updates must not move it — the caller reads `dragging` and holds off
  // (round 33 M1: a held finger made the wave jump back and forth).
  const own = useSharedValue(0);
  const held = dragging || own;
  const dur = useSharedValue(duration || 0);
  dur.value = duration || 0;
  const frac = (x) => { 'worklet'; return Math.max(0, Math.min(1, x / Math.max(1, W.value))); };
  const commit = useCallback((f) => { if (duration) onSeek?.(Math.round(f * duration)); }, [duration, onSeek]);
  const pan = Gesture.Pan().activeOffsetX([-3, 3]).failOffsetY([-14, 14])
    .onBegin(() => { held.value = 1; })
    .onStart((e) => { if (dur.value > 0) progress.value = frac(e.x); })
    .onUpdate((e) => { if (dur.value > 0) progress.value = frac(e.x); })
    .onEnd((e) => { if (dur.value > 0) { const f = frac(e.x); progress.value = f; runOnJS(commit)(f); } })
    .onFinalize(() => { held.value = 0; });
  // A press held still and released also seeks there (not only a quick tap).
  const tap = Gesture.Tap().maxDistance(10).maxDuration(10000)
    .onBegin((e) => { held.value = 1; if (dur.value > 0) progress.value = frac(e.x); })
    .onEnd((e) => { if (dur.value > 0) { const f = frac(e.x); progress.value = f; runOnJS(commit)(f); } })
    .onFinalize(() => { held.value = 0; });
  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
      <View style={StyleSheet.absoluteFill} collapsable={false}
        onLayout={(e) => { W.value = e.nativeEvent.layout.width || 1; }}
        accessibilityRole="adjustable" />
    </GestureDetector>
  );
}

export default function SeekBar(props) {
  if (props.bare && props.progress) return <BareSeek progress={props.progress} duration={props.duration} onSeek={props.onSeek} dragging={props.dragging} />;
  return <SeekBarClassic {...props} />;
}

function SeekBarClassic({
  position = 0, duration = 0, onSeek, onScrub, color, trackColor, tall,
  buffered = null,   // ms ready while audio is still being made; null = all
  bare = false,      // gestures only, nothing drawn — laid over a waveform that IS the bar
}) {
  const [width, setWidth] = useState(1);
  const [dragMillis, setDragMillis] = useState(null);
  const [pendingMillis, setPendingMillis] = useState(null);
  const pendingRef = useRef(null);
  const durRef = useRef(duration); durRef.current = duration;
  const wRef = useRef(width); wRef.current = width;

  // Drop the optimistic value once real positions catch up (or after 1.2 s).
  useEffect(() => {
    if (pendingRef.current == null) return undefined;
    if (Math.abs(position - pendingRef.current) < 400) { pendingRef.current = null; setPendingMillis(null); return undefined; }
    const id = setTimeout(() => { pendingRef.current = null; setPendingMillis(null); }, 1200);
    return () => clearTimeout(id);
  }, [position]);

  const at = useCallback((x) => clampMs((x / Math.max(1, wRef.current)) * durRef.current, durRef.current), []);
  const scrub = useCallback((x) => { const ms = at(x); setDragMillis(ms); onScrub?.(ms); }, [at, onScrub]);
  const commit = useCallback((x) => {
    const ms = at(x);
    setDragMillis(null);
    pendingRef.current = ms; setPendingMillis(ms);
    onSeek?.(ms);
  }, [at, onSeek]);
  const cancel = useCallback(() => setDragMillis(null), []);

  // Horizontal drags only: a vertical swipe still scrolls the screen.
  const pan = Gesture.Pan().activeOffsetX([-3, 3]).failOffsetY([-14, 14])
    .onStart(e => runOnJS(scrub)(e.x))
    .onUpdate(e => runOnJS(scrub)(e.x))
    .onEnd(e => runOnJS(commit)(e.x))
    .onFinalize((_e, ok) => { if (!ok) runOnJS(cancel)(); });
  const tap = Gesture.Tap().maxDistance(10).onEnd(e => runOnJS(commit)(e.x));
  const gesture = Gesture.Exclusive(pan, tap);

  const shown = dragMillis ?? pendingMillis ?? position;
  const pct = duration ? Math.min(1, Math.max(0, shown / duration)) : 0;
  return (
    <GestureDetector gesture={gesture}>
      <View
        onLayout={e => setWidth(e.nativeEvent.layout.width || 1)}
        collapsable={false}
        style={bare ? StyleSheet.absoluteFill : [s.hit, tall && s.hitTall]}
        accessibilityRole="adjustable"
        accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(shown) }}
      >
        {!bare && <View style={[s.track, { backgroundColor: trackColor }]}>
          {buffered != null && duration > 0 && (
            <View style={[s.fill, s.buffered, { width: `${Math.min(100, (buffered / duration) * 100)}%`, backgroundColor: color }]} />
          )}
          <View style={[s.fill, { width: `${pct * 100}%`, backgroundColor: color }]} />
        </View>}
        {tall && !bare && (
          <View style={[s.knob, { left: `${pct * 100}%`, backgroundColor: color, transform: [{ scale: dragMillis != null ? 1.3 : 1 }] }]} />
        )}
      </View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  hit: { paddingVertical: 8, justifyContent: 'center' },
  hitTall: { paddingVertical: 16 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  buffered: { position: 'absolute', left: 0, top: 0, opacity: 0.35 },
  knob: { position: 'absolute', width: 13, height: 13, borderRadius: 7, marginLeft: -6.5, alignSelf: 'center' },
});
