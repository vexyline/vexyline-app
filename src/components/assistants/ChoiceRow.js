/**
 * One selectable row: radio mark, title, optional subtitle, optional icon.
 *
 * (This file used to contain a copy of AssistantAvatar, so every "Answers
 * with" option rendered as a lone avatar icon with no text.)
 */
import React, { memo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

function ChoiceRow({ id, title, subtitle, icon, selected, disabled, onSelect, theme }) {
  const c = theme.colors;
  const press = useCallback(() => onSelect?.(id), [onSelect, id]);
  return (
    <Pressable
      onPress={disabled ? undefined : press}
      style={({ pressed }) => [
        st.row,
        { borderColor: selected ? c.accent : c.border, backgroundColor: selected ? `${c.accent}14` : 'transparent' },
        pressed && !disabled && { opacity: 0.8 },
        disabled && { opacity: 0.5 },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
    >
      {!!icon && <Feather name={icon} size={16} color={selected ? c.accent : c.textSecondary} />}
      <View style={st.text}>
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>{subtitle}</Text>}
      </View>
      <View style={[st.radio, { borderColor: selected ? c.accent : c.borderStrong || c.border }]}>
        {selected && <View style={[st.dot, { backgroundColor: c.accent }]} />}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, marginBottom: 6,
  },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 2 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
});

export default memo(ChoiceRow);
