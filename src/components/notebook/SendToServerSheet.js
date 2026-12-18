/**
 * Your entries → a SERVER's Notebook (round 35 S1), as copies that belong
 * to the server (who added them is shown there). Two ways in:
 *
 *   mode 'from'  in server mode: pick from YOUR Notebook (search, several)
 *   mode 'to'    in your Notebook, entries selected: pick the server
 *
 * Only servers where you have EDIT_NOTEBOOK; projects (files) stay yours.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput, FlatList } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import ServerAvatar from '../servers/ServerAvatar';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { artifactKind } from '../../features/notebook/artifactKind';
import { sendToServer } from '../../services/server/serverNotebook';
import { notify } from '../../ui/notifyStore';
import { cmp } from '../../utils/compare';

// Apps and projects too (round 52): the server gets its own copy of their files (sendToServer).
const sendable = (a) => a && !a.serverId && !a.writing;

export default function SendToServerSheet({ visible, mode, server, servers, ids, mine, folderId, onClose, onDone }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  const list = useMemo(() => {
    if (mode !== 'from') return [];
    const s = q.trim().toLowerCase();
    return (mine || []).filter(sendable).filter(a => !s || (a.title || '').toLowerCase().includes(s))
      .sort((x, y) => cmp(y.createdAt, x.createdAt)).slice(0, 300);
  }, [mine, q, mode]);
  const report = (sv, r) => {
    notify({
      kind: r.sent ? 'ok' : 'info', icon: 'globe',
      text: r.sent ? t('notebook.toServer.sent', '{{n}} added to {{name}}\'s Library', { n: r.sent, name: sv.name }) : t('notebook.toServer.none', 'Nothing was added'),
      detail: r.skipped ? t('notebook.toServer.skipped', '{{n}} project(s) stay yours — their files are not shared yet', { n: r.skipped }) : null,
    });
  };
  const toggle = (id) => setPicked(cur => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  if (mode === 'to') {
    return (
      <BottomSheet visible={visible} onClose={onClose} snapTo={0.5} eager>
        <View style={st.pad}>
          <Text style={[st.title, { color: c.textPrimary }]}>{t('notebook.toServer.title', 'Send {{n}} to a server', { n: ids?.length || 0 })}</Text>
          <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textSecondary }}>{t('notebook.toServer.body', 'A copy goes to the server\'s Library and belongs to the server; yours stays as it is.')}</Text>
          {(servers || []).map(sv => (
            <Pressable key={sv.id} onPress={() => { report(sv, sendToServer(sv, ids || [], null)); onDone?.(); }} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
              <ServerAvatar server={sv} size={36} />
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{sv.name}</Text>
              <Feather name="send" size={16} color={c.accent} />
            </Pressable>
          ))}
        </View>
      </BottomSheet>
    );
  }
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.8} eager>
      <View style={[st.pad, { flex: 1, paddingBottom: 0 }]}>
        <Text style={[st.title, { color: c.textPrimary }]}>{t('notebook.fab.fromMine', 'Add from my Library')}</Text>
        <View style={[st.search, { backgroundColor: c.bgElevated }]}>
          <Feather name="search" size={15} color={c.textGhost} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('common.search', 'Search')} placeholderTextColor={c.textGhost} style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} />
        </View>
        <FlatList
          data={list}
          keyExtractor={a => a.id}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={14}
          ListEmptyComponent={<Text style={{ textAlign: 'center', padding: 20, color: c.textGhost }}>{t('notebook.toServer.empty', 'Nothing to add.')}</Text>}
          renderItem={({ item: a }) => {
            const k = artifactKind(a.type, theme);
            const on = picked.has(a.id);
            return (
              <Pressable onPress={() => toggle(a.id)} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <View style={[st.kind, { backgroundColor: `${k.color}22` }]}><Feather name={k.icon} size={15} color={k.color} /></View>
                <Text style={{ flex: 1, fontSize: 14.5, color: c.textPrimary }} numberOfLines={1}>{a.title || t('notebook.untitled', 'Untitled')}</Text>
                <Feather name={on ? 'check-circle' : 'circle'} size={20} color={on ? c.accent : c.textGhost} />
              </Pressable>
            );
          }}
        />
        <Pressable disabled={!picked.size} onPress={() => { report(server, sendToServer(server, [...picked], folderId || null)); onDone?.(); }}
          style={({ pressed }) => [st.cta, { backgroundColor: c.accent, opacity: picked.size ? 1 : 0.5 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('notebook.toServer.add', 'Add {{n}} to {{name}}', { n: picked.size, name: server?.name || '' })}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 18, paddingBottom: 24, gap: 10 },
  title: { fontSize: 17, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 6, borderRadius: 12 },
  kind: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 20, paddingHorizontal: 14 },
  cta: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginVertical: 12 },
});
