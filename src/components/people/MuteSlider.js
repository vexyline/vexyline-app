/**
 * "Mute for…" (round 36 S6): one line, stops that are NOT evenly spaced in
 * time (15 min … 1 day … 1 month … forever — features/people/peoplePrefs
 * MUTE_STEPS). Drag or tap; the stop is applied when the finger lifts. As
 * time passes the thumb moves back toward the start (the parent passes the
 * current remaining time's stop).
 */
import React, { useMemo, useRef, useState, useEffect } from 'react';
import { View, Text, PanResponder, StyleSheet } from 'react-native';
import { MUTE_STEPS, muteLabel } from '../../features/people/peoplePrefs';

export default function MuteSlider({ index, onPick, c, disabled = false }) {
  const [w, setW] = useState(0);
  const [drag, setDrag] = useState(null);   // a stop while dragging
  const n = MUTE_STEPS.length;
  const shown = drag ?? index;
  const at = (x) => Math.max(0, Math.min(n - 1, Math.round((x / Math.max(1, w)) * (n - 1))));
  const wRef = useRef(0); wRef.current = w;
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const last = useRef(index);
  useEffect(() => { last.current = index; }, [index]);
  // Where the finger went down + how far it moved (round 40 H3): locationX
  // alone jumps when the touch passes over another view, and a sheet that
  // took the gesture over dropped the pick — the thumb snapped back.
  const startX = useRef(0);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled,
    onMoveShouldSetPanResponder: () => !disabled,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => { startX.current = e.nativeEvent.locationX; const i = at(startX.current); last.current = i; setDrag(i); },
    onPanResponderMove: (_, g) => { const i = at(startX.current + g.dx); last.current = i; setDrag(i); },
    onPanResponderRelease: () => { const i = last.current; setDrag(null); pickRef.current?.(i); },
    onPanResponderTerminate: () => { const i = last.current; setDrag(null); pickRef.current?.(i); },
  }), [disabled, w]);   // eslint-disable-line react-hooks/exhaustive-deps
  const x = w ? (shown / (n - 1)) * w : 0;
  return (
    <View style={{ gap: 8, opacity: disabled ? 0.4 : 1 }}>
      <View onLayout={e => setW(e.nativeEvent.layout.width)} style={st.hit} {...pan.panHandlers}
        accessibilityRole="adjustable" accessibilityValue={{ text: muteLabel(MUTE_STEPS[shown]) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onPick(Math.max(0, Math.min(n - 1, shown + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}>
        <View style={[st.track, { backgroundColor: c.border }]} pointerEvents="none">
          <View style={[st.fill, { width: x, backgroundColor: c.accent }]} />
        </View>
        {MUTE_STEPS.map((_, i) => (
          <View key={i} pointerEvents="none" style={[st.tick, { left: w ? (i / (n - 1)) * w - 1 : 0, backgroundColor: i <= shown ? c.accent : c.textGhost }]} />
        ))}
        <View pointerEvents="none" style={[st.thumb, { left: x - 11, backgroundColor: c.bgBase, borderColor: c.accent }]} />
      </View>
      <View style={st.ends}>
        <Text style={{ fontSize: 11.5, color: c.textGhost }}>{muteLabel(MUTE_STEPS[0])}</Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: c.textPrimary }}>{muteLabel(MUTE_STEPS[shown])}</Text>
        <Text style={{ fontSize: 11.5, color: c.textGhost }}>∞</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  hit: { height: 36, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  tick: { position: 'absolute', top: 15, width: 2, height: 6, borderRadius: 1 },
  thumb: { position: 'absolute', top: 7, width: 22, height: 22, borderRadius: 11, borderWidth: 3 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
