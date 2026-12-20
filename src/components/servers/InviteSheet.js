/**
 * INVITE to a server (round 35 S3) — ONE bottom sheet with views and a ‹ back
 * icon, never a second sheet:
 *
 *   menu       invite an assistant · invite a contact · invite link
 *   assistant  your assistants (search) → added to the server (ADD_ASSISTANTS)
 *   contact    people you know on the same host (search) → added at once (MANAGE_INVITES)
 *   link       a 7-day link + QR (regenerate), and the server's permanent link
 *              (shown again; replace it) — only with MANAGE_INVITES
 *
 * `start` opens straight on a view (the Rooms add menu does that).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput, ActivityIndicator, ScrollView } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import AssistantAvatar from '../assistants/AssistantAvatar';
import QrCode from './QrCode';
import QrActions from './QrActions';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { can, createInvite, permanentInvite, addMember, addServerAssistant, membersOf, useServerMembers } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import { t as tx } from '../../i18n';

const EMPTY = [];

export default function InviteSheet({ server, visible, onClose, start = 'menu' }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const [view, setView] = useState(start);
  const [q, setQ] = useState('');
  useEffect(() => { if (visible) { setView(start || 'menu'); setQ(''); } }, [visible, start]);
  const go = useCallback((v) => { setQ(''); setView(v); }, []);
  if (!server) return null;
  const titles = {
    menu: t('servers.invite.title', 'Invite to {{name}}', { name: server.name }),
    assistant: t('servers.invite.assistant', 'Invite an assistant'),
    contact: t('servers.invite.contact', 'Invite a contact'),
    link: t('servers.invite.link', 'Invite link'),
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={view === 'menu' ? 0.42 : 0.72} eager>
      <View style={st.head}>
        {view !== 'menu' ? (
          <Pressable onPress={() => go('menu')} hitSlop={10} style={st.back} accessibilityRole="button" accessibilityLabel={t('common.back', 'Back')}>
            <Feather name="chevron-left" size={22} color={c.textPrimary} />
          </Pressable>
        ) : <View style={st.back} />}
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{titles[view]}</Text>
        <View style={st.back} />
      </View>
      {view === 'menu' && <Menu server={server} c={c} t={t} go={go} />}
      {view === 'assistant' && <AssistantList server={server} c={c} t={t} q={q} setQ={setQ} />}
      {view === 'contact' && <ContactList server={server} c={c} t={t} q={q} setQ={setQ} />}
      {view === 'link' && <LinkView server={server} c={c} t={t} />}
    </BottomSheet>
  );
}

function Menu({ server, c, t, go }) {
  const items = [
    { id: 'assistant', icon: 'zap', label: t('servers.invite.assistant', 'Invite an assistant'), hint: t('servers.invite.assistantHint', 'One of yours — your devices answer for it'), ok: can(server, 'ADD_ASSISTANTS') },
    { id: 'contact', icon: 'user-plus', label: t('servers.invite.contact', 'Invite a contact'), hint: t('servers.invite.contactHint', 'Someone on the same host joins at once'), ok: can(server, 'MANAGE_INVITES') },
    { id: 'link', icon: 'link', label: t('servers.invite.link', 'Invite link'), hint: t('servers.invite.linkHint', 'A link or QR code anyone can use'), ok: can(server, 'MANAGE_INVITES') },
  ];
  return (
    <View style={st.pad}>
      {items.map(x => (
        <Pressable key={x.id} disabled={!x.ok} onPress={() => go(x.id)} accessibilityRole="button" accessibilityState={{ disabled: !x.ok }}
          style={({ pressed }) => [st.item, { opacity: x.ok ? 1 : 0.45 }, pressed && { backgroundColor: c.bgElevated }]}>
          <View style={[st.icon, { backgroundColor: c.accentMuted }]}><Feather name={x.icon} size={17} color={c.accent} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }}>{x.label}</Text>
            <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{x.ok ? x.hint : t('servers.invite.noRight', 'You may not do this here')}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={c.textGhost} />
        </Pressable>
      ))}
    </View>
  );
}

function Search({ c, t, q, setQ }) {
  return (
    <View style={[st.search, { backgroundColor: c.bgElevated }]}>
      <Feather name="search" size={15} color={c.textGhost} />
      <TextInput value={q} onChangeText={setQ} placeholder={t('common.search', 'Search')} placeholderTextColor={c.textGhost}
        style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} returnKeyType="search" />
      {!!q && <Pressable accessibilityRole="button" accessibilityLabel={tx('common.clear', 'Clear')} onPress={() => setQ('')} hitSlop={8}><Feather name="x" size={15} color={c.textGhost} /></Pressable>}
    </View>
  );
}

const match = (q, ...parts) => { const s = q.trim().toLowerCase(); return !s || parts.some(p => String(p || '').toLowerCase().includes(s)); };

function AssistantList({ server, c, t, q, setQ }) {
  const contacts = useSelector(st => st.contacts.contacts) || EMPTY;
  const [busy, setBusy] = useState(null);
  const inServer = useMemo(() => new Set((server.assistants || []).map(a => a.id)), [server.assistants]);
  const list = contacts.filter(a => a.type === 'assistant' && match(q, a.name, a.description));
  const add = async (a) => {
    setBusy(a.id);
    try { await addServerAssistant(server, a); notify({ kind: 'ok', icon: 'zap', text: t('servers.invite.assistantAdded', '{{name}} is in {{server}}', { name: a.name, server: server.name }) }); }
    catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); }
    finally { setBusy(null); }
  };
  return (
    <View style={{ flex: 1 }}>
      <Search c={c} t={t} q={q} setQ={setQ} />
      <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
        {!list.length && <Text style={[st.empty, { color: c.textGhost }]}>{t('servers.invite.noAssistants', 'No assistants match.')}</Text>}
        {list.map(a => {
          const there = inServer.has(a.id);
          return (
            <Pressable key={a.id} disabled={there || !!busy} onPress={() => add(a)} style={({ pressed }) => [st.item, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
              <AssistantAvatar icon={a.avatarIcon || 'zap'} color={a.avatarColor || c.llm} uri={a.avatarUri} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{a.name}</Text>
                {!!a.description && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{a.description}</Text>}
              </View>
              {busy === a.id ? <ActivityIndicator color={c.accent} />
                : there ? <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.textGhost }}>{t('servers.invite.already', 'In the server')}</Text>
                  : <Feather name="plus-circle" size={20} color={c.accent} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function ContactList({ server, c, t, q, setQ }) {
  const contacts = useSelector(st => st.contacts.contacts) || EMPTY;
  const servers = useSelector(st => st.contacts.servers) || EMPTY;
  const members = useServerMembers(server.id);
  const [busy, setBusy] = useState(null);
  // People you know ON THE SAME HOST: contacts added there, and people from your other servers there.
  const people = useMemo(() => {
    const here = new Set(members.map(m => m.id));
    const seen = new Map();
    for (const p of contacts) if (p.type === 'person' && p.instanceId === server.instanceId && p.accountId) seen.set(p.accountId, { id: p.accountId, name: p.name, handle: p.handle });
    for (const sv of servers) {
      if (sv.instanceId !== server.instanceId || sv.id === server.id) continue;
      for (const m of membersOf(sv.id)) if (!seen.has(m.id)) seen.set(m.id, { id: m.id, name: m.displayName || `@${m.handle}`, handle: m.handle, via: sv.name });
    }
    return [...seen.values()].map(p => ({ ...p, there: here.has(p.id) }));
  }, [contacts, servers, members, server.id, server.instanceId]);
  const list = people.filter(p => match(q, p.name, p.handle));
  const add = async (p) => {
    setBusy(p.id);
    try {
      const added = await addMember(server, p.id);
      notify({ kind: 'ok', icon: 'user-check', text: added ? t('servers.invite.contactAdded', '{{name}} joined {{server}}', { name: p.name, server: server.name }) : t('servers.invite.already', 'In the server') });
    } catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); }
    finally { setBusy(null); }
  };
  return (
    <View style={{ flex: 1 }}>
      <Search c={c} t={t} q={q} setQ={setQ} />
      <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
        {!list.length && (
          <Text style={[st.empty, { color: c.textGhost }]}>
            {people.length ? t('servers.invite.noMatch', 'Nobody matches.') : t('servers.invite.noContacts', 'No contacts on this host yet. Add one in Rooms → Add → Add contact, or share an invite link.')}
          </Text>
        )}
        {list.map(p => (
          <Pressable key={p.id} disabled={p.there || !!busy} onPress={() => add(p)} style={({ pressed }) => [st.item, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
            <View style={[st.icon, { backgroundColor: c.accentMuted, borderRadius: 18 }]}>
              <Text style={{ color: c.accent, fontWeight: '800' }}>{String(p.name || '?').replace('@', '').slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{p.name}</Text>
              <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>
                {[p.handle ? `@${p.handle}` : null, p.via ? t('servers.invite.via', 'from {{name}}', { name: p.via }) : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {busy === p.id ? <ActivityIndicator color={c.accent} />
              : p.there ? <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.textGhost }}>{t('servers.invite.already', 'In the server')}</Text>
                : <Feather name="plus-circle" size={20} color={c.accent} />}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function LinkView({ server, c, t }) {
  const [kind, setKind] = useState('temp');
  const [links, setLinks] = useState({ temp: null, perm: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const make = useCallback(async (k, fresh = false) => {
    setBusy(true); setError(null);
    try {
      const r = k === 'perm' ? await permanentInvite(server, { fresh }) : await createInvite(server, {});
      setLinks(cur => ({ ...cur, [k]: r.link }));
    } catch (e) { setError(serverText(e)); }
    finally { setBusy(false); }
  }, [server]);
  useEffect(() => { if (!links[kind]) make(kind); }, [kind]);   // eslint-disable-line react-hooks/exhaustive-deps
  const link = links[kind];
  return (
    <ScrollView contentContainerStyle={[st.pad, { gap: 12 }]}>
      <View style={st.tabs}>
        {[{ id: 'temp', label: t('servers.invite.days7', '7 days') }, { id: 'perm', label: t('servers.invite.permanent', 'Permanent') }].map(x => (
          <Pressable key={x.id} onPress={() => setKind(x.id)} style={[st.tab, { borderColor: kind === x.id ? c.accent : c.border, backgroundColor: kind === x.id ? c.accentMuted : 'transparent' }]} accessibilityRole="tab" accessibilityState={{ selected: kind === x.id }}>
            <Text style={{ fontWeight: '700', color: kind === x.id ? c.accent : c.textSecondary }}>{x.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textSecondary }}>
        {kind === 'perm'
          ? t('servers.invite.permHint', 'The server\'s one permanent link — it never runs out. Replace it if it reached the wrong people; new 7-day links can still be made.')
          : t('servers.invite.tempHint', 'They scan this in Rooms → + → Join a server (or open the link). Works for 7 days.')}
      </Text>
      <View style={{ minHeight: 200, alignItems: 'center', justifyContent: 'center' }}>
        {busy && !link ? <ActivityIndicator color={c.accent} /> : link ? <QrCode value={link} size={190} /> : null}
      </View>
      {!!link && <Text selectable style={{ fontSize: 11.5, color: c.textGhost, textAlign: 'center' }} numberOfLines={2}>{link}</Text>}
      {!!link && <QrActions link={link} name="vexyline-invite" title={server.name} c={c} t={t} onError={setError} />}
      {!!error && <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text>}
      <Pressable onPress={() => make(kind, kind === 'perm')} disabled={busy} style={({ pressed }) => [st.line, { borderColor: c.border }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
        {busy ? <ActivityIndicator color={c.accent} /> : <Feather name="refresh-cw" size={15} color={c.accent} />}
        <Text style={{ fontWeight: '700', color: c.textPrimary }}>{kind === 'perm' ? t('servers.invite.replacePerm', 'Replace the permanent link') : t('servers.invite.regenerate', 'New link')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 6 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  pad: { paddingHorizontal: 16, paddingBottom: 28 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 20, paddingHorizontal: 14, marginHorizontal: 16, marginBottom: 6 },
  empty: { fontSize: 13.5, textAlign: 'center', paddingVertical: 24, lineHeight: 19 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', gap: 8, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
