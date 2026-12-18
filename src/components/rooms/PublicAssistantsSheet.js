/**
 * FIND ASSISTANTS (round 39 S7): the public assistants of the servers on your
 * linked hosts — search, see whose server, add one to your assistants (it
 * shows in the Rooms bar). Those that allow it can be asked with your own
 * provider instead of the server's.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import AssistantAvatar from '../assistants/AssistantAvatar';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { publicAssistants } from '../../services/server/serverAi';
import { contactFromPublic, publicId } from '../../features/servers/publicAssistants';
import { addContact } from '../../store/slices/contactsSlice';
import { notify } from '../../ui/notifyStore';

const EMPTY = [];

export default function PublicAssistantsSheet({ onClose }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const dispatch = useDispatch();
  const hosts = useSelector(st => st.instances?.list || EMPTY);
  const have = useSelector(st => st.contacts?.contacts || EMPTY);
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  useEffect(() => {
    let live = true;
    const id = setTimeout(() => {
      Promise.all(hosts.map(h => publicAssistants(h.id, q).then(r => r.map(x => ({ ...x, instanceId: h.id, hostName: h.name }))).catch(() => [])))
        .then(all => { if (live) setList(all.flat()); });
    }, 250);
    return () => { live = false; clearTimeout(id); };
  }, [q, hosts]);
  const add = (p, useOwn) => {
    dispatch(addContact(contactFromPublic(p.instanceId, p, { useOwn })));
    notify({ kind: 'ok', icon: 'zap', text: t('publicAssistants.added', '{{name}} is in your assistants', { name: p.name }) });
  };
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.75} eager avoidKeyboard
      header={<View style={[st.pad, { paddingBottom: 0 }]}><Text style={[st.title, { color: c.textPrimary }]}>{t('publicAssistants.title', 'Find assistants')}</Text></View>}>
      <View style={st.pad}>
        <TextInput value={q} onChangeText={setQ} placeholder={t('publicAssistants.search', 'Search by name or server')} placeholderTextColor={c.textGhost}
          autoCorrect={false} style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
      </View>
      <ScrollView contentContainerStyle={[st.pad, { paddingTop: 0 }]} keyboardShouldPersistTaps="handled">
        {!hosts.length && <Text style={{ color: c.textGhost }}>{t('publicAssistants.noHost', 'Link a host first: public assistants live on hosts (Settings → Devices and Connections).')}</Text>}
        {list === null && !!hosts.length && <ActivityIndicator color={c.accent} />}
        {list?.length === 0 && <Text style={{ color: c.textGhost }}>{t('publicAssistants.none', 'No public assistants found.')}</Text>}
        {(list || []).map(p => {
          const added = have.some(x => x.id === publicId(p.server, p.id));
          return (
            <View key={`${p.instanceId}:${p.server}:${p.id}`} style={[st.row, { borderColor: c.border }]}>
              <AssistantAvatar icon={p.icon || 'zap'} color={p.color || c.llm} size={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{p.name}</Text>
                <Text style={{ fontSize: 12.5, color: c.textGhost }} numberOfLines={1}>{t('publicAssistants.from', 'from {{server}} · {{host}}', { server: p.serverName || '?', host: p.hostName })}</Text>
                {!!p.description && <Text style={{ fontSize: 13, color: c.textSecondary }} numberOfLines={2}>{p.description}</Text>}
                {!added && p.ownProvider && (
                  <Pressable onPress={() => add(p, true)} hitSlop={6}><Text style={{ fontSize: 12.5, color: c.accent, fontWeight: '600' }}>{t('publicAssistants.addOwn', 'Add, answered with my provider')}</Text></Pressable>
                )}
              </View>
              {added ? <Feather name="check" size={18} color={c.accent} /> : (
                <Pressable onPress={() => add(p, false)} style={[st.add, { backgroundColor: c.accent }]} accessibilityRole="button">
                  <Text style={{ color: '#fff', fontWeight: '700' }}>{t('publicAssistants.add', 'Add')}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
        <Text style={{ fontSize: 12, color: c.textGhost, marginTop: 6 }}>
          {t('publicAssistants.note', 'A public assistant answers on its host, with its server\'s provider — your messages to it go to that host. Some let you use your own provider instead: then it answers on this phone.')}
        </Text>
      </ScrollView>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12, gap: 10 },
  title: { fontSize: 17, fontWeight: '700' },
  input: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 10 },
  add: { paddingHorizontal: 14, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
