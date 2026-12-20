/**
 * A server's info (round 33 S5; round 42 H1/H2) — from its avatar and name
 * in the header. Drawn like every profile (EntitySheetKit ProfileHero): its
 * HEADER picture (or colour), avatar, name, #handle, description; members,
 * rooms, spaces; the host it lives on. No "Server" label — it is plain from
 * the look. ⋯ opens its actions IN this sheet (‹ back): edit (name, handle,
 * description, avatar, header picture, open to join), notifications, members
 * and invites, copy the join link.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { Image } from '../../ui/LiveImage';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import BottomSheet from '../ui/BottomSheet';
import { Toggle } from '../settings/SettingsPrimitives';
import { ProfileHero, SheetHead, ActionRow, Stats, Stat, sheetStyles, SheetScroll, Badge } from '../sheets/EntitySheetKit';
import { levelLabel } from '../../features/servers/maturity';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { can, updateServerInfo, useServerMembers, setServerAvatar, setServerBanner, updateServerIdentity } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { useHostDown } from '../../services/server/instances';
import { useBlobUri } from '../../services/server/useBlobUri';
import { pickPicture } from '../../services/media/prepareImage';
import { NotifyView } from '../people/UserProfileSheet';
import { usePeoplePrefs, mutedUntil } from '../../features/people/peoplePrefs';
import ServerAvatar from './ServerAvatar';
import { notify } from '../../ui/notifyStore';

export default function ServerInfoSheet({ server, onClose, onMembers }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const host = useSelector(st => (st.instances?.list || []).find(x => x.id === server?.instanceId)) || null;
  const roomCount = useSelector(st => (st.rooms?.rooms || []).filter(r => r.serverId === server?.id).length);
  const members = useServerMembers(server?.id || null);
  const editable = can(server, 'MANAGE_SERVER');
  const offline = useHostDown(server?.instanceId);
  const bannerUri = useBlobUri(server?.instanceId, server?.banner || null);
  const [view, setView] = useState('main');   // main | actions | edit | notify
  const [name, setName] = useState(server?.name || '');
  const [desc, setDesc] = useState(server?.description || '');
  const [handle, setHandle] = useState(server?.handle || '');
  const [busy, setBusy] = useState(false);
  const [picBusy, setPicBusy] = useState(false);
  const [grow, setGrow] = useState(0);
  usePeoplePrefs();
  useEffect(() => { setName(server?.name || ''); setDesc(server?.description || ''); setHandle(server?.handle || ''); }, [server?.id, server?.name, server?.description, server?.handle]);
  if (!server) return null;
  const fail = (e) => notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message || String(e) });
  const cleanHandle = handle.trim().replace(/^#/, '').toLowerCase();
  const dirty = editable && (name.trim() !== (server.name || '') || desc.trim() !== (server.description || '') || cleanHandle !== (server.handle || ''));
  const save = async () => {
    if (!dirty || busy || !name.trim()) return;
    setBusy(true);
    try {
      await updateServerInfo(server, { name: name.trim(), description: desc.trim() });
      if (cleanHandle !== (server.handle || '')) await updateServerIdentity(server, { handle: cleanHandle });
      notify({ kind: 'ok', icon: 'check', text: t('servers.info.saved', 'Saved') });
      setView('main');
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const pickBanner = async () => {
    const uri = await pickPicture('header');
    if (!uri) return;
    setPicBusy(true);
    try { await setServerBanner(server, uri); } catch (e) { fail(e); } finally { setPicBusy(false); }
  };
  const joinLink = server.handle && host?.url ? `vexyline://join?url=${encodeURIComponent(host.url)}&s=${encodeURIComponent(server.handle)}` : null;
  const notifyKey = `server:${server.id}`;
  const muted = !!mutedUntil(notifyKey);

  // What one does with a server — in the sheet itself (round 162: its lower half was empty, these sat
  // behind ⋯), and still under ⋯.
  const actions = (
    <>
      {!!onMembers && <ActionRow c={c} icon="users" label={t('rooms.serverManage', 'Members and invites')} onPress={onMembers} />}
      {editable && <ActionRow c={c} icon="edit-3" label={t('servers.info.edit', 'Edit server')} hint={t('servers.info.editHint', 'Name, #handle, description, pictures')} onPress={() => setView('edit')} />}
      <ActionRow c={c} icon={muted ? 'bell-off' : 'bell'} label={t('people.notifications', 'Notifications')} onPress={() => setView('notify')} />
      {!!joinLink && server.open && (
        <ActionRow c={c} icon="link" label={t('servers.info.copyJoin', 'Copy the join link')}
          onPress={() => { Clipboard.setStringAsync(joinLink).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('servers.copied', 'Link copied') }); }} />
      )}
    </>
  );

  const header = view === 'main' ? (
    <ProfileHero c={c} t={t} color={server.avatarColor || c.accent} bannerUri={bannerUri}
      name={server.name} nameIcon={muted ? 'bell-off' : null}
      kind={server.handle ? `#${server.handle}` : null}
      // Tap the #handle: copied, quietly (round 50 — no pill over the sheet).
      onKind={server.handle ? () => { Clipboard.setStringAsync(`#${server.handle}`).catch(() => {}); } : null}
      description={server.description || null}
      // Mature content (round 43 M2): a neutral mark with its level.
      badges={server.maturity > 0 ? <Badge c={c} icon="eye-off" text={levelLabel(server.maturity)} /> : null}
      onMore={() => setView('actions')} onClose={onClose}
      avatar={<View style={[st.avatarRing, { borderColor: c.bgBase, backgroundColor: c.bgBase }]}><ServerAvatar server={server} size={72} status /></View>} />
  ) : (
    <SheetHead c={c} t={t} onBack={() => setView(view === 'edit' || view === 'notify' ? 'actions' : 'main')}
      title={view === 'notify' ? t('people.notifications', 'Notifications') : view === 'edit' ? t('servers.info.edit', 'Edit server') : server.name} />
  );

  return (
    <BottomSheet visible onClose={onClose} snapTo={0.66} eager expandRequest={grow} header={header}>
      {view === 'main' && (
        <SheetScroll style={[sheetStyles.pad, { gap: 14 }]}>
          <Stats>
            <Stat c={c} value={String(members.length || '—')} label={t('servers.info.members', 'members')} onPress={onMembers || null} />
            <Stat c={c} value={String(roomCount)} label={t('servers.info.rooms', 'rooms')} />
            <Stat c={c} value={String((server.spaces || []).length)} label={t('servers.info.spaces', 'spaces')} />
          </Stats>
          {offline && (
            <View style={st.line}>
              <Feather name="wifi-off" size={14} color={c.danger} />
              <Text style={{ flex: 1, fontSize: 13, color: c.danger }}>{t('servers.info.offline', 'Not connected to its host — what you send waits until it is back')}</Text>
            </View>
          )}
          <View style={st.line}>
            <Feather name="hard-drive" size={14} color={c.textGhost} />
            <Text style={{ flex: 1, fontSize: 13, color: c.textSecondary }} numberOfLines={2}>
              {t('servers.info.host', 'Lives on {{host}}', { host: host?.name || host?.url || t('servers.host', 'host') })}
              {' · '}{server.isOwner ? t('servers.space.youOwn', 'You own this server') : t('servers.space.member', 'You are a member')}
            </Text>
          </View>
          <View>{actions}</View>
        </SheetScroll>
      )}

      {view === 'actions' && <View style={sheetStyles.pad}>{actions}</View>}

      {view === 'notify' && <NotifyView c={c} t={t} name={server.name} keyName={notifyKey} until={mutedUntil(notifyKey)} />}

      {view === 'edit' && (
        <ScrollView contentContainerStyle={[sheetStyles.pad, { gap: 14 }]} keyboardShouldPersistTaps="handled">
          <View style={st.head}>
            <ServerAvatar server={server} size={64} onEdit={(uri) => setServerAvatar(server, uri).catch(fail)} />
            <TextInput value={name} onChangeText={setName} onFocus={() => setGrow(g => g + 1)} maxLength={60}
              style={[st.nameInput, { flex: 1, color: c.textPrimary, borderColor: c.border }]} accessibilityLabel={t('room.new.name', 'Name')} />
          </View>
          {/* Its header picture (round 42 H1): resized on this phone before it goes up. */}
          {/* The header picture itself in the button (round 50): a strip of it, darkened under the words. */}
          <Pressable onPress={pickBanner} disabled={picBusy} style={[st.banner, { borderColor: c.border, backgroundColor: server.avatarColor || c.accent, overflow: 'hidden' }]} accessibilityRole="button">
            {!!bannerUri && <Image source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
            {!!bannerUri && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.38)' }]} />}
            {picBusy ? <ActivityIndicator color="#fff" /> : (<>
              <Feather name="image" size={18} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700' }}>{server.banner ? t('servers.info.changeBanner', 'Change the header picture') : t('servers.info.addBanner', 'Add a header picture')}</Text>
            </>)}
          </Pressable>
          {!!server.banner && (
            <Pressable onPress={() => setServerBanner(server, null).catch(fail)} style={st.line} accessibilityRole="button">
              <Feather name="x" size={14} color={c.danger} />
              <Text style={{ color: c.danger, fontSize: 13 }}>{t('servers.info.removeBanner', 'Remove the header picture')}</Text>
            </Pressable>
          )}
          <View style={[st.handleRow, { borderColor: c.border }]}>
            <Text style={{ fontSize: 16, color: c.textGhost }}>#</Text>
            <TextInput value={handle.replace(/^#/, '')} onChangeText={setHandle} onFocus={() => setGrow(g => g + 1)} autoCapitalize="none" autoCorrect={false} maxLength={32}
              placeholder={t('servers.info.handlePlaceholder', 'handle (letters, digits, - _)')} placeholderTextColor={c.textGhost} style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} />
          </View>
          <TextInput value={desc} onChangeText={setDesc} onFocus={() => setGrow(g => g + 1)} multiline maxLength={400}
            placeholder={t('servers.info.descPlaceholder', 'What this server is for (members see it here)')} placeholderTextColor={c.textGhost}
            style={[st.desc, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
          {!!server.handle && (
            <View style={st.line}>
              <Feather name="unlock" size={14} color={c.textGhost} />
              <Text style={{ flex: 1, fontSize: 13, color: c.textSecondary }}>{t('servers.info.openJoin', 'Anyone on this host may join by #{{handle}}', { handle: server.handle })}</Text>
              <Toggle value={!!server.open} onValueChange={(v) => updateServerIdentity(server, { open: v }).catch(fail)} />
            </View>
          )}
          <Pressable onPress={save} disabled={!dirty || busy} style={[st.save, { backgroundColor: c.accent, opacity: dirty ? 1 : 0.4 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('common.save', 'Save')}</Text>}
          </Pressable>
        </ScrollView>
      )}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  avatarRing: { alignSelf: 'flex-start', borderWidth: 5, borderRadius: 41 },
  handleRow: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  nameInput: { fontSize: 19, fontWeight: '800', borderBottomWidth: 1, paddingVertical: 2 },
  desc: { minHeight: 70, borderWidth: 1, borderRadius: 12, padding: 10, fontSize: 14.5, textAlignVertical: 'top' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  banner: { height: 96, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  save: { height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
});
