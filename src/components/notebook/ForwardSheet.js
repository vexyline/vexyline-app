import { messageStore } from '../../db/store';
/**
 * Forward a Notebook entry (Telegram-style): search, pick one or more
 * conversations or assistants, send. The entry itself goes, not a copy
 * (features/notebook/forward.js); each recipient assistant gets access.
 */
import { t as tx } from '../../i18n';
import React, { memo, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, FlatList, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import BottomSheet from '../ui/BottomSheet';
import AssistantAvatar from '../assistants/AssistantAvatar';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import { cmp } from '../../utils/compare';

const EMPTY = [];

function ForwardSheet({ visible, artifact, onClose, onSend }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: false });
  const c = theme.colors;
  const rooms = useSelector(st => st.rooms.rooms) || EMPTY;
  const contacts = useSelector(st => st.contacts.contacts) || EMPTY;
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  // 20 at a time, more near the end (search looks through all of them).
  const [limit, setLimit] = useState(20);

  // Conversations first (with their assistant), then assistants you have no
  // conversation with (forwarding to them = sharing access).
  const targets = useMemo(() => {
    const assistants = contacts.filter(x => x.type === 'assistant');
    const byId = new Map(assistants.map(a => [a.id, a]));
    // Most recent conversation first: by its last message (the list's previews), else when it changed.
    const lastAt = (r) => String(messageStore.preview(r.id)?.createdAt || r.updatedAt || r.createdAt || '');
    const recent = rooms.filter(r => !r.draft).slice().sort((a, b) => cmp(lastAt(b), lastAt(a)));
    const roomRows = recent.map((r) => {
      const a = byId.get(r.assistantId);
      return { key: `room:${r.id}`, kind: 'room', roomId: r.id, assistantId: r.assistantId || null, title: r.title || a?.name || r.code || 'Conversation', sub: a ? `with ${a.name}` : 'conversation', avatar: a };
    });
    const withRoom = new Set(rooms.map(r => r.assistantId).filter(Boolean));
    const asstRows = assistants.filter(a => !withRoom.has(a.id)).map(a => ({
      key: `asst:${a.id}`, kind: 'assistant', assistantId: a.id, title: a.name, sub: 'share with this assistant', avatar: a,
    }));
    const q = query.trim().toLowerCase();
    return [...roomRows, ...asstRows].filter(x => !q || `${x.title} ${x.sub}`.toLowerCase().includes(q));
  }, [rooms, contacts, query]);

  const toggle = (k) => setPicked((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const send = () => {
    const chosen = targets.filter(x => picked.has(x.key));
    if (!chosen.length) return;
    onSend(chosen);
    setPicked(new Set());
    setQuery('');
  };

  const header = (
    <View style={st.head}>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10}><Feather name="x" size={19} color={c.textSecondary} /></Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[st.title, { color: c.textPrimary }]}>{t('forward.title', 'Forward')}</Text>
        <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>{artifact?.title || ''}</Text>
      </View>
      <Pressable onPress={send} disabled={!picked.size} hitSlop={10}
        style={[st.sendBtn, { backgroundColor: picked.size ? c.accent : c.border }]} accessibilityLabel={tx('notebook.ui.forwardSheet.send', 'Send')}>
        <Feather name="send" size={15} color={picked.size ? c.bgBase : c.textGhost} />
        {picked.size > 1 && <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 12 }}>{picked.size}</Text>}
      </Pressable>
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.75} header={header}>
      <View style={[st.search, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
        <Feather name="search" size={15} color={c.textGhost} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t('forward.search', 'Search by name')}
          placeholderTextColor={c.textGhost} style={{ flex: 1, fontSize: 14, color: c.textPrimary }} />
      </View>
      <FlatList
        data={targets.slice(0, limit)}
        onEndReached={() => setLimit(l => (l < targets.length ? l + 20 : l))}
        onEndReachedThreshold={0.4}
        initialNumToRender={12}
        windowSize={7}
        keyExtractor={x => x.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        renderItem={({ item }) => {
          const on = picked.has(item.key);
          return (
            <Pressable onPress={() => toggle(item.key)} style={({ pressed }) => [st.row, pressed && { opacity: 0.7 }]}>
              {item.avatar
                ? <AssistantAvatar icon={item.avatar.avatarIcon || 'zap'} color={item.avatar.avatarColor || c.llm} uri={item.avatar.avatarUri} size={38} />
                : <View style={[st.roomIcon, { backgroundColor: c.bgElevated }]}><Feather name="message-square" size={16} color={c.textSecondary} /></View>}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.name, { color: c.textPrimary }]} numberOfLines={1}>{item.title}</Text>
                <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>{item.sub}</Text>
              </View>
              <View style={[st.check, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : 'transparent' }]}>
                {on && <Feather name="check" size={13} color={c.bgBase} />}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={[st.sub, { color: c.textGhost, padding: 16, textAlign: 'center' }]}>{t('forward.none', 'Nothing matches.')}</Text>}
      />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 1 },
  sendBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 40 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  roomIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '600' },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});

export default memo(ForwardSheet);
