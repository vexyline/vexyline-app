/**
 * YOUR PROFILE (round 35 S4) — from the account box at the top of Settings.
 *
 * In the app: who you are on this phone, and your account on each linked
 * host (the Vexyline cloud, your own, several at once — each is a separate
 * account with its own handle). In a server: the same member sheet everyone
 * else sees for you there (roles, since when, the host it lives on).
 */
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { useDispatch, useSelector, shallowEqual } from 'react-redux';
import { ProfileHero, InlineEdit, heroText, HeroAvatar, SheetHead, ActionRow, Fact } from '../sheets/EntitySheetKit';
import ColorSwatches from '../ui/ColorSwatches';
import { setMyProfile } from '../../store/slices/uiSlice';
import { updateMyAccount } from '../../services/server/serverSync';
import { pickPicture } from '../../services/media/prepareImage';
import { notify } from '../../ui/notifyStore';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import MemberSheet from './MemberSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { useServerMembers } from '../../services/server/serverSync';
import { useServerStatus } from '../../services/server/instances';
import PlanBadge from '../plans/PlanBadge';
import AccountSecurity from './AccountSecurity';
import { useAccountCard, rememberCard } from '../../features/people/accountCards';
import { usePlan } from '../../features/plans/usePlan';
import { updateGuestName, updateUser } from '../../store/slices/authSlice';
import { upsertInstance } from '../../store/slices/instancesSlice';
import { serverText } from '../../services/server/protocol';

const EMPTY = [];

export default function ProfileSheet({ visible, onClose, server = null, onLinkHost, onOpenHosts, onPlans, onAccount }) {
  if (!visible) return null;
  return server ? <ServerProfile server={server} onClose={onClose} /> : <AppProfile onClose={onClose} onLinkHost={onLinkHost} onOpenHosts={onOpenHosts} onPlans={onPlans} onAccount={onAccount} />;
}

function ServerProfile({ server, onClose }) {
  const host = useSelector(st => (st.instances?.list || []).find(x => x.id === server.instanceId)) || null;
  const list = useServerMembers(server.id);
  const mine = list.find(m => m.id === host?.accountId);
  // You as that host knows you (round 44 D4): its copy of your picture and colour — else this phone's.
  const myColor = useSelector(st => st.ui?.myColor) || null;
  const myAvatar = useSelector(st => st.ui?.myAvatarUri) || null;
  const member = {
    avatarUri: mine?.avatarUri || myAvatar, color: mine?.color || myColor, avatarColor: mine?.color || myColor,
    accountId: host?.accountId || null,
    name: mine?.displayName || host?.displayName || host?.handle || '—',
    handle: mine?.handle || host?.handle || null,
    isOwner: !!server.isOwner,
    joinedAt: mine?.joinedAt || null,
    roles: mine?.roles || [],
  };
  return <MemberSheet member={member} server={server} onClose={onClose} self />;
}

function HostRow({ h, c, t, onPress }) {
  const status = useServerStatus(h.id)?.status;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.host, { borderColor: c.border }, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
      <View style={[st.icon, { backgroundColor: c.accentMuted }]}><Feather name={h.mode === 'hosted' ? 'cloud' : 'hard-drive'} size={16} color={c.accent} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{h.displayName || h.handle}{h.handle ? `  @${h.handle}` : ''}</Text>
        <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>
          {(h.mode === 'hosted' ? t('servers.cloud', 'Vexyline cloud') : h.name || h.url) + ' · ' + (status === 'online' ? t('servers.status.online', 'connected') : t('servers.status.offline', 'offline'))}
        </Text>
      </View>
      <View style={[st.dot, { backgroundColor: status === 'online' ? c.success || '#2EA88A' : c.textGhost }]} />
    </Pressable>
  );
}

/**
 * YOU (round 42 U1/U2): a profile like everyone's — your colour paints the
 * header, your picture is the avatar (both chosen here and sent to every host
 * you are on, so servers show the same). Each host account opens ITS info in
 * this sheet (‹ back) — not a settings page.
 */
function AppProfile({ onClose, onLinkHost, onOpenHosts, onPlans, onAccount }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const dispatch = useDispatch();
  const auth = useSelector(st => st.auth);
  const hostsRaw = useSelector(st => st.instances?.list) || EMPTY;
  // Vexyline Cloud first (round 77), then your own hosts.
  const hosts = React.useMemo(() => [...hostsRaw].sort((a, b) => (b.mode === 'hosted') - (a.mode === 'hosted')), [hostsRaw]);
  const cloud = hosts.find(h => h.mode === 'hosted') || null;
  // Your plan's mark beside your name (round 82), as in the account box — at once (round 85: it came
  // in late): your card as last seen, then asked again.
  const myCard = useAccountCard(cloud?.id || null, cloud?.accountId || null);
  const plan = usePlan(cloud?.id || null) || myCard?.plan || null;
  const others = React.useMemo(() => hosts.filter(h => h !== cloud), [hosts, cloud]);
  const myColor = useSelector(st => st.ui?.myColor) || c.accent;
  const myAvatar = useSelector(st => st.ui?.myAvatarUri) || null;
  const [view, setView] = useState('main');   // main | look | account | security
  const [secureAt, setSecureAt] = useState(null);   // the host whose address and password are open
  const [account, setAccount] = useState(null);
  const localName = auth.isGuest ? (auth.guestDisplayName || t('settings.guest', 'Guest')) : (auth.user?.displayName || t('settings.user', 'User'));
  // The name shown here is the account this sheet shows (round 82): your Vexyline Cloud account when
  // you are signed in to it, else this device's name.
  const name = cloud?.displayName || localName;
  // Every host gets it (servers there show it): best effort, quietly.
  const push = (patch) => { for (const h of hosts) updateMyAccount(h.id, patch).catch(() => {}); };
  const setColor = (color) => { dispatch(setMyProfile({ color })); push({ color }); };
  const pickAvatar = async () => { const uri = await pickPicture('avatar'); if (uri) { dispatch(setMyProfile({ avatarUri: uri })); push({ avatarUri: uri }); } };
  // Your name and a few words about you, edited right there (round 85, asked for).
  const saveNameInline = async (v) => {
    if (!v) return;
    if (!cloud) { if (auth.isGuest) dispatch(updateGuestName(v.slice(0, 60))); else dispatch(updateUser({ displayName: v.slice(0, 60) })); return; }
    const was = cloud.displayName;
    dispatch(upsertInstance({ id: cloud.id, displayName: v }));
    try { await updateMyAccount(cloud.id, { displayName: v }); } catch (e) {
      dispatch(upsertInstance({ id: cloud.id, displayName: was }));
      notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message || String(e) });
      throw e;
    }
  };
  // Round 97: shown at once (it waited for the host's answer, and a card asked for just before could
  // put the old words back); put back if the host says no.
  const saveBio = async (v) => {
    const was = myCard?.bio || null;
    rememberCard(cloud.id, { id: cloud.accountId, bio: v || null }, { mine: true });
    try { const acc = await updateMyAccount(cloud.id, { bio: v }); if (acc) rememberCard(cloud.id, { ...acc, bio: acc.bio ?? (v || null) }, { mine: true }); }
    catch (e) { rememberCard(cloud.id, { id: cloud.accountId, bio: was }, { mine: true }); notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message || String(e) }); throw e; }
  };
  const hero = heroText();
  const [editingName, setEditingName] = useState(false);
  const header = view === 'main' ? (
    <ProfileHero c={c} t={t} color={myColor} name={name} nameBadge={editingName ? null : <PlanBadge plan={plan} c={c} size="large" />}
      nameSlot={<InlineEdit c={c} t={t} onEditing={setEditingName} value={name === t('settings.guest', 'Guest') ? '' : name} placeholder={t('profile.namePlaceholder', 'How people see you')}
        onSave={saveNameInline} textStyle={[hero.name, { color: c.textPrimary }]} label={t('profile.changeName', 'Change your name')} />}
      // A bio needs an account to keep it: on the Cloud.
      bioSlot={cloud ? <InlineEdit c={c} t={t} multiline maxLength={280} value={myCard?.bio || ''} placeholder={t('profile.bioPlaceholder', 'A few words about you')}
        onSave={saveBio} textStyle={[hero.desc, { color: c.textSecondary }]} label={t('profile.changeBio', 'Change your bio')} /> : null}
      // Round 77: signed in to a host, it is not "on this device only".
      kind={cloud ? `@${cloud.handle || ''}` : hosts.length ? t('profile.onHosts', 'Synced with {{n}} host(s)', { n: hosts.length }) : auth.isGuest ? t('settings.offlineMode', 'On this device only') : null}
      onMore={() => setView('look')} onClose={onClose}
      avatar={<Pressable onPress={pickAvatar} accessibilityRole="button" accessibilityLabel={t('profile.changePicture', 'Change your picture')}>
        <HeroAvatar c={c} color={myColor} uri={myAvatar} letter={name} />
      </Pressable>} />
  ) : <SheetHead c={c} t={t} title={view === 'look' ? t('profile.look', 'Your picture and colour') : view === 'security' ? t('security.title', 'Email and password') : (account?.displayName || account?.handle || '')} onBack={() => setView(view === 'security' && account && secureAt === account ? 'account' : 'main')} />;
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.62} eager header={header}>
      {/* Scrolls (round 82): the Cloud profile is taller than the sheet — its last rows were out of reach. */}
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {view === 'main' && (
        <View style={st.pad}>
          {/* Round 80: signed in to Vexyline Cloud, the sheet IS your Cloud profile; other hosts are
              listed below only when there are any. */}
          {!!cloud && <AccountView h={cloud} c={c} t={t} embedded onSecurity={onAccount ? () => { onClose(); onAccount(cloud.id); } : () => { setSecureAt(cloud); setView('security'); }} onOpenHosts={() => { onClose(); onOpenHosts?.(); }}
            onPlans={onPlans ? () => { onClose(); onPlans(); } : null} onClose={onClose} />}
          {(!cloud || others.length > 0) && <Text style={[st.sub, { color: c.textSecondary }]}>{cloud ? t('profile.otherAccounts', 'Your accounts on other hosts') : t('profile.accounts', 'Your accounts on hosts')}</Text>}
          {!hosts.length && <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.textGhost }}>{t('profile.noHosts', 'None yet. Link a host (the Vexyline cloud or your own) to sync, join servers and add contacts.')}</Text>}
          {others.map(h => <HostRow key={h.id} h={h} c={c} t={t} onPress={() => { setAccount(h); setView('account'); }} />)}
          {/* Round 95: with Vexyline Cloud, linking more hosts is in Sync and devices. */}
          {!cloud && (
            <Pressable onPress={() => { onClose(); onLinkHost?.(); }} style={({ pressed }) => [st.btn, { borderColor: c.accent }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Feather name="plus" size={15} color={c.accent} />
              <Text style={{ color: c.accent, fontWeight: '700' }}>{t('servers.addHost', 'Link a host (link or QR code)')}</Text>
            </Pressable>
          )}
        </View>
      )}
      {view === 'look' && (
        <View style={st.pad}>
          <ActionRow c={c} icon="image" label={myAvatar ? t('profile.changePicture', 'Change your picture') : t('profile.addPicture', 'Add a picture')} onPress={pickAvatar} />
          {!!myAvatar && <ActionRow c={c} icon="x" danger label={t('profile.removePicture', 'Remove the picture')} onPress={() => { dispatch(setMyProfile({ avatarUri: null })); push({ avatarUri: null }); }} />}
          <Text style={[st.sub, { color: c.textSecondary }]}>{t('profile.color', 'Your colour')}</Text>
          <ColorSwatches value={myColor} onChange={setColor} />
          <Text style={{ fontSize: 12.5, lineHeight: 18, color: c.textGhost }}>{t('profile.lookHint', 'Your colour is your header\'s. Both are sent to your hosts, so the people in your servers see the same.')}</Text>
        </View>
      )}
      {view === 'security' && !!secureAt && <View style={st.pad}><AccountSecurity instanceId={secureAt.id} c={c} t={t} /></View>}
      {view === 'account' && !!account && <AccountView h={account} c={c} t={t} onSecurity={onAccount ? () => { onClose(); onAccount(account.id); } : () => { setSecureAt(account); setView('security'); }} onOpenHosts={() => { onClose(); onOpenHosts?.(); }}
        onPlans={onPlans ? () => { onClose(); onPlans(); } : null} onClose={onClose} />}
      </ScrollView>
    </BottomSheet>
  );
}

/**
 * One account on one host — in the same sheet. Round 95 (asked for): first what it is — "Vexyline
 * cloud · connected · 6 server(s) there · your Library syncs" — then only Account settings, Plans and
 * credits, Sync and devices (vexyline.com and Delete account are on Account settings).
 */
function AccountView({ h, c, t, onOpenHosts, onPlans, onSecurity, embedded = false }) {
  const status = useServerStatus(h.id)?.status;
  const servers = useSelector(st => (st.contacts?.servers || []).filter(x => x.instanceId === h.id), shallowEqual);
  const line = [
    h.mode === 'hosted' ? t('servers.cloud', 'Vexyline cloud') : (h.name || h.url),
    status === 'online' ? t('servers.status.online', 'connected') : t('servers.status.offline', 'offline'),
    t('profile.serversThere', '{{n}} server(s) there', { n: servers.length }),
    h.notebookSync ? t('profile.librarySynced', 'your Library syncs') : null,
  ].filter(Boolean).join(' · ');
  return (
    <View style={embedded ? st.embedded : st.pad}>
      <Fact c={c} icon={h.mode === 'hosted' ? 'cloud' : 'hard-drive'}>{line}</Fact>
      {!!h.handle && !embedded && <Fact c={c} icon="at-sign">{`@${h.handle}`}</Fact>}
      {!!onSecurity && !!h.handle && <ActionRow c={c} icon="user" label={t('account.title', 'Account settings')} hint={t('account.rowHint', 'Email, password and your account')} onPress={onSecurity} />}
      {h.mode === 'hosted' && !!onPlans && <ActionRow c={c} icon="star" label={t('plans.row2', 'Plan and credits')} hint={t('plans.rowHint2', 'What you have, and what the other plans give')} onPress={onPlans} />}
      {h.mode === 'hosted'
        ? <ActionRow c={c} icon="refresh-cw" label={t('profile.cloudSync', 'Sync and devices')} hint={t('profile.cloudSyncHint', 'What syncs, your devices, the connection')} onPress={onOpenHosts} />
        : <ActionRow c={c} icon="settings" label={t('profile.hostSettings', 'Host settings')} hint={t('profile.hostSettingsHint', 'Sync, keys, devices, plan')} onPress={onOpenHosts} />}
    </View>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  embedded: { gap: 10 },
  sub: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 4 },
  host: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  btn: { flexDirection: 'row', gap: 8, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
