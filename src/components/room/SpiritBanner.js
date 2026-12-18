/**
 * "Asking <spirit> — only you will see this" above the composer, while a
 * spirit is the target of the next message (features/room/spirits.js).
 */
import React, { memo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

function SpiritBanner({ name, color, theme, t, onCancel }) {
  const c = theme.colors;
  const tint = color || c.llm;
  return (
    <View style={[st.bar, { borderTopColor: c.border, backgroundColor: `${tint}14` }]}>
      <Feather name="eye-off" size={13} color={tint} />
      <Text style={[st.txt, { color: c.textSecondary }]} numberOfLines={2}>
        {t('room.spirit.banner', 'Asking {{name}} — only you will see the question and the answer.', { name })}
      </Text>
      <Pressable onPress={onCancel} hitSlop={8} accessibilityLabel={t('common.cancel', 'Cancel')}>
        <Feather name="x" size={15} color={c.textSecondary} />
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth },
  txt: { flex: 1, fontSize: 12 },
});

export default memo(SpiritBanner);
