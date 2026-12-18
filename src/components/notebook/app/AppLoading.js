/**
 * An app starting (round 40 A1): the whole area in the app's own colour, its
 * icon breathing in the middle, its name, and a thin bar sweeping under it —
 * neutral enough for any app (a game, a tool, a page), and the same place the
 * app's first frame appears in, so nothing jumps when it does.
 *
 * Native-driver animations only (opacity / transforms), no Skia, no layout
 * work per frame — cheap on low-end phones.
 */
import React, { memo, useEffect, useRef } from 'react';
import { View, Text, Animated, Easing, StyleSheet } from 'react-native';
import AppHero from './AppHero';
import { hexToRgba } from '../../../utils/colors';

const rgba = (hex, pct) => { try { return hexToRgba(hex, pct); } catch { return hex; } };
const BAR_W = 120;

function AppLoading({ artifact, theme, tr, color, status = null, progress = null }) {
  const c = theme.colors;
  const tint = color || c.accent;
  const breath = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(breath, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
    ]));
    const b = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false }));
    a.start(); b.start();
    return () => { a.stop(); b.stop(); };
  }, [breath, sweep]);
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const glow = breath.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.8] });
  const x = sweep.interpolate({ inputRange: [0, 1], outputRange: [-BAR_W * 0.45, BAR_W] });
  // The SAME place as the start screen's icon (AppHero, round 41 L2): only
  // what is under it changes — the name and a sweeping bar instead of Start.
  return (
    <View style={[st.wrap, { backgroundColor: c.bgBase }]} accessibilityLabel={tr('notebook.app.starting', 'Starting {{name}}', { name: artifact.title || '' })}>
      <AppHero artifact={artifact} tint={tint} scale={scale} glow={glow}>
        <Text style={[st.name, { color: c.textPrimary }]} numberOfLines={1}>{artifact.title || tr('notebook.app.untitled', 'App')}</Text>
        <View style={[st.bar, { backgroundColor: rgba(tint, 14) }]}>
          {/* Round 95: how far, when it is known (its files coming in); else the sweep. */}
          {progress != null
            ? <View style={[st.barKnown, { backgroundColor: tint, width: `${Math.max(4, Math.min(100, Math.round(progress * 100)))}%` }]} />
            : <Animated.View style={[st.barFill, { backgroundColor: tint, transform: [{ translateX: x }] }]} />}
        </View>
        {!!status && <Text style={[st.status, { color: c.textSecondary }]} numberOfLines={2}>{status}</Text>}
      </AppHero>
    </View>
  );
}

export default memo(AppLoading);

const st = StyleSheet.create({
  wrap: { flex: 1 },
  name: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center' },
  bar: { width: BAR_W, height: 3, borderRadius: 2, overflow: 'hidden', marginTop: 18 },
  barFill: { width: BAR_W * 0.45, height: 3, borderRadius: 2 },
  barKnown: { height: 3, borderRadius: 2 },
  status: { fontSize: 13, marginTop: 12, textAlign: 'center' },
});
