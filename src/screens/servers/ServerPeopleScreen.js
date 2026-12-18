/**
 * Server settings → MEMBERS AND INVITES (round 35 S3): its own screen.
 *
 *   Members            → the members screen (search, tap → member sheet)
 *   Blocked users      banned people (unban) — roles are in the server's settings,
 *                      assistants have their own screen (round 36)
 *   Invite links       the open ones (revoke) and the permanent link
 *
 * The header's + opens the ONE invite sheet (assistant · contact · link).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Text, View, ActivityIndicator } from 'react-native';
import { useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import { useT } from '../../i18n/useT';
import { useTheme } from '../../theme';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import { PillButton } from '../../components/chrome/BarKit';
import Skeleton from '../../components/ui/Skeleton';
import InviteSheet from '../../components/servers/InviteSheet';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { can, members, useServerMembers, joinRequests, answerJoinRequest } from '../../services/server/serverSync';
import MiniAvatar from '../../components/ui/MiniAvatar';
import UserProfileSheet from '../../components/people/UserProfileSheet';
import { connectionOf } from '../../services/server/instances';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

export default function ServerPeopleScreen({ navigation, route }) {
  const t = useT();
  const theme = useTheme();
  const c = theme.colors;
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId)) || null;
  const list = useServerMembers(serverId);
  const [invites, setInvites] = useState(null);
  const [inviteOpen, setInviteOpen] = useState(null);   // null | start view
  const [revoking, setRevoking] = useState(null);   // the invite being revoked: a spinner in its place (round 40 N6)
  const inviteRights = can(server, 'MANAGE_INVITES');
  const [requests, setRequests] = useState(null);   // asking to join (round 48)
  const [answering, setAnswering] = useState(null);
  const [profile, setProfile] = useState(null);   // a request's person (round 49)

  const load = useCallback(async () => {
    if (!server) return;
    members(server).catch(() => {});
    if (inviteRights) {
      try { setInvites((await connectionOf(server.instanceId).request('invite.list', { server: server.id })).invites || []); }
      catch { setInvites([]); }
      joinRequests(server).then(setRequests).catch(() => setRequests([]));
    }
  }, [server, inviteRights]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { if (!inviteOpen) load(); }, [inviteOpen]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!server) {
    return <SettingsPage title={t('rooms.serverManage', 'Members and invites')} icon="users"><Footnote>{t('servers.gone', 'This server is not here any more.')}</Footnote></SettingsPage>;
  }
  const revoke = (inv) => ConfirmDialogService.show({
    title: t('servers.invites.revokeTitle', 'Revoke this link?'),
    message: t('servers.invites.revokeBody', 'Nobody can join with it any more. People who joined stay.'),
    confirmLabel: t('servers.space.revoke', 'Revoke'), destructive: true,
    onConfirm: async () => {
      setRevoking(inv.id);
      try { await connectionOf(server.instanceId).request('invite.revoke', { server: server.id, invite: inv.id }); await load(); }
      catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); }
      finally { setRevoking(null); }
    },
  });
  const answer = async (r, yes) => {
    setAnswering(r.account);
    try {
      await answerJoinRequest(server, r.account, yes);
      setRequests(list0 => (list0 || []).filter(x => x.account !== r.account));
      notify({ kind: 'ok', icon: yes ? 'user-check' : 'user-x', text: yes ? t('servers.requests.accepted', '{{name}} joined', { name: r.displayName || r.handle }) : t('servers.requests.declined', 'Declined') });
      if (yes) members(server).catch(() => {});
    } catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); } finally { setAnswering(null); }
  };
  const when = (iso) => (iso ? new Date(iso).toLocaleDateString() : t('servers.space.never', 'never'));
  const canAdd = inviteRights || can(server, 'ADD_ASSISTANTS');
  return (
    <SettingsPage
      title={t('rooms.serverManage', 'Members and invites')}
      subtitle={server.name}
      icon="users"
      right={canAdd ? <PillButton theme={theme} icon="plus" label={t('servers.invite.open', 'Invite')} onPress={() => setInviteOpen('menu')} /> : null}
    >
      <SectionHeader title={t('servers.people.members', 'Members')} />
      <Card>
        <Row icon="users" label={t('servers.people.allMembers', 'All members')} value={list.length ? t('servers.people.count', '{{n}} member(s)', { n: list.length }) : t('common.loading', 'Loading…')}
          onPress={() => navigation.navigate('ServerMembers', { serverId })} />
        {/* Blocked users here; roles are in the server's settings (round 36 S11). */}
        {can(server, 'BAN') && <Row icon="slash" label={t('servers.bans.title', 'Blocked users')} value={t('servers.bans.hint', 'Banned from the server — unban them here')}
          onPress={() => navigation.navigate('ServerBans', { serverId })} />}
      </Card>

      {inviteRights && !!requests?.length && (<>
        <SectionHeader title={t('servers.requests.title', 'Asking to join')} hint={t('servers.requests.hint', 'Found by its #handle while private')} />
        <Card>
          {requests.map(r => (
            <Row key={r.account} left={<MiniAvatar id={r.account} name={r.displayName || r.handle} color={r.color} size={30} />}
              onPress={() => setProfile({ accountId: r.account, name: r.displayName || r.handle || '', handle: r.handle || null, instanceId: server.instanceId })}
              label={r.displayName || `@${r.handle}`} value={r.message || (r.handle ? `@${r.handle}` : '')}
              right={answering === r.account ? <ActivityIndicator size="small" color={c.accent} /> : (
                <View style={{ flexDirection: 'row', gap: 14 }}>
                  <Text onPress={() => answer(r, false)} style={{ color: c.danger, fontWeight: '700', fontSize: 13 }}>{t('servers.requests.no', 'Decline')}</Text>
                  <Text onPress={() => answer(r, true)} style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>{t('servers.requests.yes', 'Accept')}</Text>
                </View>
              )} />
          ))}
        </Card>
      </>)}

      {inviteRights && (<>
        <SectionHeader title={t('servers.space.invites', 'Invite links')} />
        <Card>
          <Row icon="link" label={t('servers.invite.linkAndQr', 'Show an invite link and QR code')} onPress={() => setInviteOpen('link')} />
          {invites === null && <View style={{ padding: 12 }}><Skeleton.Rows rows={2} rowH={44} /></View>}
          {(invites || []).map(inv => (
            <Row key={inv.id} icon={inv.permanent ? 'repeat' : 'clock'}
              label={inv.permanent ? t('servers.invite.permanentRow', 'Permanent link') : t('servers.invite.tempRow', 'Link until {{when}}', { when: when(inv.expiresAt) })}
              value={t('servers.space.inviteRow', 'Used {{uses}}{{max}} · ends {{when}}', { uses: inv.uses, max: inv.maxUses ? `/${inv.maxUses}` : '', when: when(inv.expiresAt) })}
              right={revoking === inv.id ? <ActivityIndicator size="small" color={c.danger} /> : <Text onPress={() => revoke(inv)} style={{ color: c.danger, fontWeight: '700', fontSize: 13 }}>{t('servers.space.revoke', 'Revoke')}</Text>} />
          ))}
        </Card>
      </>)}
      {!!profile && <UserProfileSheet person={profile} onClose={() => setProfile(null)} />}
      <InviteSheet server={server} visible={!!inviteOpen} start={inviteOpen || 'menu'} onClose={() => setInviteOpen(null)} />
    </SettingsPage>
  );
}
