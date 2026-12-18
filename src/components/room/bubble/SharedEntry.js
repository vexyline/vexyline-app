/**
 * A Library entry someone sent in this room (round 120). Yours (or opened before) → its own card.
 * Someone else's → a card with its title and the start of its text; a tap makes it an entry of your
 * Library (from an encrypted room it stays on this device) and opens it. Before, it said
 * "Document deleted" — the entry existed only in the sender's Library.
 */
import React, { memo, useCallback, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import Feather from '@expo/vector-icons/Feather';
import ArtifactLink from './ArtifactLink';
import { openOver } from '../../../features/jobs/openJob';
import { entryHere, openable, previewOf } from '../../../services/server/sharedEntry';
import { openSharedEntry } from '../../../services/server/roomSync';
import { notify } from '../../../ui/notifyStore';

function SharedEntry({ a, roomId, theme, t, trail = null }) {
  const hereId = useSelector(st => entryHere(st.notebook?.artifacts, roomId, a)?.id || null);
  const locked = useSelector(st => !!(st.rooms?.rooms || []).find(r => r.id === roomId)?.e2e);
  const navigation = useNavigation();
  const [busy, setBusy] = useState(false);
  const open = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const id = await openSharedEntry(roomId, a);
      if (id) openOver(navigation, 'Artifact', { artifactId: id });
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: t('room.shared.failed', 'Could not open it: {{why}}', { why: e?.message || '?' }) });
    } finally { setBusy(false); }
  }, [busy, roomId, a, navigation, t]);
  if (hereId) return <ArtifactLink artifactId={hereId} theme={theme} t={t} trail={trail} />;
  if (!openable(a)) return <ArtifactLink artifactId={a.artifactId} theme={theme} t={t} trail={trail} />;
  const c = theme.colors;
  const preview = previewOf(a);
  return (
    <Pressable onPress={open} accessibilityRole="button"
      accessibilityLabel={t('room.shared.open', 'Open “{{title}}”', { title: a.title || '' })}
      style={({ pressed }) => [st.card, { borderColor: c.border, backgroundColor: c.bgElevated }, pressed && { opacity: 0.75 }]}>
      <Feather name={a.entry?.kind === 'file' ? 'paperclip' : 'file-text'} size={18} color={c.accent} />
      <View style={st.body}>
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{a.title || t('room.shared.untitled', 'Document')}</Text>
        {!!preview && <Text style={[st.preview, { color: c.textSecondary }]} numberOfLines={2}>{preview}</Text>}
        <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>
          {locked ? t('room.shared.openLocked', 'Encrypted · tap to open in your Library') : t('room.shared.openHint', 'Tap to open in your Library')}
          {trail ? `  ${trail}` : ''}
        </Text>
      </View>
      {busy ? <ActivityIndicator size="small" color={c.accent} /> : <Feather name={locked ? 'lock' : 'chevron-right'} size={15} color={c.textGhost} />}
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: '600' },
  preview: { fontSize: 12.5, marginTop: 2 },
  sub: { fontSize: 12, marginTop: 3 },
});

export default memo(SharedEntry);
