/**
 * Who may see a Notebook entry (features/notebook/access.js). You always see
 * everything. Round 90: PEOPLE first — its link (anyone with it, or people you
 * choose) — then ASSISTANTS.
 */
import { t as tx } from '../../i18n';
import React, { memo, useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import BottomSheet from '../ui/BottomSheet';
import AssistantAvatar from '../assistants/AssistantAvatar';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import ShareLinkPanel from './ShareLinkPanel';
import { linkable } from '../../features/notebook/artifactActions';
import { linkHostsOf } from '../../services/server/directory';

const EMPTY = [];

function AccessSheet({ visible, artifact, onClose, onSave }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: false });
  const c = theme.colors;
  const assistants = (useSelector(st => st.contacts.contacts) || EMPTY).filter(x => x.type === 'assistant');
  const [mode, setMode] = useState('default');
  const [chosen, setChosen] = useState(() => new Set());

  useEffect(() => {
    if (!visible || !artifact) return;
    const a = artifact.access || {};
    setMode(a.mode === 'only' ? 'only' : a.mode || 'default');
    setChosen(new Set(a.assistants || []));
  }, [visible, artifact]);

  const MODES = [
    { id: 'default', icon: 'message-square', title: t('access.default', 'Its room'), sub: t('access.defaultSub', 'The assistant that made it and the room it came from') },
    { id: 'only', icon: 'users', title: t('access.only', 'Chosen assistants'), sub: t('access.onlySub', 'Also the assistants you pick below') },
    { id: 'all', icon: 'globe', title: t('access.all', 'Every assistant'), sub: t('access.allSub', 'Any assistant can find and read it') },
    { id: 'private', icon: 'lock', title: t('access.private', 'Only its maker'), sub: t('access.privateSub', 'Only the assistant that made it') },
  ];

  const save = () => {
    const next = mode === 'default' && !chosen.size ? null
      : { mode: mode === 'default' ? 'default' : mode, ...(mode === 'only' || mode === 'default' ? { assistants: [...chosen] } : {}) };
    onSave(next);
  };

  const header = (
    <View style={st.head}>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10}><Feather name="x" size={19} color={c.textSecondary} /></Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[st.title, { color: c.textPrimary }]}>{t('access.title', 'Who can see this')}</Text>
        <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>{artifact?.title || ''}</Text>
      </View>
      <Pressable onPress={save} hitSlop={10} accessibilityLabel={tx('notebook.ui.accessSheet.save', 'Save')}><Feather name="check" size={20} color={c.accent} /></Pressable>
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.72} header={header}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 20, gap: 8 }}>
        {linkable(artifact) && linkHostsOf(artifact).length > 0 && (<>
          <Text style={[st.section, { color: c.textGhost }]}>{t('access.people', 'People')}</Text>
          <ShareLinkPanel artifact={artifact} />
          <Text style={[st.section, { color: c.textGhost }]}>{t('access.assistants', 'Assistants')}</Text>
        </>)}
        {MODES.map(m => (
          <Pressable key={m.id} onPress={() => setMode(m.id)}
            style={[st.mode, { borderColor: mode === m.id ? c.accent : c.border, backgroundColor: mode === m.id ? c.accentMuted : 'transparent' }]}>
            <Feather name={m.icon} size={16} color={mode === m.id ? c.accent : c.textSecondary} />
            <View style={{ flex: 1 }}>
              <Text style={[st.name, { color: c.textPrimary }]}>{m.title}</Text>
              <Text style={[st.sub, { color: c.textGhost }]}>{m.sub}</Text>
            </View>
          </Pressable>
        ))}
        {mode === 'only' && assistants.map((a) => {
          const on = chosen.has(a.id);
          return (
            <Pressable key={a.id} onPress={() => setChosen((p) => { const n = new Set(p); if (n.has(a.id)) n.delete(a.id); else n.add(a.id); return n; })}
              style={st.row}>
              <AssistantAvatar icon={a.avatarIcon || 'zap'} color={a.avatarColor || c.llm} uri={a.avatarUri} size={30} />
              <Text style={[st.name, { flex: 1, color: c.textPrimary }]} numberOfLines={1}>{a.name}</Text>
              <View style={[st.check, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : 'transparent' }]}>
                {on && <Feather name="check" size={12} color={c.bgBase} />}
              </View>
            </Pressable>
          );
        })}
        <Text style={[st.sub, { color: c.textGhost, marginTop: 4 }]}>
          {t('access.note', 'You always see everything in your Library. Forwarding an entry to an assistant also lets it see the entry.')}
        </Text>
      </ScrollView>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  title: { fontSize: 16, fontWeight: '700' },
  section: { fontSize: 12.5, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 6 },
  sub: { fontSize: 12, marginTop: 1, lineHeight: 16 },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 12 },
  name: { fontSize: 14.5, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, paddingHorizontal: 4 },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});

export default memo(AccessSheet);
