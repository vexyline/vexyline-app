/**
 * The filters currently applied, each removable with one tap.
 *
 * Rendered above the list rather than as its ListHeaderComponent: the list
 * uses getItemLayout, which doesn't account for a header's height, and active
 * filters should stay visible while scrolling anyway.
 */
import React, { memo } from 'react';
import { ScrollView, Pressable, Text, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

import { hexToRgba } from '../../utils/colors';

export default memo(function ActiveFilterChips({ chips, theme, tr, onRemove, onClear }) {
  if (!chips.length) return null;
  const s = makeStyles(theme);
  const c = theme.colors;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={s.strip}
      contentContainerStyle={s.row}
    >
      {chips.map((ch) => {
        const tint = ch.color || c.accent;
        return (
          <Pressable
            key={ch.key}
            onPress={() => onRemove(ch.facet, ch.value)}
            style={({ pressed }) => [
              s.chip,
              { borderColor: tint, backgroundColor: hexToRgba(tint, 10) },
              pressed && s.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${tr('notebook.filter.remove', 'Remove filter')}: ${ch.label}`}
          >
            {!!ch.icon && <Feather name={ch.icon} size={12} color={tint} />}
            <Text style={[s.text, { color: tint }]} numberOfLines={1}>{ch.label}</Text>
            <Feather name="x" size={12} color={tint} />
          </Pressable>
        );
      })}
      {chips.length > 1 && (
        <Pressable
          onPress={onClear}
          style={({ pressed }) => [s.chip, s.clear, pressed && s.pressed]}
          accessibilityRole="button"
        >
          <Text style={[s.text, { color: c.textSecondary }]}>
            {tr('notebook.filter.clear', 'Clear filters')}
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
});

const styleCache = new WeakMap();
function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) {
    const c = theme.colors;
    s = StyleSheet.create({
      // Fixed height, centred row, a line height and no Android font padding:
      // the label sat off-centre and was clipped.
      strip: { flexGrow: 0, minHeight: 44 },
      row: { gap: 8, paddingHorizontal: 16, paddingVertical: 6, alignItems: 'center' },
      chip: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1,
      },
      clear: { borderColor: c.border, backgroundColor: c.bgElevated },
      text: { fontSize: 12.5, lineHeight: 16, fontWeight: '600', maxWidth: 180, includeFontPadding: false, textAlignVertical: 'center' },
      pressed: { opacity: 0.6 },
    });
    styleCache.set(theme, s);
  }
  return s;
}
