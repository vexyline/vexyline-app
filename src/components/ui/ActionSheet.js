/**
 * Renders resolved action descriptors inside BottomSheet. Sections become
 * grouped blocks; `danger` rows take theme.colors.danger.
 *
 * snapTo is content-sized via a rough row count rather than a measured
 * height — BottomSheet's box is always FULL_H, so an over-estimate just
 * leaves slack above the handle, while measuring would cost a frame.
 */
import React, { useMemo, useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Dimensions } from 'react-native';
import { useSafeAreaInsets, initialWindowMetrics } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from './BottomSheet';
import { useTheme } from '../../theme';

const ROW_H = 54;

/**
 * An action with `children` opens them IN the sheet (with a way back), e.g.
 * Share → as text / as a .md file. Nothing closes or reopens.
 */
export default function ActionSheet({ visible, onClose, title, actions: top, sectionOrder = [], startWith = null }) {
  const theme = useTheme();
  const s = styles(theme);
  const [picked, setSub] = useState(null);   // the action whose children are shown
  // Round 177: a sheet can open straight at one action's panel (the entry's 🌐 → Translate).
  useEffect(() => {
    if (!visible) { setSub(null); return; }
    if (startWith) { const a = top.find(x => x.id === startWith); if (a) setSub(a); }
  }, [visible, startWith]);   // eslint-disable-line react-hooks/exhaustive-deps
  // The action as it is NOW (a panel that shows progress is rebuilt as it goes; the one picked is old).
  const sub = picked ? (top.find(x => x.id === picked.id) || picked) : null;
  const actions = sub ? (sub.children || []) : top;

  const sections = useMemo(() => {
    const by = new Map();
    for (const a of actions) {
      const key = a.section || 'primary';
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(a);
    }
    const order = sectionOrder.length ? sectionOrder : [...by.keys()];
    return order.filter(k => by.has(k)).map(k => ({ key: k, rows: by.get(k) }));
  }, [actions, sectionOrder]);

  // A `panel` (round 43 L1): the action's own view, here in the sheet (‹ back).
  // Sized from the rows it really has (round 58): rows with a second line are taller, every
  // group adds its gap, and the system's navigation bar is under the sheet — the old estimate
  // (row count / 800) left the last row behind the bar on many phones.
  const insets = useSafeAreaInsets();
  const heightOf = (list) => list.reduce((h, a) => h + (a.hint ? ROW_H + 14 : ROW_H), 0);
  const groups = new Set(actions.map(a => a.section || 'primary')).size;
  const need = Math.max(heightOf(top), sub?.children ? heightOf(sub.children) + ROW_H : 0)
    + (groups - 1) * 10 + (title ? 28 : 0) + 19 + Math.max(insets.bottom, initialWindowMetrics?.insets?.bottom || 0) + 10;   // handle 19, 10 under the last row (round 60: it was 46 of slack)
  // Round 172: a panel (Share a link: hosts, people, the link, a preview) opens at full height and
  // scrolls. At 0.7 in a plain view its lower part was under the screen's edge, out of reach.
  const panel = !!sub?.panel;
  const winH = Dimensions.get('window').height;
  const snapTo = panel ? 1 : Math.min(0.9, need / winH);
  // Round 177: more rows than fit (an entry's ⋯ on a small screen or a short browser window) —
  // the rows scroll inside the sheet; the last ones were under the screen's edge, out of reach.
  const scrolls = panel || need > winH * 0.9;

  const header = useMemo(() => (
    title ? <Text style={s.sheetTitle} numberOfLines={1}>{title}</Text> : null
  ), [title, s]);

  const Body = scrolls ? ScrollView : View;
  const run = useCallback((a) => (a.children?.length || a.panel ? setSub(a) : a.run?.()), []);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      header={header}
      snapTo={snapTo}
      expandable={panel}
      // A few rows: drawn WITH the sheet, not a moment after it has risen (round 60).
      eager
    >
      <Body {...(scrolls ? { style: s.scroll, contentContainerStyle: [s.body, s.scrollBody], keyboardShouldPersistTaps: 'handled' } : { style: s.body })}>
        {!!sub && (
          <View style={s.group}>
            <Pressable onPress={() => setSub(null)} style={({ pressed }) => [s.row, pressed && s.rowPressed]} accessibilityRole="button">
              <Feather name="chevron-left" size={18} color={theme.colors.textSecondary} />
              <Text style={[s.rowLabel, { color: theme.colors.textSecondary }]}>{sub.resolvedLabel || sub.label}</Text>
            </Pressable>
          </View>
        )}
        {!!sub?.panel && sub.panel({ back: () => setSub(null), close: onClose })}
        {sections.map(({ key, rows }) => (
          <View key={key} style={s.group}>
            {rows.map(a => (
              <Pressable
                key={a.id}
                onPress={() => run(a)}
                style={({ pressed }) => [s.row, a.hint && s.rowTall, pressed && s.rowPressed]}
                accessibilityRole="button"
              >
                <Feather
                  name={a.icon}
                  size={18}
                  color={a.danger ? theme.colors.danger : theme.colors.textSecondary}
                />
                {/* A second line (round 43 U10): what helps choose — a model, an address. */}
                <View style={{ flex: 1 }}>
                  <Text style={[s.rowLabel, a.danger && { color: theme.colors.danger }]} numberOfLines={1}>
                    {a.resolvedLabel || a.label}
                  </Text>
                  {!!a.hint && <Text style={s.rowHint} numberOfLines={1}>{a.hint}</Text>}
                </View>
                {!!a.children?.length && <Feather name="chevron-right" size={16} color={theme.colors.textGhost} />}
              </Pressable>
            ))}
          </View>
        ))}
      </Body>
    </BottomSheet>
  );
}

function styles(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    sheetTitle: {
      fontSize: 13, fontWeight: '600', color: c.textGhost,
      textAlign: 'center', paddingBottom: 10, paddingHorizontal: 20,
    },
    body: { paddingHorizontal: 12, gap: 10 },
    scroll: { flex: 1 },
    scrollBody: { paddingBottom: 16 },
    group: { borderRadius: 14, backgroundColor: c.bgBase, overflow: 'hidden' },
    row: { height: ROW_H, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
    rowPressed: { backgroundColor: c.bgElevated },
    rowLabel: { fontSize: 15, color: c.textPrimary },
    rowTall: { height: ROW_H + 14 },
    rowHint: { fontSize: 12.5, color: c.textGhost, marginTop: 1 },
  });
}
