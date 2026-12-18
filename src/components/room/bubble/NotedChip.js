/**
 * Under an assistant's reply: "Noted: <first note>" when the assistant wrote
 * or updated a note about the user after this reply. Tapping opens that
 * assistant's notes in the Notebook, where each one can be edited or deleted.
 *
 * Subscribes on its own (features/notes/notedStore), so the message bubble's
 * memo is unaffected.
 */
import { t as tx } from '../../../i18n';
import React, { memo, useCallback } from 'react';
import { Pressable, Text, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useNoted } from '../../../features/notes/notedStore';
import { openOver } from '../../../features/jobs/openJob';

function NotedChip({ messageId, assistantId, theme, t }) {
  const { notes, assistantId: noted } = useNoted(messageId, !!assistantId);
  const navigation = useNavigation();
  const id = noted || assistantId;
  const open = useCallback(
    () => openOver(navigation, 'AssistantNotes', { assistantId: id, highlight: notes.map(n => n.id) }),
    [navigation, id, notes],
  );
  if (!notes.length) return null;
  const c = theme.colors;
  const first = notes[0].text;
  const more = notes.length > 1 ? ` +${notes.length - 1}` : '';
  return (
    <Pressable
      onPress={open}
      hitSlop={6}
      style={({ pressed }) => [st.chip, { borderColor: c.border, backgroundColor: c.bgElevated }, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={t ? t('notes.chipA11y', 'Open notes about you') : tx('room.ui.notedChip.openNotesAboutYou', 'Open notes about you')}
    >
      <Feather name="bookmark" size={11} color={c.accent} />
      <Text style={[st.txt, { color: c.textSecondary }]} numberOfLines={1}>
        <Text style={{ color: c.accent, fontWeight: '700' }}>{t ? t('notes.noted', 'Noted') : tx('room.ui.notedChip.noted', 'Noted')}</Text>
        {`  ${first}${more}`}
      </Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    maxWidth: '100%', marginTop: 4, paddingHorizontal: 9, paddingVertical: 5,
    borderRadius: 999, borderWidth: StyleSheet.hairlineWidth,
  },
  txt: { fontSize: 11.5, flexShrink: 1 },
});

export default memo(NotedChip);
