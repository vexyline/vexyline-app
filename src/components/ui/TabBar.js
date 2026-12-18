/**
 * TabBar — the app's TABS (sections of one screen), not a choice of values.
 * Compact (34 px, 13 px labels), the current one in the text colour with an
 * accent underline that SLIDES to the tab you tap.
 *
 *   <TabBar tabs={[{ id, label, icon? }]} value onChange theme />
 *   scrollable   many tabs: a horizontal row that scrolls; the current tab is
 *                kept in view
 *   tall         42 px instead of 34 (a screen's main tabs — round 41 P5)
 *
 * Tab positions live in SHARED VALUES (measured once, on layout): a layout
 * never re-renders the bar, and a tap re-renders two labels at most.
 */
import React, { memo, useCallback, useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
// The gesture handler's ScrollView (round 42 R4): scrolling the tabs to the
// left no longer starts the screen's swipe-back (an RN ScrollView did not
// claim the pan from the navigator's gesture).
import { ScrollView } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';

const EASE = { duration: 200, easing: Easing.out(Easing.cubic) };

const Tab = memo(function Tab({ tab, on, onPress, onLayout, c, scrollable, tall }) {
  return (
    <Pressable onPress={() => onPress(tab.id)} onLayout={e => onLayout(tab.id, e.nativeEvent.layout)}
      hitSlop={{ top: 6, bottom: 6 }} style={[st.tab, tall && st.tall, !scrollable && st.flex]}
      accessibilityRole="tab" accessibilityState={{ selected: on }}>
      {!!tab.icon && <Feather name={tab.icon} size={tall ? 15 : 13} color={on ? c.accent : c.textGhost} />}
      <Text style={[st.label, tall && st.labelTall, { color: on ? c.textPrimary : c.textSecondary, fontWeight: on ? '700' : '500' }]} numberOfLines={1}>{tab.label}</Text>
    </Pressable>
  );
});

function TabBar({ tabs, value, onChange, theme, style, scrollable = false, tall = false }) {
  const c = theme.colors;
  const boxes = useRef({});               // id → { x, width } (no state: no re-render)
  const x = useSharedValue(0);
  const w = useSharedValue(0);
  const scrollRef = useRef(null);
  const moveTo = useCallback((id, animate) => {
    const b = boxes.current[id];
    if (!b) return;
    if (animate) { x.value = withTiming(b.x, EASE); w.value = withTiming(b.width, EASE); }
    else { x.value = b.x; w.value = b.width; }
    if (scrollable) scrollRef.current?.scrollTo({ x: Math.max(0, b.x - 40), animated: animate });
  }, [x, w, scrollable]);
  const current = useRef(value);
  useEffect(() => { moveTo(value, current.current !== value); current.current = value; }, [value, moveTo]);
  const onLayout = useCallback((id, l) => {
    boxes.current[id] = { x: l.x, width: l.width };
    if (id === current.current) moveTo(id, false);
  }, [moveTo]);
  const line = useAnimatedStyle(() => ({ width: w.value, transform: [{ translateX: x.value }] }));

  const row = (
    <View style={[st.row, scrollable && st.rowScroll]}>
      {tabs.map(tb => <Tab key={tb.id} tab={tb} on={tb.id === value} onPress={onChange} onLayout={onLayout} c={c} scrollable={scrollable} tall={tall} />)}
      <Animated.View pointerEvents="none" style={[st.line, { backgroundColor: c.accent }, line]} />
    </View>
  );
  return (
    <View style={[st.wrap, { borderBottomColor: c.border }, style]} accessibilityRole="tablist">
      {scrollable
        ? <ScrollView ref={scrollRef} horizontal showsHorizontalScrollIndicator={false}>{row}</ScrollView>
        : row}
    </View>
  );
}

export default memo(TabBar);

const st = StyleSheet.create({
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  rowScroll: { paddingHorizontal: 4 },
  flex: { flex: 1 },
  tab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 34, paddingHorizontal: 10 },
  label: { fontSize: 13 },
  tall: { height: 42, paddingHorizontal: 14 },
  labelTall: { fontSize: 14 },
  line: { position: 'absolute', left: 0, bottom: -StyleSheet.hairlineWidth, height: 2, borderRadius: 1 },
});
