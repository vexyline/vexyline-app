/** The wallet's shared pieces (round 98, split out in round 99): the glass card, round actions, word grid. */
import React, { useEffect, useId, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, Animated } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Svg, { Defs, LinearGradient, Stop, Rect, RadialGradient } from 'react-native-svg';
import { middle } from '../../services/wallet/format';

import { useReduceMotion } from '../../ui/motion';
/** A frosted card: the surface, a soft light from the accent, a hairline of light on top. */
/**
 * `flow` (round 102): [top, bottom] strengths of a TOP-TO-BOTTOM light — cards stacked with
 * matching ends read as one gradient running down (the coin → your holdings → activity).
 */
export function Glass({ c, children, style, strong = false, tint, flow = null }) {
  // Each card its own gradient ids (on the web they are one document's).
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const a = tint || c.accent;
  return (
    <View style={[gl.card, { borderColor: c.border, backgroundColor: c.bgElevated }, style]}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          {flow ? (
            <LinearGradient id={`wg${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={a} stopOpacity={flow[0]} />
              <Stop offset="1" stopColor={a} stopOpacity={flow[1]} />
            </LinearGradient>
          ) : (
            <LinearGradient id={`wg${id}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={a} stopOpacity={strong ? 0.22 : 0.1} />
              <Stop offset="1" stopColor={c.llm || a} stopOpacity={strong ? 0.12 : 0.04} />
            </LinearGradient>
          )}
          <RadialGradient id={`wr${id}`} cx="15%" cy="0%" r="80%">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.1} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#wg${id})`} />
        <Rect x="0" y="0" width="100" height="100" fill={`url(#wr${id})`} />
      </Svg>
      <View style={[gl.sheen, { backgroundColor: 'rgba(255,255,255,0.10)' }]} />
      {children}
    </View>
  );
}

/**
 * One line of a long ID or address that always fits (round 102): cut in the middle to the width it
 * has — wider screens show more. Monospace by default (each character the same width).
 */
/**
 * Round 113 — "copy icon should be right on the right side of the address … with wide screen right now
 * the gap is enormous": `after` (an icon) sits right after the text, not at the far end of the row.
 */
export function MiddleText({ text, style, size = 12, mono = true, after = null, ...rest }) {
  const [w, setW] = React.useState(0);
  const per = size * (mono ? 0.62 : 0.56);
  const room = w - (after ? AFTER_W : 0);
  const n = w ? Math.max(9, Math.floor(room / per)) : 14;
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: after ? 6 : 0 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Text style={[{ fontSize: size, flexShrink: 1 }, mono && { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }, style]} numberOfLines={1} {...rest}>{middle(text, n)}</Text>
      {after}
    </View>
  );
}
const AFTER_W = 20;

export function RoundAction({ c, icon, label, onPress, disabled }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} style={({ pressed }) => [gl.action, (pressed || disabled) && { opacity: disabled ? 0.4 : 0.7 }]} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}>
      <View style={[gl.actionIcon, { backgroundColor: c.bgBase, borderColor: c.border }]}><Feather name={icon} size={18} color={c.textPrimary} /></View>
      <Text style={[gl.actionLabel, { color: c.textSecondary }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

export function WordGrid({ c, words }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {words.map((w, i) => (
        <View key={i} style={[gl.word, { backgroundColor: c.bgBase, borderColor: c.border }]}>
          <View style={[gl.wordN, { backgroundColor: c.accentMuted }]}><Text style={[gl.wordNTxt, { color: c.accent }]}>{i + 1}</Text></View>
          <Text style={{ fontSize: 13, color: c.textPrimary }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} selectable>{w}</Text>
        </View>
      ))}
    </View>
  );
}

export function Row2({ c, k, v, mono, strong }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
      <Text style={{ fontSize: 13, color: c.textSecondary }}>{k}</Text>
      <Text style={[{ fontSize: 14, color: c.textPrimary, fontWeight: strong ? '700' : '500', flexShrink: 1, textAlign: 'right' }, mono && ws.mono]} numberOfLines={1}>{v}</Text>
    </View>
  );
}

/** A row in a sheet's menu. */
export function MenuRow({ c, icon, label, value, onPress, danger, right }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [ws.menuRow, { borderColor: c.border, backgroundColor: c.bgElevated }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
      <Feather name={icon} size={16} color={danger ? c.danger : c.textPrimary} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, color: danger ? c.danger : c.textPrimary }} numberOfLines={1}>{label}</Text>
        {!!value && <Text style={{ fontSize: 12, color: c.textGhost, marginTop: 1 }} numberOfLines={1}>{value}</Text>}
      </View>
      {right !== undefined ? right : <Feather name="chevron-right" size={16} color={c.textGhost} />}
    </Pressable>
  );
}

/** A shimmering placeholder (round 99: the wallet draws at once, the numbers fill in). */
export function Skel({ c, style }) {
  const v = useRef(new Animated.Value(0.45)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (calm) { v.setValue(0.7); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 0.9, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(v, { toValue: 0.45, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, calm]);
  return <Animated.View style={[{ backgroundColor: c.border, borderRadius: 8, opacity: v }, style]} />;
}

export const gl = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  sheen: { position: 'absolute', top: 0, left: 16, right: 16, height: StyleSheet.hairlineWidth },
  action: { flex: 1, alignItems: 'center', gap: 6 },
  actionIcon: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 12, fontWeight: '500' },
  qrWrap: { padding: 10, borderRadius: 22, borderWidth: 1, backgroundColor: '#fff' },
  word: { flexBasis: '31%', flexGrow: 1, minWidth: 0, height: 38, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  wordN: { position: 'absolute', top: 3, left: 3, minWidth: 15, height: 15, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  wordNTxt: { fontSize: 9, fontWeight: '700', lineHeight: 11 },
});

export const ws = StyleSheet.create({
  fill: { flex: 1 },
  h1: { fontSize: 18, fontWeight: '700' },
  p: { fontSize: 14, lineHeight: 20 },
  small: { fontSize: 12, lineHeight: 17 },
  note: { fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 12 },
  section: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', paddingHorizontal: 16, paddingVertical: 10 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: 12, borderWidth: 1 },
  wide: { alignSelf: 'stretch', height: 46 },
  btnTxt: { fontSize: 14, fontWeight: '600' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 52, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  addrBox: { padding: 12, borderRadius: 12, borderWidth: 1 },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 12.5, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, minHeight: 48, borderRadius: 12, borderWidth: 1 },
  input: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: 10 },
  maxBtn: { paddingHorizontal: 8, height: 26, borderRadius: 13, borderWidth: 1, justifyContent: 'center' },
  wordsInput: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 90, fontSize: 15, textAlignVertical: 'top' },
});
