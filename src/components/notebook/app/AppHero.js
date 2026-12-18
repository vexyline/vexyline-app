/**
 * The app's icon in a circle with soft rings of its colour, its name and Start
 * under it — the whole group centred in the area (round 50). Shared by the
 * start screen and the loading screen; what is under the icon has the same
 * height on both (UNDER_H), so pressing Start does not move the icon.
 *
 *   <AppHero height={h} artifact tint>{under the icon}</AppHero>
 *
 * `height`: the area's height (the starter scrolls, so it is given; the
 * loading screen fills its view).
 */
import React, { memo } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import EntryIcon from '../EntryIcon';
import { hexToRgba } from '../../../utils/colors';

const rgba = (hex, pct) => { try { return hexToRgba(hex, pct); } catch { return hex; } };
export const HERO_CIRCLE = 112;

// The words and Start under the icon take this much room (the start screen and
// the loading screen alike), so the icon sits in the same place on both.
export const UNDER_H = 236;

function AppHero({ height, artifact, tint, scale = null, glow = null, children }) {
  const circle = (
    <View style={[st.circle, { backgroundColor: rgba(tint, 14), borderColor: rgba(tint, 35) }]}>
      <EntryIcon icon="box" color={tint} size={48} appIcon={artifact?.appIcon || null} />
    </View>
  );
  // Round 50: ONE group — the icon with its rings, its name, Start — centred together in the area.
  // (Only the icon was centred, and the words and Start hung below it: the icon looked too high,
  // far from its button.)
  return (
    <View style={[st.wrap, height ? { height } : { flex: 1 }]}>
      <View style={st.group}>
        <View style={st.circleBox}>
          <Animated.View pointerEvents="none" style={[st.ring, st.ringBig, { borderColor: rgba(tint, 10), backgroundColor: rgba(tint, 4) }, glow && { opacity: glow }]} />
          <View pointerEvents="none" style={[st.ring, st.ringMid, { borderColor: rgba(tint, 16), backgroundColor: rgba(tint, 5) }]} />
          {scale ? <Animated.View style={{ transform: [{ scale }] }}>{circle}</Animated.View> : circle}
        </View>
        <View style={st.under}>{children}</View>
      </View>
    </View>
  );
}

export default memo(AppHero);

const st = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  group: { alignItems: 'center' },
  circleBox: { width: HERO_CIRCLE, height: HERO_CIRCLE, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 1 },
  ringBig: { width: 300, height: 300, borderRadius: 150 },
  ringMid: { width: 196, height: 196, borderRadius: 98 },
  circle: { width: HERO_CIRCLE, height: HERO_CIRCLE, borderRadius: HERO_CIRCLE / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  under: { height: UNDER_H, paddingTop: 22, paddingHorizontal: 24, alignItems: 'center', alignSelf: 'stretch', minWidth: 280 },
});
