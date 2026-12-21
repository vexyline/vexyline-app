/**
 * SettingsScreen — a hub, not a page.
 *
 * Sub-pages are NOT preloaded. A preloaded stack route was one of the named
 * suspects for the touch-lock after going back and forth (the confirmed
 * mechanism is in components/ui/BottomSheet.js); these pages are light enough
 * that mounting on tap is not noticeable.
 *
 * DIALOGS: everything goes through ConfirmDialogService (root-hosted). A
 * locally mounted <ConfirmDialog> renders a native Modal window that lives
 * OUTSIDE the screen tree — with enableFreeze(true) that window survives
 * navigation, sits invisibly on top and eats every touch. That was the
 * "can't press anything after going back and forth" bug.
 */
import { AutonomyRow } from '../../features/approvals/ApprovalsEntry';
import { buildLabel } from '../../utils/buildLabel';
import { can as canHere, IS_DESKTOP, IS_WEB as WEB_KEYS } from '../../platform/capabilities';
import React, { useCallback, useEffect, useState, useMemo, useSyncExternalStore } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useSearchKeys } from '../../services/shortcuts/useSearchKeys';
import { View, Text, StyleSheet, Pressable, ScrollView, BackHandler, ActivityIndicator, Platform, Linking } from 'react-native';
import { Image } from '../../ui/LiveImage';
import { isDesktop as isDesktopApp, openExternal as openDesktopExternal } from '../../platform/desktop';
import useScreenInsets, { LIST_END_GAP } from '../../navigation/useScreenInsets';
import Feather from '@expo/vector-icons/Feather';
import { usePeoplePrefs } from '../../features/people/peoplePrefs';
import { useSelector, useDispatch } from 'react-redux';

import { useTheme, themes } from '../../theme';
import { useT } from '../../i18n/useT';
import { TabHeader, PillButton } from '../../components/chrome/BarKit';
import { SettingsSearchBar, SettingsSearchResults } from '../../components/settings/SettingsSearch';
import PlansSheet from '../../components/plans/PlansSheet';
import PlanBadge from '../../components/plans/PlanBadge';
import { usePlan } from '../../features/plans/usePlan';
import CloudMachinesSheet from '../../components/machines/CloudMachinesSheet';
import { useSpace, setSpace } from '../../features/servers/spaceStore';
import { can, restoreMyAvatar } from '../../services/server/serverSync';
import { statusOf, useServerStatus, unlink as unlinkHost, signOutEverywhere } from '../../services/server/instances';
import { askLeaveServer, askDeleteServer, askForgetServer } from '../../features/servers/serverActions';
import { useHostDown } from '../../services/server/instances';
import ProfileSheet from '../../components/servers/ProfileSheet';
import ServerNotifySheet from '../../components/servers/ServerNotifySheet';
import ServerInfoSheet from '../../components/servers/ServerInfoSheet';
import { LANGUAGES } from '../../constants/languages';
import { useTranslation } from '../../i18n';
import { logout } from '../../store/slices/authSlice';
import { setOnboardingDone } from '../../store/slices/uiSlice';
import { connectionForRole } from '../../services/llm/registry';

// ConfirmDialogService was USED but never IMPORTED — handleLogout threw a
// ReferenceError on every tap.
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import GuestUpgradeSheet from '../home/GuestUpgradeModal';
import { SectionHeader, Card, Row } from '../../components/settings/SettingsPrimitives';
import { maskEmail } from '../../utils/maskEmail';
import { afterInteractions } from '../../utils/afterInteractions';
import { allowLabel } from '../../features/servers/maturity';
import { keyboardPresent, onKeyboardSeen } from '../../services/shortcuts/shortcuts';

// Round 131: the help page, straight away — the system browser on the desktop app (its own opener: no
// question first), a new tab on the web, the browser on phones.
const openHelp = () => {
  const url = 'https://vexyline.com/help';
  if (isDesktopApp()) { openDesktopExternal(url); return; }
  Linking.openURL(url).catch(() => {});
};

export default function SettingsScreen({ navigation, route }) {
  // Server mode: its settings first. Round 96 ("going to Settings fast I still see the general layout,
  // then it changes"): Settings follows at once, not as a later transition.
  const space = useSpace({ now: true });
  const theme = useTheme();
  const dispatch = useDispatch();
  const t = useT();
  // Round 137: the shortcuts page only where there is a keyboard (always on the web and desktop).
  const hasKeyboard = useSyncExternalStore(onKeyboardSeen, () => keyboardPresent({ web: WEB_KEYS }));
  const tr = useTranslation();
  const insets = useScreenInsets();
  const privacy = useSelector(st => st.privacy) || { enabled: false, proxies: [] };
  const s = makeStyles(theme);


  const isGuest = useSelector(st => st.auth.isGuest);
  const user = useSelector(st => st.auth.user);
  const guestDisplayName = useSelector(st => st.auth.guestDisplayName);
  const activeTheme = useSelector(st => st.ui.activeTheme);
  const appLanguage = useSelector(st => st.ui.appLanguage) || 'en';
  const appLanguageName = (LANGUAGES.find(l => l.code === appLanguage)?.nativeName) || appLanguage.toUpperCase();
  const connectionCount = useSelector(st => st.connections.connections.length);
  const mcpCount = useSelector(st => st.mcp?.servers?.length || 0);
  const serverCount = useSelector(st => st.instances?.list?.length || 0);

  const [showUpgrade, setShowUpgrade] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [machinesOpen, setMachinesOpen] = useState(false);
  const cloudHost = useSelector(st => (st.instances?.list || []).find(h => h.mode === 'hosted')) || null;
  // Round 180: signed in to your own Vexyline server (Sign in → Use another server) — Settings ended in
  // "Leave guest mode" under a card saying "Ana · Connected to Test host" (seen in the desktop app).
  const ownHost = useSelector(st => (st.instances?.list || []).find(h => h.mode !== 'hosted' && !!h.accountId)) || null;
  const [serverNotify, setServerNotify] = useState(false);
  const maturity = useSelector(st => st.privacy?.maturity || 0);
  const blockedCount = Object.keys(usePeoplePrefs().blocked || {}).length;
  const [serverInfo, setServerInfo] = useState(false);   // picture, name, description (round 40 N5)

  const displayName = isGuest ? (guestDisplayName || 'Guest') : (user?.displayName || 'User');
  const email = isGuest
    ? t('settings.offlineMode', 'On this device only')
    : maskEmail(user?.email);   // never the address in full (round 92)

  const chat = connectionForRole('chat');

  const handlers = useMemo(() => ({
    // Round 117: the desktop app has only GGUF models (llama.cpp) — straight to them.
    models:      () => navigation.navigate(IS_DESKTOP ? 'SettingsGguf' : 'SettingsModels'),
    providers:   () => navigation.navigate('SettingsProviders'),
    mcp:         () => navigation.navigate('SettingsMcp'),
    servers:     () => navigation.navigate('SettingsConnections'),
    devices:     () => navigation.navigate('SettingsDevices'),
    privacy:     () => navigation.navigate('SettingsPrivacy'),
    hood:        () => navigation.navigate('SettingsUnderTheHood'),
    data:        () => navigation.navigate('SettingsData'),
    about:       () => navigation.navigate('SettingsAbout'),
    translation: () => navigation.navigate('SettingsTranslation'),
    general:     () => navigation.navigate('SettingsGeneral', { section: 'conversation' }),
    appearance:  () => navigation.navigate('SettingsGeneral', { section: 'appearance' }),
    keys:        () => navigation.navigate('SettingsKeys'),
    roles:       () => navigation.navigate('SettingsRoles'),
    skills:      () => navigation.navigate('SettingsSkills'),
  }), [navigation]);

  // ── Search (round 58) ──
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [ran, setRan] = useState(false);   // the search has been run once: then it follows the typing
  const runSearch = useCallback(() => { if (query.trim()) setRan(true); }, [query]);
  const closeSearch = useCallback(() => { setSearching(false); setQuery(''); setRan(false); }, []);
  const openSearchKeys = useCallback(() => setSearching(true), []);
  useSearchKeys(openSearchKeys, closeSearch, searching);   // round 138: Ctrl/⌘+K searches Settings; Esc closes
  useEffect(() => { if (!query.trim()) setRan(false); }, [query]);
  // Round 119 ("encryption settings page is not opened instantly"): its code — the post-quantum keys,
  // the wallet's words — is loaded while Settings is idle, not on the tap.
  useEffect(() => { const task = afterInteractions(() => { try { require('./EncryptionScreen'); } catch { /* opened later */ } }, 1500); return () => task.cancel(); }, []);
  useFocusEffect(useCallback(() => {
    if (!searching) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeSearch(); return true; });
    return () => sub.remove();
  }, [searching, closeSearch]));
  const openResult = useCallback((e) => {
    if (e.action === 'serverInfo') { setServerInfo(true); return; }
    if (e.action === 'serverNotify') { setServerNotify(true); return; }
    if (e.action === 'profile') { setProfileOpen(true); return; }
    const params = { ...(e.params || {}), ...(space ? { serverId: space.id, instanceId: space.instanceId } : {}) };
    navigation.navigate(e.route, params);
  }, [navigation, space]);

  // Round 133: "Edit your profile" from your own sheet in a room opens it here.
  useEffect(() => {
    if (!route?.params?.openProfile) return;
    setProfileOpen(true);
    navigation.setParams({ openProfile: undefined });
  }, [route?.params?.openProfile, navigation]);

  const openUpgrade = useCallback(() => setShowUpgrade(true), []);
  const closeUpgrade = useCallback(() => setShowUpgrade(false), []);

  const [leaving, setLeaving] = useState(false);
  // Signing out of every host takes a moment: a spinner (round 91).
  const handleLogout = useCallback(() => {
    ConfirmDialogService.show({
      title: isGuest
        ? t('settings.signOut.titleGuest', 'Leave offline mode?')
        : t('settings.signOut.titleUser', 'Sign out?'),
      message: isGuest
        ? t('settings.signOut.messageGuest', 'Local rooms stay on this device.')
        : t('settings.signOut.messageUser', 'Rooms, Library entries and contacts from your accounts leave this device; signing in brings them back. Rooms only on this device stay.'),
      confirmLabel: isGuest
        ? t('settings.signOut.confirmGuest', 'Continue')
        : t('settings.signOut.confirmUser', 'Sign out'),
      destructive: true,
      // Paint the dialog's dismissal first. logout() swaps AuthStack in for
      // AppStack; doing it inline leaves the dialog on screen for the swap.
      onConfirm: () => requestAnimationFrame(async () => {
        // Signed out of the hosts too (round 82): their rooms, entries and contacts leave this device.
        setLeaving(true);
        await signOutEverywhere().catch(() => {});
        dispatch(logout());
        dispatch(setOnboardingDone(false));
      }),
    });
  }, [dispatch, isGuest, t]);

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>

      {/* A tab root: the same header as Conversations and Notebook — with search (round 58). */}
      {searching
        ? <SettingsSearchBar theme={theme} tr={tr} query={query} onQuery={setQuery} onRun={runSearch} onClose={closeSearch} />
        : <TabHeader theme={theme} title={tr('settings.title', 'Settings')}
            right={<PillButton theme={theme} icon="search" label={tr('settings.search.open', 'Search settings')} onPress={() => setSearching(true)} />} />}

      {searching && ran && !!query.trim() ? (
        <SettingsSearchResults theme={theme} tr={tr} query={query} scope={space ? 'server' : 'app'} onOpen={openResult} bottomInset={insets.bottom} />
      ) : (
      <ScrollView
        showsVerticalScrollIndicator={false}
        // Was the static s.scroll (48) — the sign-out button sat under the
        // Android nav bar.
        contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + LIST_END_GAP }]}
      >
        {/* Server mode: ONLY this server's settings, and who you are there
            (round 33 S7) — the phone's own settings are one tap away (leave
            the server in the bar). */}
        {!!space && (<>
          <ServerAccountBox space={space} theme={theme} tr={tr} onOpen={() => setProfileOpen(true)} />
          {/* Sections named like the phone's own settings (round 40 N4). */}
          <SectionHeader title={tr('servers.sections.server', 'Server')} hint={space.isOwner ? tr('servers.space.youOwn', 'You own this server') : tr('servers.space.member', 'You are a member')} />
          <Card>
            <Row icon="info" label={tr('servers.info.settings', 'Server info')} value={tr('servers.info.settingsHint', 'Picture, name, description')} onPress={() => setServerInfo(true)} />
            <Row icon="bell" label={tr('people.notifications', 'Notifications')} value={tr('servers.notify.row', 'This server on this phone')} onPress={() => setServerNotify(true)} />
          </Card>
          <SectionHeader title={tr('servers.sections.people', 'People')} />
          <Card>
            <Row icon="users" label={tr('rooms.serverManage', 'Members and invites')} onPress={() => navigation.navigate('ServerPeople', { serverId: space.id })} />
            <Row icon="shield" label={tr('servers.roles.title', 'Roles and permissions')} onPress={() => navigation.navigate('ServerRoles', { serverId: space.id })} />
          </Card>
          <SectionHeader title={t('settings.sections.ai', 'Intelligence')} hint={tr('servers.sections.aiHint', 'Its assistants, what they answer with, what they know')} />
          <Card>
            <Row icon="zap" label={tr('servers.assistants.title', 'Assistants')} value={tr('servers.assistants.row2', 'Defaults, providers, routing, tools')} onPress={() => navigation.navigate('ServerAssistants', { serverId: space.id })} />
            {/* Round 95: its machines and the projects hosted from its Library — one page. */}
            <Row icon="layers" label={tr('mp.title', 'Machines and projects')} value={tr('mp.serverRow', 'Its machines, and projects from its Library')} onPress={() => navigation.navigate('ServerMachinesProjects', { serverId: space.id })} />
            <Row icon="award" label={tr('settings.nav.skills', 'Skills')} value={tr('settings.skills.serverRow', 'Know-how for this server\'s rooms')} onPress={() => navigation.navigate('SettingsSkills', { serverId: space.id })} />
            {/* Round 122 (asked): the server's autonomy — the goals in its rooms, its approvals. */}
            <AutonomyRow serverId={space.id} />
          </Card>
          {/* Security and privacy (round 45 S1): its secrets (for those who manage assistants) and who it is for. */}
          <SectionHeader title={tr('servers.sections.security', 'Security and privacy')} />
          <Card>
            {/* Round 90: no "Projects on the web" here — what runs online is on its machine's page
                (Settings → Providers and machines) and on the project's own Go online. */}
            {can(space, 'MANAGE_ASSISTANTS') && <Row icon="lock" label={tr('serverAi.secrets', 'Secrets')} value={tr('serverAi.secretsRow', 'Keys and tokens, sealed on the host')} onPress={() => navigation.navigate('HostKeys', { instanceId: space.instanceId, serverId: space.id })} />}
            <Row icon="eye" label={tr('settings.nav.accessibility', 'Accessibility')} value={!space.open ? tr('servers.privateShort', 'Private') : tr('servers.publicShort', 'Public')} onPress={() => navigation.navigate('SettingsAccessibility', { serverId: space.id })} />
          </Card>
          {!space.isOwner && (
            <Card>
              <Row icon="log-out" danger label={tr('rooms.serverLeave', 'Leave server')} onPress={() => askLeaveServer({ server: space, t: tr, onDone: () => setSpace(null) })} />
            </Card>
          )}
          {/* Round 131 (asked): Help and support in a server's settings too — opened at once, nothing to confirm. */}
          <Card>
            <Row icon="life-buoy" label={tr('settings.help.label', 'Help and support')} value={tr('settings.help.value', 'Answers, and forms to reach us')} onPress={openHelp} />
          </Card>
          {/* Round 66: a host that cannot be reached → remove the server from this phone only. */}
          <ForgetRow space={space} tr={tr} onDone={() => setSpace(null)} />
          {/* Its owner deletes it (round 44 D1): a red button, its name typed to confirm. */}
          {space.isOwner && (
            <Pressable onPress={() => askDeleteServer({ server: space, t: tr, onDone: () => setSpace(null) })} accessibilityRole="button"
              // Outlined, like "Delete assistant" (round 45 S2).
              style={({ pressed }) => [st44.danger, { borderColor: theme.colors.danger, opacity: pressed ? 0.7 : 1 }]}>
              <Feather name="trash-2" size={16} color={theme.colors.danger} />
              <Text style={[st44.dangerText, { color: theme.colors.danger }]}>{tr('servers.delete.button', 'Delete server')}</Text>
            </Pressable>
          )}
        </>)}

        {!space && (<>
        <AccountCard s={s} theme={theme} t={t} isGuest={isGuest} displayName={displayName} email={email} onPress={() => setProfileOpen(true)} />

        {/* Round 92: no Vexyline Cloud section here — plan and credits come first in your profile sheet
            (tap the card above). */}

        <SectionHeader
          title={t('settings.sections.ai', 'Intelligence')}
          hint={t('settings.sections.aiHint', 'What answers, and where it runs')}
        />
        <Card>
          <Row
            icon="server"
            label={t('settings.nav.providers', 'Providers')}
            value={connectionCount
              ? t('settings.nav.providersCount', '{{connectionCount}} connected · chat uses {{v1}}', { connectionCount, v1: chat.label || chat.kind })
              : t('settings.nav.providersEmpty', 'Add your own API key or server')}
            onPress={handlers.providers}
          />
          {/* Round 130 (asked): right below Providers — both say what answers. */}
          {canHere('localModels') || canHere('ggufModels') ? (
            <Row
              icon="cpu"
              label={t('settings.nav.models', 'Models on this device')}
              value={t('settings.nav.modelsHint', 'Download, update and free up space')}
              onPress={handlers.models}
            />
          ) : null}
          {/* Round 95: machines (yours and on Vexyline Cloud) and every project you host — one page. */}
          <Row
            icon="layers"
            label={t('mp.title', 'Machines and projects')}
            value={t('mp.row', 'Where assistants work and your apps run')}
            onPress={() => navigation.navigate('SettingsMachinesProjects')}
          />
          <Row
            icon="tool"
            label={t('settings.nav.mcp', 'MCP servers')}
            value={mcpCount ? t('settings.nav.mcpCount', '{{n}} server(s) · tools for assistants', { n: mcpCount }) : t('settings.nav.mcpEmpty', 'Give assistants tools on other services')}
            onPress={handlers.mcp}
          />
          <Row
            icon="git-branch"
            label={t('settings.nav.routing', 'Routing')}
            value={t('settings.nav.routingHint', 'Chat, translation, speech, search indexing')}
            onPress={handlers.roles}
          />
          <Row
            icon="repeat"
            label={t('settings.nav.translation', 'Translation')}
            value={t('settings.nav.translationHint', 'Engines, routing and formality')}
            onPress={handlers.translation}
          />
          <Row
            icon="award"
            label={t('settings.nav.skills', 'Skills')}
            value={t('settings.nav.skillsHint', 'Built-in and your own know-how for assistants')}
            onPress={handlers.skills}
          />
          {/* Round 121: all their goals together. Round 122 (asked): Approvals is the button on the
              Autonomy page's header (with the count) — no row of its own here. */}
          <AutonomyRow />
        </Card>

        <SectionHeader
          title={t('settings.sections.linked', 'Devices and connections')}
          hint={t('settings.sections.linkedHintHost', 'Your devices, and the hosts this phone uses')}
        />
        <Card>
          <Row
            icon="smartphone"
            label={t('settings.nav.devices', 'Devices')}
            value={t('settings.nav.devicesHint', 'This phone, your other devices, linking')}
            onPress={handlers.devices}
          />
          <Row
            icon="globe"
            label={t('settings.nav.connections', 'Connections')}
            value={serverCount ? t('settings.nav.hostsCount', '{{n}} host(s) linked · sync and servers', { n: serverCount }) : t('settings.nav.hostsEmpty', 'Link your own host or the hosted one')}
            onPress={handlers.servers}
          />
        </Card>

        <SectionHeader title={t('settings.sections.securityPrivacy', 'Security and privacy')} />
        <Card>
          <Row icon="key" label={t('settings.nav.passwordsSecrets', 'Passwords & secrets')}
            value={t('settings.nav.keysHint', 'PIN code, provider keys')} onPress={handlers.keys} />
          {/* Round 96: end-to-end encrypted rooms — keys on this device, the recovery phrase. */}
          <Row icon="lock" label={t('e2e.title', 'Encryption')} value={t('e2e.row', 'Encrypted rooms, recovery phrase')} onPress={() => navigation.navigate('SettingsEncryption')} />
          {/* A browser routes its own requests — no proxies to set on the web (round 92). */}
          {Platform.OS !== 'web' && <Row
            icon="globe"
            label={t('settings.nav.proxies', 'Proxies')}
            value={privacy.enabled && privacy.proxies.length
              ? t('settings.nav.privacyOn', 'Proxies on · {{length}}', { length: privacy.proxies.length })
              : t('common.off', 'Off')}
            onPress={handlers.privacy}
          />}
          {/* Blocked people (round 80): on the account, every device. */}
          <Row icon="slash" label={t('settings.nav.blocked', 'Blocked people')} value={blockedCount ? t('people.blockedCount', '{{n}} blocked', { n: blockedCount }) : t('people.noneShort', 'None')} onPress={() => navigation.navigate('SettingsBlocked')} />
        </Card>

        {/* Accessibility (round 80: its own section) — who can reach me, and what I am shown. */}
        <SectionHeader title={t('settings.nav.accessibility', 'Accessibility')} />
        <Card>
          {/* Two rows (round 82, asked for): who can reach me, and the filters for what I am shown. */}
          <Row icon="user-check" label={t('reach.title', 'Who can reach me')} value={t('reach.rowValue2', 'Messages, invitations and calls')} onPress={() => navigation.navigate('SettingsAccessibility', { page: 'reach' })} />
          <Row icon="filter" label={t('filters.title', 'Filters')} value={t('filters.rowValue2', 'Applied to content: {{v}}', { v: allowLabel(maturity) })} onPress={() => navigation.navigate('SettingsAccessibility', { page: 'filters' })} />
        </Card>

        <SectionHeader title={t('settings.sections.app', 'App')} />
        <Card>
          {/* Also when the app is closed (round 44 N1): what works, and a test. */}
          {canHere('pushNotifications') ? <Row icon="bell" label={t('settings.nav.notifications', 'Notifications')} value={t('notify.diag.row', 'From your hosts, also when the app is closed')} onPress={() => navigation.navigate('SettingsNotifications')} /> : null}
          {/* Round 137: call sounds, layout, the desktop overlay — and shortcuts where there is a keyboard. */}
          <Row icon="phone" label={t('settings.nav.calls', 'Calls')} value={t('calls.subtitle', 'Sounds, layout, overlay and shortcuts')} onPress={() => navigation.navigate('SettingsCalls')} />
          {hasKeyboard ? <Row icon="command" label={t('settings.nav.shortcuts', 'Keyboard shortcuts')} value={t('shortcuts.subtitle', 'Tap one and press your own combination')} onPress={() => navigation.navigate('SettingsShortcuts')} /> : null}
          <Row icon="message-square" label={t('settings.sections.conversation', 'Rooms')}
            value={t('settings.nav.conversationHint', 'Languages, mic, reading aloud')} onPress={handlers.general} />
          {/* Theme AND app language: both live on Appearance. */}
          <Row icon="droplet" label={t('settings.sections.appearance', 'Appearance')}
            value={<>{`${themes[activeTheme]?.name || activeTheme} · `}<Feather name="globe" size={12} color={theme.colors.textGhost} />{` ${appLanguageName}`}</>}
            onPress={handlers.appearance} />
          <Row icon="hard-drive" label={t('settings.nav.data', 'Data and storage')} value={t('settings.nav.dataHint', 'Space used, clean up, where files are saved')} onPress={handlers.data} />
          <Row icon="terminal" label={t('settings.nav.hood', 'Diagnostics')} value={t('settings.nav.hoodHint', 'Advanced: timing, database, maps, jobs')} onPress={handlers.hood} />
        </Card>

        <SectionHeader title={tr('settings.sections.about', "About")} />
        <Card>
          {/* Round 93: the Help Center — its forms reach the staff of Vexyline Cloud. */}
          <Row icon="life-buoy" label={tr('settings.help.label', 'Help and support')} value={tr('settings.help.value', 'Answers, and forms to reach us')} onPress={openHelp} />
          <Row icon="info" label={tr('settings.about.label', "About")} value={buildLabel()} onPress={handlers.about} />
        </Card>

        </>)}

        {/* Guests: back to the landing page — NOTHING is deleted or signed
            out; "Continue as guest" returns to the same data (same guest id). */}
        {/* Signed in to Vexyline Cloud (round 77): sign out of it — not "leave guest mode", which it
            said because the device itself had no other account. Rooms and Library stay here. */}
        {!space && isGuest && !!cloudHost && (
          <View style={s.signOutSection}>
            <Pressable
              style={({ pressed }) => [s.signOutBtn, { borderColor: theme.colors.danger }, pressed && { opacity: 0.7 }]}
              onPress={() => ConfirmDialogService.show({
                title: tr('settings.cloudSignOutTitle', 'Sign out of Vexyline Cloud?'),
                message: tr('settings.cloudSignOutBody2', 'This device signs out of @{{handle}}. Rooms and Library entries that came with your account leave this device; what was made here stays. Sign in again to bring them back.', { handle: cloudHost.handle || '' }),
                confirmLabel: tr('settings.signOut.labelUser', 'Sign out'), destructive: true,
                onConfirm: async () => { await unlinkHost(cloudHost.id).catch(() => {}); dispatch(setOnboardingDone(false)); },
              })}
            >
              <Feather name="log-out" size={16} color={theme.colors.danger} />
              <Text style={[s.signOutText, { color: theme.colors.danger }]}>{tr('settings.signOut.labelUser', 'Sign out')}</Text>
            </Pressable>
          </View>
        )}
        {!space && isGuest && !cloudHost && !!ownHost && (
          <View style={s.signOutSection}>
            <Pressable
              style={({ pressed }) => [s.signOutBtn, { borderColor: theme.colors.danger }, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              onPress={() => ConfirmDialogService.show({
                title: tr('settings.hostSignOutTitle', 'Sign out of {{host}}?', { host: ownHost.name || '' }),
                message: tr('settings.hostSignOutBody', 'This device signs out of @{{handle}} on {{host}}. Rooms and Library entries that came from it leave this device; what was made here stays. Sign in again to bring them back.', { handle: ownHost.handle || '', host: ownHost.name || '' }),
                confirmLabel: tr('settings.signOut.labelUser', 'Sign out'), destructive: true,
                onConfirm: async () => {
                  await unlinkHost(ownHost.id).catch(() => {});
                  // The last host gone: back to the start, as signing out of the Cloud does.
                  if (serverCount <= 1) dispatch(setOnboardingDone(false));
                },
              })}
            >
              <Feather name="log-out" size={16} color={theme.colors.danger} />
              <Text style={[s.signOutText, { color: theme.colors.danger }]} numberOfLines={1}>{tr('settings.hostSignOut', 'Sign out of {{host}}', { host: ownHost.name || '' })}</Text>
            </Pressable>
          </View>
        )}
        {!space && isGuest && !cloudHost && !ownHost && (
          <View style={s.signOutSection}>
            <Pressable
              style={({ pressed }) => [s.signOutBtn, { borderColor: theme.colors.border }, pressed && { opacity: 0.7 }]}
              onPress={() => dispatch(setOnboardingDone(false))}
            >
              <Feather name="log-out" size={16} color={theme.colors.textSecondary} />
              <Text style={[s.signOutText, { color: theme.colors.textSecondary }]}>{tr('settings.leaveGuest', 'Leave guest mode')}</Text>
            </Pressable>
            <Text style={{ fontSize: 12, color: theme.colors.textGhost, textAlign: 'center', marginTop: 8 }}>
              {tr('settings.leaveGuestNote', 'Your rooms and Library stay on this phone. Continue as guest to come back to them.')}
            </Text>
          </View>
        )}
        {!space && !isGuest && (
        <View style={s.signOutSection}>
          <Pressable
            style={({ pressed }) => [
              s.signOutBtn, { borderColor: theme.colors.danger }, pressed && { opacity: 0.7 },
            ]}
            onPress={leaving ? undefined : handleLogout}
            disabled={leaving}
            accessibilityState={{ busy: leaving }}
          >
            {leaving ? <ActivityIndicator size="small" color={theme.colors.danger} /> : <Feather name="log-out" size={16} color={theme.colors.danger} />}
            <Text style={[s.signOutText, { color: theme.colors.danger }]}>
              {leaving ? tr('settings.signOut.leaving', 'Signing out…') : isGuest ? tr('settings.signOut.labelGuest', "Leave guest mode") : tr('settings.signOut.labelUser', "Sign out")}
            </Text>
          </Pressable>
        </View>
        )}
      </ScrollView>
      )}

      {/* Always mounted, driven by `visible`. Unmounting it on close tore down
          the native Modal mid-animation, which is when the window fails to
          detach on Android and starts swallowing touches. */}
      {serverNotify && !!space && <ServerNotifySheet server={space} onClose={() => setServerNotify(false)} />}
      {serverInfo && !!space && <ServerInfoSheet server={space} onClose={() => setServerInfo(false)} onMembers={() => { setServerInfo(false); navigation.navigate('ServerPeople', { serverId: space.id }); }} />}
      <PlansSheet visible={plansOpen} instanceId={cloudHost?.id} onClose={() => setPlansOpen(false)} />
      <CloudMachinesSheet visible={machinesOpen} instanceId={cloudHost?.id} onClose={() => setMachinesOpen(false)}
        onPlans={() => { setMachinesOpen(false); setTimeout(() => setPlansOpen(true), 320); }} />
      <ProfileSheet visible={profileOpen} server={space} onClose={() => setProfileOpen(false)}
        onLinkHost={() => (isGuest ? openUpgrade() : navigation.navigate('SettingsConnections', { open: 'add' }))}
        onOpenHosts={() => navigation.navigate('SettingsConnections')}
        onPlans={() => setTimeout(() => setPlansOpen(true), 320)}
        onAccount={(instanceId) => navigation.navigate('SettingsAccount', { instanceId })} />
      <GuestUpgradeSheet visible={showUpgrade} onClose={closeUpgrade}
        onLinkHost={() => navigation.navigate('SettingsConnections', { open: 'add' })} onJoinInvite={() => navigation.navigate('SettingsConnections', { open: 'add' })} />
    </View>
  );
}

const styleCache = new WeakMap();
function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) { s = build(theme); styleCache.set(theme, s); }
  return s;
}

function build(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },
    header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
    headerTitle: {
      fontSize: 26, fontWeight: '700',
      color: theme.colors.textPrimary, letterSpacing: -0.5,
    },
    scroll: {},
    profileCard: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      marginHorizontal: 16, marginTop: 4,
      padding: 16, borderRadius: 16, borderWidth: 1,
    },
    profileBody: { flex: 1 },
    avatar: {
      width: 54, height: 54, borderRadius: 27,
      alignItems: 'center', justifyContent: 'center',
    },
    profileName: { fontSize: 15, fontWeight: '600', color: theme.colors.textPrimary },
    profileEmail: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 2 },
    signUpLink: { fontSize: 13, fontWeight: '500', marginTop: 5 },
    signOutSection: { paddingHorizontal: 16, paddingTop: 18 },
    signOutBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
      borderWidth: 1, borderRadius: 12, paddingVertical: 14,
    },
    signOutText: { fontSize: 15, fontWeight: '500' },
  });
}

/**
 * Who you are on a server: your name and handle on its HOST, which host it
 * is, your role and what you may do there, this device. A server lives on a
 * host; an account is per host (docs/plans/server.md).
 */
function ServerAccountBox({ space, theme, tr, onOpen }) {
  const c = theme.colors;
  const host = useSelector(st => (st.instances?.list || []).find(x => x.id === space.instanceId)) || null;
  const PERMS = { MANAGE_INVITES: tr('servers.perm.invites', 'invite'), MANAGE_ROOMS: tr('servers.perm.rooms', 'make rooms'), KICK: tr('servers.perm.members', 'manage members'), MANAGE_SERVER: tr('servers.perm.server', 'change the server') };
  const perms = space.isOwner ? [tr('servers.perm.all', 'everything (owner)')] : Object.keys(PERMS).filter(p => can(space, p)).map(p => PERMS[p]);
  const name = host?.displayName || host?.handle || tr('servers.you', 'You');
  // Round 96 ("the user box inside a server on Vexyline Cloud doesn't display the avatar"): your picture,
  // as in the general box.
  const avatarUri = useSelector(st => st.ui?.myAvatarUri) || null;
  const myColor = useSelector(st => st.ui?.myColor) || null;
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [boxSt.card, { backgroundColor: c.bgElevated, borderColor: c.border }, pressed && { opacity: 0.85 }]}
      accessibilityRole="button">
      <View style={[boxSt.avatar, { backgroundColor: avatarUri ? 'transparent' : myColor || c.accentMuted, overflow: 'hidden' }]}>
        {avatarUri
          ? <Image source={{ uri: avatarUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          : <Text style={{ color: myColor ? '#fff' : c.accent, fontWeight: '800', fontSize: 18 }}>{String(name).slice(0, 1).toUpperCase()}</Text>}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{name}</Text>
        {!!host?.handle && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>@{host.handle}</Text>}
        <View style={boxSt.line}>
          <Feather name="hard-drive" size={12} color={c.textGhost} />
          <Text style={{ fontSize: 12.5, color: c.textGhost, flexShrink: 1 }} numberOfLines={1}>
            {tr('servers.account.onHost', 'Account on {{host}}', { host: host?.name || host?.url || tr('servers.host', 'host') })}
          </Text>
        </View>
        <View style={boxSt.line}>
          <Feather name={space.isOwner ? 'star' : 'user'} size={12} color={c.textGhost} />
          <Text style={{ fontSize: 12.5, color: c.textGhost, flexShrink: 1 }} numberOfLines={2}>
            {tr('servers.account.can', 'Here you can: {{list}}', { list: perms.length ? perms.join(', ') : tr('servers.perm.talk', 'talk in its rooms') })}
          </Text>
        </View>
      </View>
      <Feather name="chevron-right" size={18} color={c.textGhost} />
    </Pressable>
  );
}

/**
 * The account box (app mode). With a host linked you are SOMEONE there — the
 * box says so (round 36 B4: it said "On this device only" with the cloud
 * crossed out while connected).
 */
function AccountCard({ s, theme, t, isGuest, displayName, email, onPress }) {
  const c = theme.colors;
  const hosts = useSelector(st => st.instances?.list) || NO_HOSTS;
  // Vexyline Cloud first (round 77), then a host that is online.
  const host = hosts.find(h => h.mode === 'hosted') || hosts.find(h => statusOf(h.id).status === 'online') || hosts[0] || null;
  const avatarUri = useSelector(st => st.ui?.myAvatarUri) || null;
  // Round 102: the phone's copy of your picture gone → back from your host (which still has it).
  const onlineCount = hosts.filter(h => statusOf(h.id).status === 'online').length;
  useEffect(() => { restoreMyAvatar().catch(() => {}); }, [onlineCount]);
  const myColor = useSelector(st => st.ui?.myColor) || null;
  // The Cloud plan as a small badge by the name (round 77) — the same one your profile shows, known
  // at once (round 85, features/plans/usePlan).
  const plan = usePlan(host?.mode === 'hosted' ? host.id : null);
  const status = useServerStatus(host?.id || '__none').status;
  const online = !!host && status === 'online';
  const name = host ? (host.displayName || host.handle || displayName) : displayName;
  // Round 74: a guest with the Cloud's free model is not "on this device only" any more.
  const guestCloud = useSelector(st => (st.connections?.connections || []).some(c => c.managed === 'guest'));
  const sub = !host && isGuest && guestCloud
    ? t('settings.profile.guestCloud', 'No account · Vexy answers with the free Cloud model')
    : host
    // The line says where (round 96: the @handle has its own line above).
    ? (online ? t('settings.profile.connectedTo', 'Connected to {{host}}', { host: host.mode === 'hosted' ? t('servers.cloud', 'Vexyline cloud') : host.name }) : t('settings.profile.offlineHost', '{{host}} · offline', { host: host.mode === 'hosted' ? t('servers.cloud', 'Vexyline cloud') : host.name }))
    : email;
  const icon = host ? (online ? (host.mode === 'hosted' ? 'cloud' : 'hard-drive') : 'cloud-off') : (isGuest ? 'cloud-off' : 'user');
  const lit = !!host || !isGuest;
  return (
    <Pressable
      style={({ pressed }) => [s.profileCard, { backgroundColor: c.bgElevated, borderColor: c.border }, pressed && { opacity: 0.85 }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={[s.avatar, { backgroundColor: avatarUri ? 'transparent' : myColor || (lit ? c.accentMuted : c.bgBase), overflow: 'hidden' }]}>
        {avatarUri
          ? <Image source={{ uri: avatarUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          : <Feather name={icon} size={22} color={myColor ? '#fff' : lit ? c.accent : c.textGhost} />}
      </View>
      <View style={s.profileBody}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[s.profileName, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
          <PlanBadge plan={plan} c={c} />
        </View>
        {/* Round 96: the @handle too, styled as in a server's box. */}
        {!!host?.handle && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>@{host.handle}</Text>}
        <Text style={s.profileEmail} numberOfLines={1}>{sub}</Text>
        {isGuest && !host && (
          <Text style={[s.signUpLink, { color: c.accent }]}>
            {t('settings.profile.syncPrompt', 'Create an account to sync →')}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
const NO_HOSTS = [];

const boxSt = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 16, marginTop: 8, marginBottom: 4, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

const st44 = StyleSheet.create({
  danger: { marginHorizontal: 16, marginTop: 18, paddingVertical: 14, borderWidth: 1, borderRadius: 12, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  dangerText: { fontWeight: '500', fontSize: 15 },
});

/** "Remove from this phone" while the server's host is down (round 66). */
function ForgetRow({ space, tr, onDone }) {
  const down = useHostDown(space.instanceId);
  if (!down) return null;
  return (
    <Card>
      <Row icon="x-circle" danger label={tr('servers.forget.row', 'Remove from this phone')} value={tr('servers.forget.rowHint', 'Its host cannot be reached')} onPress={() => askForgetServer({ server: space, t: tr, onDone })} />
    </Card>
  );
}
