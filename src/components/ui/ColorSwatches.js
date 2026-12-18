/**
 * COLOUR CIRCLES WITH A CUSTOM ONE (round 42 U2/U3/H4): the preset colours,
 * and a last circle — a colour wheel — that opens THE colour picker below
 * (components/ui/ColorPicker) for any colour. A custom colour shows as that
 * last circle, ringed. One control for a person, an assistant, a space.
 *
 *   <ColorSwatches value onChange colors? />
 */
import React, { useState } from 'react';
import { View, Pressable, StyleSheet, Text } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import ColorPicker from './ColorPicker';
import { useTheme } from '../../theme';
import { t as tx } from '../../i18n';

export const PRESET_COLORS = ['#7B6EF6', '#00E5A0', '#FF6B9D', '#FFB340', '#FF5A5A', '#00B8D4', '#FF9500', '#34C759', '#AF52DE', '#5AC8FA'];

export default function ColorSwatches({ value, onChange, colors = PRESET_COLORS, size = 30 }) {
  const c = useTheme().colors;
  const [open, setOpen] = useState(false);
  const [w, setW] = useState(0);
  const low = String(value || '').toLowerCase();
  const custom = !!value && !colors.some(x => x.toLowerCase() === low);
  const ring = (on) => (on ? { borderWidth: 3, borderColor: c.textPrimary } : null);
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)}>
      <View style={st.row}>
        {colors.map(col => (
          <Pressable key={col} onPress={() => { setOpen(false); onChange(col); }} accessibilityRole="radio" accessibilityState={{ selected: col.toLowerCase() === low }}
            style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: col }, ring(col.toLowerCase() === low)]} />
        ))}
        <Pressable onPress={() => setOpen(v => !v)} accessibilityRole="button" accessibilityLabel={tx('colors.custom', 'A colour of your own')}
          style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: custom ? value : c.bgElevated, borderWidth: 1, borderColor: c.border }, ring(custom)]}>
          {!custom && <Feather name="droplet" size={size * 0.48} color={c.textSecondary} />}
        </Pressable>
      </View>
      {open && w > 0 && (
        <View style={{ marginTop: 10 }}>
          <ColorPicker initial={value || colors[0]} width={w} height={130} onPick={(hex) => onChange(hex)} />
          <Text style={{ fontSize: 12, color: c.textGhost, marginTop: 4 }}>{tx('colors.customHint', 'Drag to choose; it is kept when you let go.')}</Text>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
});
