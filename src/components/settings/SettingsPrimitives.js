/**
 * Shared Settings building blocks.
 *
 * Every row, section and picker in Settings goes through these so a new
 * section is a list of props rather than another copy of the same JSX. The old
 * screen inlined its own row component AND a hand-themed modal with hardcoded
 * hex colours, which meant the language picker didn't follow the theme.
 */
import { isRtlNow } from '../../i18n/rtl';
import React, { useState, useEffect, useMemo, useCallback, memo, createContext, useContext } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList, Animated, ScrollView, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import BottomSheet from '../ui/BottomSheet';
import { t as tx } from '../../i18n';

/**
 * Round 133: where these blocks sit inside another screen's own layout (the assistant editor), their
 * section titles take THAT screen's label style and line up with its fields — "ROUTING" in capitals,
 * 4 px off, beside the editor's "Answers with" was the inconsistency.
 */
const SectionStyle = createContext('settings');
export function EditorSections({ children }) {
  return <SectionStyle.Provider value="editor">{children}</SectionStyle.Provider>;
}

export function SectionHeader({ title, hint }) {
  const theme = useTheme();
  const editor = useContext(SectionStyle) === 'editor';
  return (
    <View style={editor ? s.sectionHeaderEd : s.sectionHeader}>
      <Text style={[editor ? s.sectionTitleEd : s.sectionTitle, { color: editor ? theme.colors.textSecondary : theme.colors.textGhost }]}>{title}</Text>
      {!!hint && <Text style={[editor ? s.sectionHintEd : s.sectionHint, { color: theme.colors.textGhost }]}>{hint}</Text>}
    </View>
  );
}

export function Card({ children }) {
  const theme = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[s.card, {
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.bgSurface || theme.colors.bgElevated,
    }]}>
          {items.map((child, i) => (
        <React.Fragment key={child.key ?? i}>
          {i > 0 && <View style={[s.sep, { backgroundColor: theme.colors.border }]} />}
          {child}
        </React.Fragment>
      ))}
    </View>
  );
}

export const Row = memo(function Row({
  icon, iconColor, label, value, onPress, right, danger, disabled, badge, left = null,
}) {
  const theme = useTheme();
  const tint = danger ? theme.colors.danger : (iconColor || theme.colors.textSecondary);

  const style = useCallback(({ pressed }) => [
    s.row,
    pressed && !disabled && { backgroundColor: theme.colors.bgElevated },
    disabled && s.rowDisabled,
  ], [theme, disabled]);

  return (
    <Pressable style={style} onPress={onPress} disabled={!onPress || disabled}>
      {/* left: something of its own in the icon's place (a person's picture). */}
      {left || (
        <View style={[s.iconWrap, {
        backgroundColor: danger ? theme.colors.danger + '1F' : theme.colors.bgElevated,
      }]}>
        <Feather name={icon} size={16} color={tint} />
      </View>
      )}
      <View style={s.rowBody}>
        <Text
          numberOfLines={1}
          style={[s.label, {
            color: danger ? theme.colors.danger : theme.colors.textPrimary,
          }]}
        >
          {label}
        </Text>
        {!!value && (
          <Text
            numberOfLines={2}
            style={[s.value, { color: theme.colors.textSecondary }]}
          >
            {value}
          </Text>
        )}
      </View>
      {!!badge && (
        <View style={[s.badge, { backgroundColor: theme.colors.accentMuted }]}>
          <Text
            numberOfLines={1}
            style={[s.badgeTxt, { color: theme.colors.accent }]}
          >
            {badge}
          </Text>
        </View>
      )}
      {right || (onPress && !disabled && (
        <Feather name="chevron-right" size={16} color={theme.colors.textGhost} />
      ))}
    </Pressable>
 );
});

export function Footnote({ children }) {
  const theme = useTheme();
  return <Text style={[s.footnote, { color: theme.colors.textGhost }]}>{children}</Text>;
}

/** Segmented chips for small enumerated choices (speed, mic mode) — one line that scrolls sideways when long (round 41 L5). */
export function Segmented({ options, value, onChange, format = (v) => String(v) }) {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.segScroll} contentContainerStyle={s.segRow}>
      {options.map(opt => {
        const active = opt === value;
        return (
          <Pressable
            key={String(opt)}
            onPress={() => onChange(opt)}
            style={[
              s.segChip,
              { borderColor: theme.colors.border },
              active && {
                backgroundColor: theme.colors.accentMuted,
                borderColor: theme.colors.accent,
              },
            ]}
          >
            <Text style={[s.segTxt, {
              color: active ? theme.colors.accent : theme.colors.textSecondary,
            }]}>
              {format(opt)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * One row of a picker list. Split out and memoised because the language list
 * is ~100 items: an inline renderItem closure rebuilds every row whenever the
 * sheet re-renders, which is what made scrolling the list stutter.
 */
const PickRow = memo(function PickRow({
  item, selected, theme, onSelect, renderLeading, renderMeta, disabled
}) {
  const press = useCallback(() => onSelect(item), [onSelect, item]);

  const pressedBg = useMemo(
    () => ({ backgroundColor: theme.colors.bgElevated }),
    [theme]
  );

  const style = useCallback(({ pressed }) => [
    s.row,
    pressed && !disabled && pressedBg,
    disabled && s.rowDisabled,
  ], [pressedBg, disabled]);

  return (
    <Pressable style={style} onPress={press}>
      {renderLeading?.(item)}
      <View style={s.pickBody}>
        <Text style={[s.pickName, {
          color: selected ? theme.colors.accent : theme.colors.textPrimary,
        }]}>
          {item.label}
        </Text>
        {!!renderMeta && (
          <Text
            style={[s.pickMeta, { color: theme.colors.textSecondary }]}
            numberOfLines={2}
          >
            {renderMeta(item)}
          </Text>
        )}
      </View>
      {selected && <Feather name="check" size={18} color={theme.colors.accent} />}
    </Pressable>
  );
});

/**
 * PickerSheet — one themed list picker for every Settings choice.
 *
 * Uses BottomSheet rather than a page-sheet Modal so it matches the room's
 * sheets: draggable header, drag up for full screen, tap outside to dismiss.
 *
 * The list is held back one frame after opening. Laying out ~100 rows in the
 * same frame that starts the open animation is what made the sheet appear to
 * stutter on the way up; a frame later the animation is already running on the
 * native thread and doesn't care.
 */
export function PickerSheet({
  visible, onClose, title, subtitle, data, selectedId, onSelect,
  renderMeta, renderLeading, snapTo = 0.62, inline = false,
}) {
  const theme = useTheme();
  const [listReady, setListReady] = useState(false);

  useEffect(() => {
    if (!visible) { setListReady(false); return; }
    const h = requestAnimationFrame(() => setListReady(true));
    return () => cancelAnimationFrame(h);
  }, [visible]);

  const header = useMemo(() => (
    <View style={s.sheetHeader}>
      <View style={s.sheetHeaderBody}>
        <Text style={[s.sheetTitle, { color: theme.colors.textPrimary }]}>{title}</Text>
        {!!subtitle && (
          <Text style={[s.sheetSub, { color: theme.colors.textGhost }]}>{subtitle}</Text>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10} style={s.sheetClose}>
        <Feather name="x" size={19} color={theme.colors.textSecondary} />
      </Pressable>
    </View>
  ), [theme, title, subtitle, onClose]);

  const renderItem = useCallback(({ item }) => (
    <PickRow
      item={item}
      selected={item.id === selectedId}
      theme={theme}
      onSelect={onSelect}
      renderLeading={renderLeading}
      renderMeta={renderMeta}
    />
  ), [selectedId, theme, onSelect, renderLeading, renderMeta]);

  const separator = useCallback(() => (
    <View style={[s.pickSep, { backgroundColor: theme.colors.border }]} />
  ), [theme]);

  const keyExtractor = useCallback(item => String(item.id), []);

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={snapTo} header={header} inline={inline}>
      {listReady && (
        <FlatList
          data={data}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          ItemSeparatorComponent={separator}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          updateCellsBatchingPeriod={50}
          windowSize={7}
          removeClippedSubviews
          contentContainerStyle={s.pickList}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  // Tighter rhythm between sections (was 22 / 8).
  // Round 73: room between sections — a card, then a clear gap, then the next section's title.
  sectionHeader: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8, gap: 2 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700',
    textTransform: 'uppercase', letterSpacing: 0.8,
  },
  sectionHint: { fontSize: 11 },
  // Inside the assistant editor (EditorSections): its label style (components/assistants/styles), its edge.
  sectionHeaderEd: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8, gap: 3 },
  sectionTitleEd: { fontSize: 12, fontWeight: '600' },
  sectionHintEd: { fontSize: 12, lineHeight: 17 },
  card: { marginHorizontal: 16, marginBottom: 10, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 62 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,     // was 13
    minHeight: 58,           // ← floor instead of intrinsic growth
  },
  rowDisabled: { opacity: 0.45 },
  rowBody: { flex: 1, minWidth: 0 },
  iconWrap: {
    width: 34, height: 34, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontSize: 15 },
  value: { fontSize: 13, marginTop: 1 },
  badge: {
    paddingHorizontal: 6,
    height: 18,                    // fixed, not padding-derived
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    maxWidth: 90,
  },
  badgeTxt: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 18,                // matches height → no vertical drift
  },
  footnote: { fontSize: 12, lineHeight: 17, paddingHorizontal: 20, paddingTop: 0, paddingBottom: 6 },
  segScroll: { flexGrow: 0, flexShrink: 1 },
  segRow: { flexDirection: 'row', gap: 5 },
  segChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  segTxt: { fontSize: 11, fontWeight: '600' },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12,
  },
  sheetHeaderBody: { flex: 1 },
  sheetTitle: { fontSize: 17, fontWeight: '700' },
  sheetSub: { fontSize: 12, marginTop: 2 },
  sheetClose: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  pickList: { paddingBottom: 24 },
  pickRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 20, paddingVertical: 14,
  },
  pickBody: { flex: 1 },
  pickName: { fontSize: 15, fontWeight: '500' },
  pickMeta: { fontSize: 12, marginTop: 2 },
  pickSep: { height: StyleSheet.hairlineWidth, marginLeft: 20 },
});


/**
 * THE switch for settings — drawn for this app, the same on Android and iOS
 * (the platform Switch looked different on each and ignored the theme's
 * shape): a rounded track that fills with the accent, a white knob that
 * slides. Both animations run on the native thread (opacity + transform).
 */
const TRACK_W = 46;
const TRACK_H = 28;
const KNOB = 22;
export function Toggle({ value, onValueChange, disabled = false, accessibilityLabel }) {
  const theme = useTheme();
  const c = theme.colors;
  const anim = React.useRef(new Animated.Value(value ? 1 : 0)).current;
  React.useEffect(() => {
    // The web (round 77): a short timing, not a spring — the JS-driven spring overshot and looked
    // like the switch flipping twice.
    if (Platform.OS === 'web') Animated.timing(anim, { toValue: value ? 1 : 0, duration: 140, useNativeDriver: false, isInteraction: false }).start();
    else Animated.spring(anim, { toValue: value ? 1 : 0, useNativeDriver: true, speed: 22, bounciness: 6, isInteraction: false }).start();
  }, [value, anim]);
  // Round 122 (Arabic): the track is laid out left to right and the knob's travel mirrored — in a
  // right-to-left page it started at the right edge and slid OUT of the track. On = the knob at the
  // end of the reading direction (right in English, left in Arabic), as phones draw it.
  const rtl = isRtlNow();
  const x = anim.interpolate({ inputRange: [0, 1], outputRange: rtl ? [TRACK_W - KNOB - 3, 3] : [3, TRACK_W - KNOB - 3] });
  return (
    <Pressable
      // A row that also toggles on press must not get this tap too (round 77, web: the click went to
      // both — on, then off again at once).
      onPress={(e) => { e?.stopPropagation?.(); if (!disabled) onValueChange?.(!value); }}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: !!value, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <View style={{ width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, backgroundColor: c.border, justifyContent: 'center', alignItems: 'flex-start', direction: 'ltr' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: TRACK_H / 2, backgroundColor: c.accent, opacity: anim }]} />
        <Animated.View style={{
          width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#FFFFFF',
          transform: [{ translateX: x }],
          shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2,
        }} />
      </View>
    </Pressable>
  );
}

/**
 * A label with its options below on ONE line that scrolls sideways (round 41
 * L5): each option as wide as its words — the equal grid cut long ones off
 * ("Incoming o…"). The chosen one is filled.
 */
export function ChoiceLine({ icon, label, options, value, onChange, format, first = false }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[cl.wrap, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
      <View style={cl.head}>
        <Feather name={icon} size={15} color={c.textSecondary} />
        <Text style={[cl.label, { color: c.textPrimary }]}>{label}</Text>
        <Text style={[cl.value, { color: c.accent }]} numberOfLines={1}>{format(value)}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={cl.line} style={cl.scroller}>
        {options.map((opt) => {
          const on = opt === value;
          return (
            <Pressable key={opt} onPress={() => onChange(opt)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={({ pressed }) => [cl.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : c.bgBase }, pressed && { opacity: 0.7 }]}>
              <Text style={[cl.chipText, { color: on ? c.accent : c.textSecondary, fontWeight: on ? '700' : '500' }]} numberOfLines={1}>{format(opt)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const cl = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2, marginBottom: 8 },
  label: { fontSize: 14, fontWeight: '500', flex: 1 },
  value: { fontSize: 13, fontWeight: '600', maxWidth: '45%' },
  scroller: { marginHorizontal: -12 },
  line: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 34, borderRadius: 10, borderWidth: 1, paddingHorizontal: 14 },
  chipText: { fontSize: 12.5 },
});

