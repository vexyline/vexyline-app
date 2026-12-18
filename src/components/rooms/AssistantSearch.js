/**
 * Rooms search → ASSISTANTS (round 42 R1): yours and the public ones on your
 * hosts, found by @handle, then name, then what they do. Yours open their
 * rooms; a public one is added to your assistants (its host answers it).
 * Replaces "Find assistants" in the + menu.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import Skeleton from '../ui/Skeleton';
import { useDispatch, useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import AssistantAvatar from '../assistants/AssistantAvatar';
import { useBlobUri } from '../../services/server/useBlobUri';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { publicAssistants } from '../../services/server/serverAi';
import { contactFromPublic, publicId } from '../../features/servers/publicAssistants';
import { assistantHandle } from '../../features/people/handles';
import { rankAssistants } from '../../features/assistants/searchRank';
import { addContact } from '../../store/slices/contactsSlice';
import { notify } from '../../ui/notifyStore';

const EMPTY = [];

/** Its picture — yours from the phone, a public one's from its host (round 44 R5). */
function PubAvatar({ a, c }) {
  const remote = useBlobUri(a.avatar ? a.instanceId : null, a.avatar || null);
  return <AssistantAvatar icon={a.avatarIcon || a.icon || 'zap'} color={a.avatarColor || a.color || c.llm} uri={a.avatarUri || remote || null} size={40} />;
}

export default function AssistantSearch({ query, onOpen, bottomInset = 0 }) {
  const c = useTheme().colors;
  const t = useT();
  const dispatch = useDispatch();
  const hosts = useSelector(st => st.instances?.list || EMPTY);
  const contacts = useSelector(st => st.contacts?.contacts || EMPTY);
  const maturity = useSelector(st => st.privacy?.maturity || 0);   // round 43 M2
  const [pub, setPub] = useState(null);
  const q = String(query || '').trim();
  useEffect(() => {
    if (!q || !hosts.length) { setPub([]); return undefined; }
    let live = true;
    setPub(null);
    const id = setTimeout(() => {
      Promise.all(hosts.map(h => publicAssistants(h.id, q.replace(/^@/, ''), maturity).then(r => r.map(x => ({ ...x, instanceId: h.id, hostName: h.name }))).catch(() => [])))
        .then(all => { if (live) setPub(all.flat()); });
    }, 250);
    return () => { live = false; clearTimeout(id); };
  }, [q, hosts, maturity]);
  const mine = useMemo(() => rankAssistants(contacts.filter(x => x.type === 'assistant'), q, assistantHandle), [contacts, q]);
  // Yours made public is still yours (round 44 R5): listed once, under YOURS — never "Add".
  const others = useMemo(() => rankAssistants((pub || []).filter(p => !contacts.some(x => x.id === publicId(p.server, p.id) || x.id === p.id)), q, assistantHandle), [pub, contacts, q]);
  const add = (p) => {
    const k = contactFromPublic(p.instanceId, p, {});
    dispatch(addContact(k));
    notify({ kind: 'ok', icon: 'zap', text: t('publicAssistants.added', '{{name}} is in your assistants', { name: p.name }) });
  };
  const Row = ({ a, right, onPress }) => (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
      <PubAvatar a={a} c={c} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{a.name}</Text>
        <Text style={{ fontSize: 12.5, color: c.accent }} numberOfLines={1}>@{assistantHandle(a)}{a.serverName ? <Text style={{ color: c.textGhost }}>{`  ·  ${a.serverName}`}</Text> : null}</Text>
        {!!a.description && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{a.description}</Text>}
      </View>
      {right}
    </Pressable>
  );
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 80 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {!q && <Text style={[st.hint, { color: c.textGhost }]}>{t('rooms.searchAssistantsHint', 'Type a @handle, a name or what it does.')}</Text>}
      {!!mine.length && <Text style={[st.head, { color: c.textGhost }]}>{t('rooms.searchYours', 'YOURS')}</Text>}
      {mine.map(a => <Row key={a.id} a={a} onPress={() => onOpen(a)} right={<Feather name="chevron-right" size={17} color={c.textGhost} />} />)}
      {!!q && !!hosts.length && <Text style={[st.head, { color: c.textGhost }]}>{t('rooms.searchPublic', 'ON YOUR HOSTS')}</Text>}
      {!!q && pub === null && <Skeleton.Found rows={3} radius={20} trailing />}
      {others.map(p => (
        <Row key={`${p.instanceId}:${p.server}:${p.id}`} a={p} onPress={() => add(p)}
          right={<View style={[st.add, { backgroundColor: c.accent }]}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{t('publicAssistants.add', 'Add')}</Text></View>} />
      ))}
      {!!q && pub !== null && !mine.length && !others.length && <Text style={[st.hint, { color: c.textGhost }]}>{t('rooms.searchNoAssistants', 'No assistant matches.')}</Text>}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 9 },
  head: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4 },
  hint: { fontSize: 13, padding: 16, textAlign: 'center' },
  add: { paddingHorizontal: 14, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
