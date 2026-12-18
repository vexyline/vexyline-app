/**
 * A server's MEMBERS (round 35 S3): search in the header, + (the invite
 * sheet), tap a member → their sheet (roles, remove) — like an assistant's.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { useTheme } from '../../theme';
import SettingsPage from '../../components/settings/SettingsPage';
import { Card, Footnote } from '../../components/settings/SettingsPrimitives';
import { PillButton } from '../../components/chrome/BarKit';
import Skeleton from '../../components/ui/Skeleton';
import InviteSheet from '../../components/servers/InviteSheet';
import MemberSheet from '../../components/servers/MemberSheet';
import { can, members, useServerMembers, useServerRoles } from '../../services/server/serverSync';

export default function ServerMembersScreen({ route }) {
  const t = useT();
  const theme = useTheme();
  const c = theme.colors;
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId)) || null;
  const me = useSelector(st => (st.instances?.list || []).find(x => x.id === server?.instanceId)?.accountId) || null;
  const list = useServerMembers(serverId);
  const roles = useServerRoles(serverId);
  const [loaded, setLoaded] = useState(list.length > 0);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [inviting, setInviting] = useState(false);
  useFocusEffect(useCallback(() => { if (server) members(server).finally(() => setLoaded(true)).catch(() => {}); }, [server]));
  const roleName = useMemo(() => new Map(roles.map(r => [r.id, r])), [roles]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? list.filter(m => `${m.displayName} ${m.handle}`.toLowerCase().includes(s)) : list;
  }, [list, q]);
  if (!server) return <SettingsPage title={t('servers.people.members', 'Members')} icon="users"><Footnote>{t('servers.gone', 'This server is not here any more.')}</Footnote></SettingsPage>;
  const canAdd = can(server, 'MANAGE_INVITES') || can(server, 'ADD_ASSISTANTS');
  const openMember = (m) => setOpen({ accountId: m.id, name: m.displayName || `@${m.handle}`, handle: m.handle, isOwner: m.isOwner, joinedAt: m.joinedAt, roles: m.roles || [] });
  return (
    <SettingsPage
      title={t('servers.people.members', 'Members')}
      subtitle={t('servers.people.count', '{{n}} member(s)', { n: list.length })}
      icon="users"
      search={{ value: q, onChange: setQ, placeholder: t('servers.people.search', 'Search members') }}
      right={canAdd ? <PillButton theme={theme} icon="plus" label={t('servers.invite.open', 'Invite')} onPress={() => setInviting(true)} /> : null}
    >
      <Card>
        {!loaded && !list.length && <View style={{ padding: 8 }}><Skeleton.Rows rows={5} rowH={52} avatar={36} avatarRadius={18} /></View>}
        {loaded && !shown.length && <Text style={{ padding: 16, color: c.textGhost, textAlign: 'center' }}>{t('servers.invite.noMatch', 'Nobody matches.')}</Text>}
        {shown.map(m => (
          <Pressable key={m.id} onPress={() => openMember(m)} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
            <View style={[st.avatar, { backgroundColor: c.accentMuted }]}>
              <Text style={{ color: c.accent, fontWeight: '800' }}>{String(m.displayName || m.handle || '?').slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>
                {m.displayName || `@${m.handle}`}{m.id === me ? ` · ${t('servers.space.you', 'you')}` : ''}
              </Text>
              <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>
                {[`@${m.handle}`, m.isOwner ? t('servers.owner', 'owner') : null, ...(m.roles || []).map(r => roleName.get(r)?.name).filter(Boolean)].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.textGhost} />
          </Pressable>
        ))}
      </Card>
      {!!open && <MemberSheet member={open} server={server} onClose={() => setOpen(null)} />}
      <InviteSheet server={server} visible={inviting} onClose={() => setInviting(false)} />
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
