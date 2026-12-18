/**
 * A PERSON's profile (round 36 S6) — one sheet wherever a person shows up: a
 * contact in the entity bar, a server's member, a room's participant, you.
 *
 *   main     picture, name, @handle (tap copies), the host their account is
 *            on, in a server: since when and their roles (those who may give
 *            roles tap the chips)
 *   ⋮ (the SAME sheet, ‹ back): add to / remove from contacts · notifications ·
 *            block / unblock · in a server, for those who may: remove, ban
 *   notifications  on/off and, when off, "mute for" on a non-linear line
 *            (15 minutes … forever); the thumb follows the time left
 *
 * `person`: { accountId, name, handle, instanceId, isOwner?, joinedAt?, roles? }
 * `server`: the server it is shown in (optional). `self`: your own profile.
 */
import { messagePerson } from '../../features/people/messagePerson';
import { roomForCall, joinCall } from '../../services/calls/calls';
import { useAccountPic } from '../../features/people/accountPic';
import { useNavigation } from '@react-navigation/native';
import { Toggle } from '../settings/SettingsPrimitives';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import BottomSheet from '../ui/BottomSheet';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import MuteSlider from './MuteSlider';
import { ProfileHero, HeroAvatar, HeroIconButton, SheetScroll } from '../sheets/EntitySheetKit';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { addContact, removeContact } from '../../store/slices/contactsSlice';
import { can, kickMember, banMember, assignRole, useServerRoles } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import {
  usePeoplePrefs, personKey, mutedUntil, muteFor, unmute, untilLabel, stepIndexFor, MUTE_STEPS,
  block, unblock, isBlocked,
} from '../../features/people/peoplePrefs';
import { colorOfId } from '../../utils/idColor';
import { useAccountCard } from '../../features/people/accountCards';
import PlanBadge from '../plans/PlanBadge';
import { openReport } from '../../services/moderation/report';

// ONE colour for an id everywhere (round 60): this sheet had its own palette, so the same person
// was purple in the participants bar and blue here.
const colorFor = colorOfId;

export default function UserProfileSheet({ person, server = null, onClose, self = false, onMessage = null }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const dispatch = useDispatch();
  const [view, setView] = useState('main');
  const [backTo, setBackTo] = useState('main');   // where ‹ goes from Notifications: where you came from (round 40 H3)
  const openNotify = (from) => { setBackTo(from); setView('notify'); };
  const instanceId = person?.instanceId || server?.instanceId || null;
  // Their picture wherever the sheet was opened from (round 48): the members' copy, else from the
  // host — with their bio and plan's mark (round 85), known at once when seen before.
  const card = useAccountCard(instanceId, person?.accountId || null);
  const picHash = person?.avatarUri ? null : card?.avatar || null;
  const pic = useAccountPic(instanceId, person?.accountId || null, picHash);
  const host = useSelector(st => (st.instances?.list || []).find(x => x.id === instanceId)) || null;
  const contacts = useSelector(st => st.contacts.contacts);
  const navigation = useNavigation();
  const isMe = self || (!!host?.accountId && person?.accountId === host.accountId);
  const contactId = person ? `person:${instanceId}:${person.accountId}` : null;
  const contact = contacts.find(x => x.id === contactId || (x.type === 'person' && x.accountId === person?.accountId && x.instanceId === instanceId));
  usePeoplePrefs();   // re-render on mute / block changes
  const key = person ? personKey(instanceId, person.accountId) : null;
  const blocked = person ? isBlocked(instanceId, person.accountId) : false;
  const roles = useServerRoles(server?.id || null);
  const canRoles = !!server && can(server, 'MANAGE_ROLES') && !isMe;
  const canKick = !!server && !person?.isOwner && !isMe && can(server, 'KICK');
  const canBan = !!server && !person?.isOwner && !isMe && can(server, 'BAN');
  const [held, setHeld] = useState(() => new Set(person?.roles || []));
  useEffect(() => { setHeld(new Set(person?.roles || [])); }, [person?.accountId, person?.roles]);
  // The time left on a mute moves the slider back as it runs out.
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 60000); return () => clearInterval(i); }, []);

  const fail = (e) => notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) });
  const allRooms = useSelector(st => st.rooms?.rooms);
  const callThem = async () => {
    try {
      const roomId = await roomForCall({ ...person, instanceId }, { rooms: allRooms, dispatch });
      await joinCall(roomId);
      onClose();
      // Straight to the call (round 49) — the room is one swipe away from it.
      navigation.navigate('Call', { roomId });
    } catch (e) { notify({ kind: 'error', icon: 'phone-off', text: t('call.couldNotStart', 'Could not start the call'), detail: e?.message || serverText(e) }); }
  };
  const flip = async (roleId) => {
    const on = !held.has(roleId);
    setHeld(cur => { const n = new Set(cur); if (on) n.add(roleId); else n.delete(roleId); return n; });
    try { await assignRole(server, person.accountId, roleId, on); }
    catch (e) { setHeld(cur => { const n = new Set(cur); if (on) n.delete(roleId); else n.add(roleId); return n; }); fail(e); }
  };
  const copyHandle = useCallback(() => {
    if (!person?.handle) return;
    Clipboard.setStringAsync(`@${person.handle}`).catch(() => {});
    notify({ kind: 'ok', icon: 'copy', text: t('people.handleCopied', '@{{handle}} copied', { handle: person.handle }) });
  }, [person, t]);
  const kick = () => ConfirmDialogService.show({
    title: t('servers.member.kickTitle', 'Remove {{name}} from {{server}}?', { name: person.name, server: server.name }),
    message: t('servers.member.kickBody', 'They lose its rooms at once. An invite brings them back.'),
    confirmLabel: t('servers.member.kick', 'Remove'), destructive: true,
    onConfirm: async () => { try { await kickMember(server, person.accountId); onClose(); } catch (e) { fail(e); } },
  });
  const ban = () => ConfirmDialogService.show({
    title: t('servers.member.banTitle', 'Ban {{name}} from {{server}}?', { name: person.name, server: server.name }),
    message: t('servers.member.banBody', 'They are removed and cannot come back — not with an invite, not by its #handle — until you unban them (Members and invites → Blocked users).'),
    confirmLabel: t('servers.member.ban', 'Ban'), destructive: true,
    onConfirm: async () => { try { await banMember(server, person.accountId); onClose(); } catch (e) { fail(e); } },
  });
  const askRemoveContact = () => ConfirmDialogService.show({
    title: t('people.removeContactTitle', 'Remove {{name}} from your contacts?', { name: person.name }),
    message: t('people.removeContactBody', 'Your rooms with them stay. You can add them again any time.'),
    confirmLabel: t('people.removeShort', 'Remove'), destructive: true,
    onConfirm: () => toggleContact(),
  });
  const toggleContact = () => {
    if (contact) { dispatch(removeContact(contact.id)); notify({ kind: 'ok', icon: 'user-minus', text: t('people.contactRemoved', '{{name}} is no longer a contact', { name: person.name }) }); return; }
    dispatch(addContact({ id: contactId, type: 'person', name: person.name || `@${person.handle}`, handle: person.handle || null, instanceId, accountId: person.accountId, avatarColor: colorFor(person.accountId), avatarIcon: 'user', createdAt: new Date().toISOString() }));
    notify({ kind: 'ok', icon: 'user-check', text: t('people.contactAdded', '{{name}} added to contacts', { name: person.name }) });
  };
  const toggleBlock = () => {
    if (blocked) { unblock(key); return; }
    ConfirmDialogService.show({
      title: t('people.blockTitle', 'Block {{name}}?', { name: person.name }),
      message: t('people.blockBody', 'Their new messages and typing are hidden on this phone and they never notify you. They are not told.'),
      confirmLabel: t('people.block', 'Block'), destructive: true,
      onConfirm: () => block({ instanceId, accountId: person.accountId, name: person.name, handle: person.handle }),
    });
  };

  if (!person) return null;
  const since = person.joinedAt ? new Date(person.joinedAt).toLocaleDateString() : null;
  const until = key ? mutedUntil(key) : null;
  const hostName = host ? (host.mode === 'hosted' ? t('servers.cloud', 'Vexyline cloud') : host.name) : null;
  const tint = person.avatarColor || contact?.avatarColor || colorFor(person.accountId);

  const Action = ({ icon, label, hint, danger, onPress }) => (
    <Pressable onPress={onPress} style={({ pressed }) => [st.action, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
      <View style={[st.aIcon, { backgroundColor: danger ? `${c.danger}1F` : c.bgElevated }]}><Feather name={icon} size={16} color={danger ? c.danger : c.textSecondary} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: danger ? c.danger : c.textPrimary }}>{label}</Text>
        {!!hint && <Text style={{ fontSize: 12.5, color: c.textGhost }} numberOfLines={1}>{hint}</Text>}
      </View>
    </Pressable>
  );

  return (
    <BottomSheet visible onClose={onClose} snapTo={view === 'main' ? 0.62 : 0.6} eager
      // The top is the drag area (round 40 H1): the profile's banner, or the inner view's header.
      header={view === 'main' ? (
        <ProfileHero c={c} t={t} color={tint}
          avatar={<HeroAvatar c={c} color={tint} uri={person.avatarUri || pic || null} letter={person.name || person.handle} />}
          name={`${person.name}${isMe ? ` · ${t('servers.thisIsYou', 'you')}` : ''}`}
          nameIcon={until ? 'bell-off' : blocked ? 'slash' : null}
          kind={person.handle ? `@${person.handle}` : (isMe ? t('profile.you', 'You') : t('rooms.contact', 'Contact'))}
          onKind={person.handle ? copyHandle : null}
          description={(card && 'bio' in card ? card.bio : person.bio) || null}
          nameBadge={<PlanBadge plan={card?.plan || null} c={c} size="large" />}
          onMore={() => setView('actions')} onClose={onClose}
          badges={person.isOwner ? <Badge c={c} icon="star" text={t('servers.owner', 'owner')} /> : null}
          buttons={!isMe ? <>
            <HeroIconButton c={c} icon={until ? 'bell-off' : 'bell'} label={t('people.notifications', 'Notifications')} onPress={() => openNotify('main')} />
            <HeroIconButton c={c} color={tint} active={!!contact} icon={contact ? 'user-check' : 'user-plus'}
              label={contact ? t('people.removeContact', 'Remove from contacts') : t('people.addContact', 'Add to contacts')}
              onPress={contact ? askRemoveContact : toggleContact} />
            {/* Call (round 45 V1): your last 1:1 room with them, or a new one — then its call. */}
            <HeroIconButton c={c} color={tint} icon="phone" label={t('profile.call', 'Call')} onPress={callThem} />
            {/* Message (round 43 S6): Rooms with them picked; Back comes here again. */}
            <HeroIconButton c={c} color={tint} filled icon="message-circle" label={t('profile.message', 'Message')}
              onPress={() => { if (onMessage) onMessage(person); else { onClose(); messagePerson({ ...person, instanceId }, { navigation }); } }} />
          </> : null} />
      ) : (
        <View style={st.head}>
          <Pressable onPress={() => setView(view === 'notify' ? backTo : 'main')} hitSlop={10} style={st.icon} accessibilityRole="button" accessibilityLabel={t('common.back', 'Back')}><Feather name="chevron-left" size={22} color={c.textPrimary} /></Pressable>
          <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>
            {view === 'actions' ? person.name : t('people.notifications', 'Notifications')}
          </Text>
          <View style={st.icon} />
        </View>
      )}>

      {view === 'main' && (
        <SheetScroll>
          <View style={[st.pad, { paddingBottom: 0 }]}>
          {/* Round 133: no empty card (a bar with nothing in it) — and you, on this device only, are told so. */}
          {(!!hostName || !!server || !!since || isMe) && (
          <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
            {!!hostName && <Line c={c} icon={host?.mode === 'hosted' ? 'cloud' : 'hard-drive'}>{t('people.onHost', 'Account on {{host}}', { host: hostName })}</Line>}
            {!hostName && isMe && <Line c={c} icon="smartphone">{t('people.youHere', 'You, on this device — this room is not on a host')}</Line>}
            {!!server && <Line c={c} icon="hash">{t('servers.member.in', 'Member of {{server}}', { server: server.name })}</Line>}
            {!!since && <Line c={c} icon="calendar">{t('servers.member.since', 'Joined {{date}}', { date: since })}</Line>}
            {!!server && !canRoles && held.size > 0 && <Line c={c} icon="award">{roles.filter(r => held.has(r.id)).map(r => r.name).join(', ')}</Line>}
          </View>
          )}
          {canRoles && roles.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={[st.sub, { color: c.textSecondary }]}>{t('servers.member.rolesTitle', 'Roles')}</Text>
              <View style={st.chips}>
                {roles.map(r => {
                  const on = held.has(r.id);
                  return (
                    <Pressable key={r.id} onPress={() => flip(r.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                      style={[st.chip, { borderColor: on ? (r.color || c.accent) : c.border, backgroundColor: on ? `${r.color || c.accent}22` : 'transparent' }]}>
                      <Feather name={on ? 'check' : 'plus'} size={13} color={on ? (r.color || c.accent) : c.textGhost} />
                      <Text style={{ fontSize: 13, fontWeight: '700', color: on ? c.textPrimary : c.textSecondary }}>{r.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
          </View>
        </SheetScroll>
      )}

      {view === 'actions' && (
        <View style={st.pad}>
          {!isMe && <Action icon={contact ? 'user-minus' : 'user-plus'} label={contact ? t('people.removeContact', 'Remove from contacts') : t('people.addContact', 'Add to contacts')} onPress={contact ? askRemoveContact : toggleContact} />}
          {!isMe && <Action icon={until ? 'bell-off' : 'bell'} label={t('people.notifications', 'Notifications')} hint={until ? untilLabel(until) : t('people.notifyOn', 'On')} onPress={() => openNotify('actions')} />}
          {!isMe && <Action icon="slash" label={blocked ? t('people.unblock', 'Unblock') : t('people.block', 'Block')} hint={t('people.blockHint', 'Only on this phone; they are not told')} onPress={toggleBlock} danger={!blocked} />}
          {!isMe && host?.mode === 'hosted' && <Action icon="flag" label={t('people.report', 'Report')} hint={t('people.reportHint', 'To the staff of Vexyline Cloud')}
            onPress={() => { onClose?.(); setTimeout(() => openReport({ kind: 'user', target: person.accountId, instanceId, title: person.name }), 300); }} danger />}
          {canKick && <Action icon="user-x" label={t('servers.member.kickShort', 'Remove from the server')} onPress={kick} danger />}
          {canBan && <Action icon="shield-off" label={t('servers.member.banShort', 'Ban from the server')} onPress={ban} danger />}
          {/* Yourself (round 60): the things you can do with your own account here — it said only "this is you". */}
          {isMe && !!person.handle && <Action icon="copy" label={t('people.copyHandle', 'Copy @{{handle}}', { handle: person.handle })} onPress={copyHandle} />}
          {isMe && !host && <Action icon="user" label={t('people.editProfile', 'Edit your profile')}
            onPress={() => { onClose?.(); navigation.navigate('Settings', { screen: 'SettingsMain', params: { openProfile: true } }); }} />}
          {isMe && !!host && <Action icon={host?.mode === 'hosted' ? 'cloud' : 'hard-drive'} label={t('people.myAccountHere', 'Your account on this host')}
            hint={hostName || t('settings.nav.connections', 'Connections')}
            onPress={() => { onClose?.(); navigation.navigate('SettingsConnections'); }} />}
        </View>
      )}

      {view === 'notify' && key && (
        <NotifyView c={c} t={t} name={person.name} keyName={key} until={until} />
      )}
    </BottomSheet>
  );
}

/** Notifications for a person, a room or a server — on/off and "mute for". */
export function NotifyView({ c, t, name, keyName }) {
  // Its own subscription (round 38 B13): inside a sheet it did not always
  // re-render with its parent — the switch and the slider stood still.
  usePeoplePrefs();
  const until = mutedUntil(keyName);
  const [onLocal, setOnLocal] = useState(!until);
  useEffect(() => { setOnLocal(!until); }, [until]);
  const on = onLocal;
  // The chosen stop is kept here: re-deriving it from the time left moved the
  // thumb as the minutes passed (round 40 H3).
  const [pick, setPick] = useState(() => (until ? stepIndexFor(until) : 1));
  const flip = (v) => { setOnLocal(v); if (v) unmute(keyName); else muteFor(keyName, MUTE_STEPS[pick]); };
  return (
    <View style={st.pad}>
      <View style={st.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15.5, fontWeight: '700', color: c.textPrimary }}>{t('people.notifyFrom', 'Notify me about {{name}}', { name })}</Text>
          <Text style={{ fontSize: 12.5, color: c.textGhost }}>{on ? t('people.notifyOnHint', 'New messages arrive as phone notifications') : untilLabel(until)}</Text>
        </View>
        <Toggle value={on} onValueChange={flip} />
      </View>
      <Text style={[st.sub, { color: c.textSecondary, marginTop: 6 }]}>{t('people.muteFor', 'Mute for')}</Text>
      {/* Muted: how long (round 40 H3 — off while notifications are on; turning them off mutes for the length shown). */}
      <MuteSlider c={c} index={pick} disabled={on} onPick={(i) => { setPick(i); muteFor(keyName, MUTE_STEPS[i]); }} />
      {on && <Text style={{ fontSize: 12.5, color: c.textGhost }}>{t('people.muteHint3', 'Turn notifications off to choose for how long.')}</Text>}
    </View>
  );
}

function Badge({ c, icon, text, danger }) {
  return (
    <View style={[st.badge, { backgroundColor: danger ? `${c.danger}1F` : c.accentMuted }]}>
      <Feather name={icon} size={11} color={danger ? c.danger : c.accent} />
      <Text style={{ fontSize: 11.5, fontWeight: '700', color: danger ? c.danger : c.accent }}>{text}</Text>
    </View>
  );
}
function Line({ c, icon, children }) {
  return (
    <View style={st.row}>
      <Feather name={icon} size={15} color={c.textGhost} />
      <Text style={{ flex: 1, fontSize: 14, color: c.textSecondary }}>{children}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 4 },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  pad: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  handle: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 22, borderRadius: 11 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  sub: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12 },
  aIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
