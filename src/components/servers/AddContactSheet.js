/**
 * ADD A CONTACT (round 35 S9) — someone with an account on a host you are
 * linked to (the Vexyline cloud or your own): their exact @handle there.
 * A contact is per host (accounts are), and is who you can add to servers
 * on that host straight away (Members and invites → + → Invite a contact).
 */
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { addContact } from '../../store/slices/contactsSlice';
import { findAccount } from '../../services/server/serverSync';
import { pickInstance } from '../../features/servers/serverActions';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

const EMPTY = [];
const COLORS = ['#7C6CF2', '#2EA88A', '#E0874B', '#D0567A', '#4A90D9', '#B59A2E'];

export default function AddContactSheet({ visible, onClose }) {
  const c = useTheme().colors;
  const t = useT();
  const dispatch = useDispatch();
  const hosts = useSelector(st => st.instances?.list) || EMPTY;
  const contacts = useSelector(st => st.contacts.contacts) || EMPTY;
  const [host, setHost] = useState(() => pickInstance(hosts)?.id || null);
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const add = async () => {
    const h = handle.trim().replace(/^@/, '');
    if (!h || !host || busy) return;
    setBusy(true); setError(null);
    try {
      const acct = await findAccount(host, h);
      if (!acct) { setError(t('contacts.add.notFound', 'Nobody with @{{handle}} on this host.', { handle: h })); return; }
      const me = hosts.find(x => x.id === host)?.accountId;
      if (acct.id === me) { setError(t('contacts.add.isYou', 'That is you.')); return; }
      const id = `person:${host}:${acct.id}`;
      if (contacts.some(x => x.id === id)) { setError(t('contacts.add.already', '{{name}} is already a contact.', { name: acct.displayName })); return; }
      dispatch(addContact({
        id, type: 'person', name: acct.displayName || `@${acct.handle}`, handle: acct.handle, instanceId: host, accountId: acct.id,
        avatarColor: COLORS[acct.id.length % COLORS.length], avatarIcon: 'user', createdAt: new Date().toISOString(),
      }));
      notify({ kind: 'ok', icon: 'user-check', text: t('contacts.add.done', '{{name}} added', { name: acct.displayName || acct.handle }) });
      setHandle('');
      onClose();
    } catch (e) { setError(serverText(e)); } finally { setBusy(false); }
  };
  return (
    // Round 133: on a phone it opens tall, its field near the top — the keyboard comes up in the empty space
    // below instead of the sheet jumping when the field is tapped. On the web and desktop: half height.
    <BottomSheet visible={visible} onClose={onClose} snapTo={Platform.OS === 'web' ? 0.5 : 0.9} expandable={Platform.OS === 'web'} eager>
      <View style={st.pad}>
        <Text style={{ fontSize: 17, fontWeight: '800', color: c.textPrimary }}>{t('rooms.addContact', 'Add contact')}</Text>
        <Text style={{ fontSize: 13, lineHeight: 18, color: c.textSecondary }}>{t('contacts.add.body', 'Their @handle on a host you are linked to. Then you can add them to your servers there.')}</Text>
        {hosts.length > 1 && (
          <View style={st.chips}>
            {hosts.map(h => (
              <Pressable key={h.id} onPress={() => setHost(h.id)} accessibilityRole="radio" accessibilityState={{ selected: host === h.id }}
                style={[st.chip, { borderColor: host === h.id ? c.accent : c.border, backgroundColor: host === h.id ? c.accentMuted : 'transparent' }]}>
                <Feather name={h.mode === 'hosted' ? 'cloud' : 'hard-drive'} size={13} color={host === h.id ? c.accent : c.textSecondary} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: host === h.id ? c.accent : c.textSecondary }}>{h.name}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={[st.field, { borderColor: c.border }]}>
          <Text style={{ fontSize: 16, color: c.textGhost }}>@</Text>
          <TextInput value={handle} onChangeText={(v) => { setHandle(v); setError(null); }} autoCapitalize="none" autoCorrect={false}
            placeholder={t('contacts.add.placeholder', 'handle')} placeholderTextColor={c.textGhost} style={{ flex: 1, fontSize: 16, color: c.textPrimary }}
            returnKeyType="done" onSubmitEditing={add} />
        </View>
        {!!error && <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text>}
        <Pressable onPress={add} disabled={!handle.trim() || busy} style={({ pressed }) => [st.cta, { backgroundColor: c.accent, opacity: handle.trim() ? 1 : 0.5 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('contacts.add.find', 'Find and add')}</Text>}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14 },
  cta: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
