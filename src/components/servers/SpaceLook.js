/**
 * A space's icon and colour (round 42 H4) — when making it and in its
 * settings: an icon row and the colour circles (presets + a custom colour).
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import ColorSwatches from '../ui/ColorSwatches';

export const SPACE_ICONS = ['hash', 'folder', 'book', 'code', 'briefcase', 'music', 'camera', 'heart', 'star', 'coffee', 'globe', 'tool', 'users', 'zap', 'flag', 'map'];

export default function SpaceLook({ icon, color, onChange, disabled = false, c, t }) {
  const tint = color || c.accent;
  return (
    <View style={{ gap: 10 }}>
      <Text style={[st.label, { color: c.textSecondary }]}>{t('servers.spaces.icon', 'Icon')}</Text>
      <View style={st.icons}>
        {SPACE_ICONS.map(name => {
          const on = (icon || 'hash') === name;
          return (
            <Pressable accessibilityLabel={name} key={name} disabled={disabled} onPress={() => onChange({ icon: name })} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[st.icon, { borderColor: on ? tint : c.border, backgroundColor: on ? `${tint}22` : 'transparent' }]}>
              <Feather name={name} size={17} color={on ? tint : c.textSecondary} />
            </Pressable>
          );
        })}
      </View>
      <Text style={[st.label, { color: c.textSecondary }]}>{t('servers.spaces.color', 'Colour')}</Text>
      <ColorSwatches value={color} onChange={(col) => !disabled && onChange({ color: col })} />
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600' },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  icon: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
