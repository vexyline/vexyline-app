import { guard } from '../components/ui/ScreenErrorBoundary';
import { useTabBarHidden } from '../features/navigation/tabBarVisibility';
import React from 'react';
import { View, StyleSheet, Pressable, Platform, Animated as RNAnimated } from 'react-native';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator, TransitionPresets } from '@react-navigation/stack';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import useT from '../i18n/useT';
import { preloadTabs, idle } from './preload';
import { webLazy, preloadScreens, FIRST } from './webLazy';
import WalletPlaceholder from '../screens/wallet/WalletSkeleton';
import { useTheme } from '../theme';
import AudioPlayerHost from '../components/audio/AudioPlayerHost';
import ProjectSheetHost from '../components/projects/ProjectSheetHost';

import RoomsScreen from '../screens/rooms/RoomsScreen';


const RootStack = createStackNavigator();
// Route ids (see the root stack below).
const roomId = ({ params }) => params?.roomId;
const artifactId = ({ params }) => params?.artifactId;
const assistantId = ({ params }) => params?.assistantId;
const Tab = createBottomTabNavigator();
const HomeStack = createStackNavigator();
const NotebookStack = createStackNavigator();
const SettingsStack = createStackNavigator();
const WalletStack = createStackNavigator();

import { TAB_BAR_H } from '../features/rooms/constants';
import { hexToRgba } from '../utils/colors';

// NO ANIMATION when navigating by a tap (open a screen, the back icon): the
// new screen is just there. A swipe back still drags the card with the finger
// (the slide interpolator stays); on release it finishes at once.
const INSTANT = { animation: 'timing', config: { duration: 0 } };
const INSTANT_OPEN = { transitionSpec: { open: INSTANT, close: INSTANT } };

/**
 * The card is where it belongs unless a FINGER is moving it. A 0 ms timing
 * still drew the card off-screen for its first frame(s) — on a page that
 * takes a moment to mount (Data and storage, On-device models) that showed
 * as a fast slide. It stays at 0 except while a swipe-back drags it or
 * while it leaves; the screen underneath does not move at all.
 */
function forInstantCard({ current, inverted, swiping, closing, layouts: { screen } }) {
  // Moved by a finger, or leaving (so it is gone at once, never back for a frame).
  const moving = RNAnimated.add(swiping, closing).interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 1] });
  const translateX = RNAnimated.multiply(RNAnimated.multiply(current.progress.interpolate({
    inputRange: [0, 1], outputRange: [screen.width, 0], extrapolate: 'clamp',
  }), moving), inverted);
  return { cardStyle: { transform: [{ translateX }] } };
}

function useStackScreenOptions() {
  const theme = useTheme();
  return React.useMemo(() => ({
    headerShown: false,
    // Keeps the screen underneath attached, so coming back is a visibility
    // change rather than a remount of the whole tree.
    detachPreviousScreen: false,
    freezeOnBlur: true,
    gestureEnabled: true,
    gestureDirection: 'horizontal',
    // Edge-only: a full-width response distance steals horizontal drags from
    // message rows, the entity bar and every FlatList on the screen.
    gestureResponseDistance: 50,
    // On the web the stack otherwise lets the PAGE scroll (minHeight 100%, no flex) whenever it fills
    // the window — and the page does not scroll in an app: Library, Settings and lists could not be
    // scrolled (round 72). A bounded card keeps every screen's own ScrollView/FlatList scrolling.
    cardStyle: { backgroundColor: theme.colors.bgBase, ...(Platform.OS === 'web' ? { flex: 1, overflow: 'hidden' } : null) },
    ...TransitionPresets.SlideFromRightIOS,
    transitionSpec: { open: INSTANT, close: INSTANT },
    cardStyleInterpolator: forInstantCard,
    cardOverlayEnabled: false,
  }), [theme]);
}

// ── Tab stacks ────────────────────────────────────────────────────────────
// Room and AssistantEditor deliberately live in the ROOT stack, not here.
// A bottom-tab bar is a sibling of the screen container and renders after it,
// so from inside the tabs it can only ever be translated out of view — a real,
// touchable view still hovering over the composer, plus a second keyboard
// listener animating against KeyboardShell. Pushing those screens above the
// tab navigator means there is no bar in their subtree at all.

function HomeStackNavigator() {
  const screenOptions = useStackScreenOptions();
  return (
    <HomeStack.Navigator screenOptions={screenOptions}>
      <HomeStack.Screen name="HomeMain" component={guard(RoomsScreen)} />
      <HomeStack.Screen name="NewRoom" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/home/NewRoomScreen'), 'default', FIRST) : () => guard(require('../screens/home/NewRoomScreen').default)} />
      <HomeStack.Screen name="JoinRoom" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/home/JoinRoomScreen'), 'default') : () => guard(require('../screens/home/JoinRoomScreen').default)} />
      {/* Round 64: a guest signs in to / signs up for Vexyline Cloud from inside the app. */}
      <HomeStack.Screen name="CloudLogin" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/auth/LoginScreen'), 'default') : () => guard(require('../screens/auth/LoginScreen').default)} />
      <HomeStack.Screen name="CloudRegister" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/auth/RegisterScreen'), 'default') : () => guard(require('../screens/auth/RegisterScreen').default)} />
      <HomeStack.Screen name="CreateServer" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/CreateServerScreen'), 'default') : () => guard(require('../screens/servers/CreateServerScreen').default)} />
      <HomeStack.Screen name="CreateSpace" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/CreateSpaceScreen'), 'default') : () => guard(require('../screens/servers/CreateSpaceScreen').default)} />
      <HomeStack.Screen name="SpaceSettings" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/SpaceSettingsScreen'), 'default') : () => guard(require('../screens/servers/SpaceSettingsScreen').default)} />
      {/* Round 122 (asked): Autonomy and Approvals are pages of a tab — the tab bar stays. From the
          rooms header here; from Settings in the Settings tab (SettingsAutonomy / SettingsApprovals). */}
      <HomeStack.Screen name="Autonomy" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/AutonomyScreen'), 'default', FIRST) : () => guard(require('../screens/AutonomyScreen').default)} />
      <HomeStack.Screen name="Approvals" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/ApprovalsScreen'), 'default', FIRST) : () => guard(require('../screens/ApprovalsScreen').default)} />
    </HomeStack.Navigator>
  );
}

function NotebookStackNavigator() {
  const screenOptions = useStackScreenOptions();
  return (
    <NotebookStack.Navigator screenOptions={screenOptions}>
      <NotebookStack.Screen name="NotebookMain" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/NotebookScreen'), 'default', FIRST) : () => guard(require('../screens/notebook/NotebookScreen').default)} />
      <NotebookStack.Screen name="Artifact" getId={artifactId} getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/ArtifactScreen'), 'default', FIRST) : () => guard(require('../screens/notebook/ArtifactScreen').default)} />
      <NotebookStack.Screen name="Jobs" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/JobsScreen'), 'default') : () => guard(require('../screens/notebook/JobsScreen').default)} />
      <NotebookStack.Screen name="AssistantNotes" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/AssistantNotesScreen'), 'default') : () => guard(require('../screens/notebook/AssistantNotesScreen').default)} />
      {/* Round 161: a project's history — its timeline, then one change line by line. */}
      <NotebookStack.Screen name="ProjectHistory" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/ProjectHistoryScreen'), 'default') : () => guard(require('../screens/notebook/ProjectHistoryScreen').default)} />
      <NotebookStack.Screen name="ProjectChange" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/ProjectChangeScreen'), 'default') : () => guard(require('../screens/notebook/ProjectChangeScreen').default)} />
    </NotebookStack.Navigator>
  );
}

// Round 98: the wallet — the fourth tab.
function WalletStackNavigator() {
  const screenOptions = useStackScreenOptions();
  return (
    <WalletStack.Navigator screenOptions={screenOptions}>
      <WalletStack.Screen name="WalletMain" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/wallet/WalletScreen'), 'default', { ...FIRST, placeholder: WalletPlaceholder }) : () => guard(require('../screens/wallet/WalletScreen').default)} />
      {/* Round 130: opened FROM the wallet (recovery phrase, key sets, app lock) they sit on its stack —
          Back returns to the wallet; they used to open inside Settings, and Back went to Settings' home. */}
      <WalletStack.Screen name="WalletEncryption" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/EncryptionScreen'), 'default') : () => guard(require('../screens/settings/EncryptionScreen').default)} />
      <WalletStack.Screen name="WalletAppLock" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/AppLockScreen'), 'default') : () => guard(require('../screens/settings/AppLockScreen').default)} />
    </WalletStack.Navigator>
  );
}

function SettingsStackNavigator() {
  const screenOptions = useStackScreenOptions();
  return (
    <SettingsStack.Navigator screenOptions={screenOptions}>
      <SettingsStack.Screen name="SettingsMain" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/SettingsScreen'), 'default', FIRST) : () => guard(require('../screens/settings/SettingsScreen').default)} />
      <SettingsStack.Screen name="SettingsGeneral" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/GeneralSettingsScreen'), 'default', FIRST) : () => guard(require('../screens/settings/GeneralSettingsScreen').default)} />
      <SettingsStack.Screen name="SettingsModels" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ModelsScreen'), 'default') : () => guard(require('../screens/settings/ModelsScreen').default)} />
      <SettingsStack.Screen name="SettingsModelsKind" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ModelsScreen'), 'default') : () => guard(require('../screens/settings/ModelsScreen').default)} />
      <SettingsStack.Screen name="SettingsGguf" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/GgufModelsScreen'), 'default') : () => guard(require('../screens/settings/GgufModelsScreen').default)} />
      <SettingsStack.Screen name="SettingsProviders" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ProvidersScreen'), 'default') : () => guard(require('../screens/settings/ProvidersScreen').default)} />
      <SettingsStack.Screen name="SettingsEncryption" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/EncryptionScreen'), 'default') : () => guard(require('../screens/settings/EncryptionScreen').default)} />
      <SettingsStack.Screen name="SettingsAccount" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/AccountSettingsScreen'), 'default') : () => guard(require('../screens/settings/AccountSettingsScreen').default)} />
      <SettingsStack.Screen name="SettingsMachinesProjects" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/MachinesProjectsScreen'), 'default') : () => guard(require('../screens/settings/MachinesProjectsScreen').default)} />
      <SettingsStack.Screen name="ServerMachinesProjects" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/MachinesProjectsScreen'), 'default') : () => guard(require('../screens/settings/MachinesProjectsScreen').default)} />
      <SettingsStack.Screen name="SettingsMachine" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/MachineScreen'), 'default') : () => guard(require('../screens/settings/MachineScreen').default)} />
      <SettingsStack.Screen name="SettingsCloud" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/MachineScreen'), 'default') : () => guard(require('../screens/settings/MachineScreen').default)} />
      <SettingsStack.Screen name="SettingsPrivacy" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/PrivacyScreen'), 'default') : () => guard(require('../screens/settings/PrivacyScreen').default)} />
      <SettingsStack.Screen name="SettingsKeys" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/KeysScreen'), 'default') : () => guard(require('../screens/settings/KeysScreen').default)} />
      <SettingsStack.Screen name="SettingsRoles" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/RolesScreen'), 'default') : () => guard(require('../screens/settings/RolesScreen').default)} />
      <SettingsStack.Screen name="SettingsSkills" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/SkillsScreen'), 'default') : () => guard(require('../screens/settings/SkillsScreen').default)} />
      <SettingsStack.Screen name="SettingsUnderTheHood" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/UnderTheHoodScreen'), 'default') : () => guard(require('../screens/settings/UnderTheHoodScreen').default)} />
      <SettingsStack.Screen name="SettingsJobs" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/JobsScreen'), 'default') : () => guard(require('../screens/notebook/JobsScreen').default)} />
      <SettingsStack.Screen name="SettingsServers" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ServersScreen'), 'default') : () => guard(require('../screens/settings/ServersScreen').default)} />
      <SettingsStack.Screen name="SettingsConnections" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ServersScreen'), 'default') : () => guard(require('../screens/settings/ServersScreen').default)} />
      <SettingsStack.Screen name="SettingsDevices" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ServersScreen'), 'DevicesScreen') : () => guard(require('../screens/settings/ServersScreen').DevicesScreen)} />
      <SettingsStack.Screen name="SettingsMcp" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/McpServersScreen'), 'McpServersScreen') : () => guard(require('../screens/settings/McpServersScreen').McpServersScreen)} />
      <SettingsStack.Screen name="SettingsMcpEdit" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/McpServersScreen'), 'McpServerEditScreen') : () => guard(require('../screens/settings/McpServersScreen').McpServerEditScreen)} />
      <SettingsStack.Screen name="SettingsData" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/DataStorageScreen'), 'default') : () => guard(require('../screens/settings/DataStorageScreen').default)} />
      <SettingsStack.Screen name="SettingsAbout" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/AboutScreen'), 'default') : () => guard(require('../screens/settings/AboutScreen').default)} />
      <SettingsStack.Screen name="SettingsNotifications" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/NotificationsScreen'), 'default') : () => guard(require('../screens/settings/NotificationsScreen').default)} />
      <SettingsStack.Screen name="SettingsCalls" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/CallsSettingsScreen'), 'default') : () => guard(require('../screens/settings/CallsSettingsScreen').default)} />
      <SettingsStack.Screen name="SettingsShortcuts" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ShortcutsScreen'), 'default') : () => guard(require('../screens/settings/ShortcutsScreen').default)} />
      <SettingsStack.Screen name="SettingsAccessibility" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/AccessibilityScreen'), 'default') : () => guard(require('../screens/settings/AccessibilityScreen').default)} />
      <SettingsStack.Screen name="SettingsBlocked" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/BlockedScreen'), 'default') : () => guard(require('../screens/settings/BlockedScreen').default)} />
      <SettingsStack.Screen name="SettingsAppLock" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/AppLockScreen'), 'default') : () => guard(require('../screens/settings/AppLockScreen').default)} />
      <SettingsStack.Screen name="ConnectionEditor" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ConnectionEditorScreen'), 'default') : () => guard(require('../screens/settings/ConnectionEditorScreen').default)} />
      <SettingsStack.Screen name="SettingsTranslation" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/TranslationSettingsScreen'), 'default') : () => guard(require('../screens/settings/TranslationSettingsScreen').default)} />
      <SettingsStack.Screen name="ServerPeople" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/ServerPeopleScreen'), 'default') : () => guard(require('../screens/servers/ServerPeopleScreen').default)} />
      <SettingsStack.Screen name="ServerMembers" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/ServerMembersScreen'), 'default') : () => guard(require('../screens/servers/ServerMembersScreen').default)} />
      <SettingsStack.Screen name="ServerRoles" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/ServerRolesScreen'), 'default') : () => guard(require('../screens/servers/ServerRolesScreen').default)} />
      {/* A server's AI = the app's own screens with its id (round 41 P1–P3). */}
      <SettingsStack.Screen name="ServerProviders" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/ProvidersScreen'), 'default') : () => guard(require('../screens/settings/ProvidersScreen').default)} />
      <SettingsStack.Screen name="ServerMcp" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/McpServersScreen'), 'McpServersScreen') : () => guard(require('../screens/settings/McpServersScreen').McpServersScreen)} />
      <SettingsStack.Screen name="ServerAssistantEdit" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/ServerAiScreens'), 'ServerAssistantEditScreen') : () => guard(require('../screens/servers/ServerAiScreens').ServerAssistantEditScreen)} />
      <SettingsStack.Screen name="ServerRouting" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/RolesScreen'), 'default') : () => guard(require('../screens/settings/RolesScreen').default)} />
      <SettingsStack.Screen name="HostKeys" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/HostKeysScreen'), 'default') : () => guard(require('../screens/settings/HostKeysScreen').default)} />
      <SettingsStack.Screen name="ServerAssistants" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/ServerAssistantsScreen'), 'default') : () => guard(require('../screens/servers/ServerAssistantsScreen').default)} />
      <SettingsStack.Screen name="ServerBans" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/ServerBansScreen'), 'default') : () => guard(require('../screens/servers/ServerBansScreen').default)} />
      <SettingsStack.Screen name="SettingsAutonomy" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/AutonomyScreen'), 'default', FIRST) : () => guard(require('../screens/AutonomyScreen').default)} />
      <SettingsStack.Screen name="SettingsApprovals" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/ApprovalsScreen'), 'default', FIRST) : () => guard(require('../screens/ApprovalsScreen').default)} />
    </SettingsStack.Navigator>
  );
}

const TAB_ICON = 18;                    // same glyph size as header pill buttons
// Round 99: four tabs — the highlight narrower (98 overflowed a 360 pt phone: 4 × 98 + gaps).
const TAB_PILL = { w: 68, h: 40 };

const TabIcon = React.memo(function TabIcon({ name, focused, theme }) {
  const c = theme.colors;
  return (
    <View style={[styles.pill, focused && { backgroundColor: c.bgElevated }]}>
      <Feather
        name={name}
        size={TAB_ICON}
        color={focused ? c.accent : c.textSecondary}
      />
    </View>
  );
});

function TabButton({ style, children, onPress, href, ...rest }) {
  // On the web the navigator gives the button an href (the tab's address) and it renders as a link:
  // the browser must NOT follow it — that reloaded the whole app (round 68). The navigator moves.
  const press = React.useCallback((e) => {
    if (Platform.OS === 'web') e?.preventDefault?.();
    onPress?.(e);
  }, [onPress]);
  return (
    <Pressable
      {...rest}
      href={href}
      onPress={press}
      android_ripple={null}
      style={({ pressed }) => [style, styles.tabBtn, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const renderTabButton = (props) => <TabButton {...props} />;

/**
 * Mount Notebook and Settings while the user is still on Rooms. Each tab's
 * first screen then exists before it is ever selected, so switching is a
 * visibility change rather than a mount. Their own stacks preload their
 * sub-pages from inside (see usePreloadRoutes in SettingsScreen).
 */
function usePreloadTabs() {
  const navRef = React.useContext(NavigationContainerRefContext);
  React.useEffect(() => {
    if (!navRef) return undefined;
    return preloadTabs(navRef, ['Notebook', 'Settings']);
  }, [navRef]);
  // The pushed screens' CODE, evaluated while you look at Rooms (a few
  // hundred modules: the message list, bubbles, composer, renderers). The
  // first room or entry you open then only pays for mounting.
  // Round 163: on the web each screen is a file of its own (webLazy) — they are fetched one by one at idle
  // instead; a require here would put them back into the first download.
  React.useEffect(() => {
    if (process.env.EXPO_OS !== 'web') return undefined;
    let stop = null;
    // Round 173 — "on entering any page … it shows circle loader spinning … before it was instant": they were
    // fetched one by one, each at idle, 3 s after start (74 screens — a minute or more). Now the ones opened
    // most (the tabs, a room, an entry) first, four at a time, as soon as the first screen has drawn.
    const id = setTimeout(() => { stop = preloadScreens(); }, 600);
    return () => { clearTimeout(id); stop?.(); };
  }, []);
  React.useEffect(() => (process.env.EXPO_OS === 'web' ? undefined : idle(() => {
    try {
      /* eslint-disable global-require */
      require('../screens/room/RoomScreen');
      require('../screens/notebook/ArtifactScreen');
      require('../screens/notebook/AssistantNotesScreen');
      require('../screens/notebook/JobsScreen');
      /* eslint-enable global-require */
    } catch { /* loaded on first use instead */ }
    // Settings pages next, a little later (each first open paid for its code).
    setTimeout(() => {
      try {
        /* eslint-disable global-require */
        require('../screens/settings/GeneralSettingsScreen');
        require('../screens/settings/ModelsScreen');
        require('../screens/settings/ProvidersScreen');
        require('../screens/settings/TranslationSettingsScreen');
        /* eslint-enable global-require */
      } catch { /* on first use */ }
    }, 1500);
  }, 2500)), []);
}


/**
 * The three tabs. One screen of the root stack, so `freezeOnBlur` on that
 * screen freezes this whole tree — every tab, not just the blurred ones —
 * for as long as a room is open.
 */
function TabsNavigator() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  usePreloadTabs();

  const barStyle = React.useMemo(() => ({
    // Slightly see-through: lists scroll on under it (it floats over the screens).
    backgroundColor: hexToRgba(theme.colors.bgBase, 86),
    borderTopWidth: 0,                      // RoomsHeader has no divider either
    height: TAB_BAR_H + insets.bottom,
    paddingBottom: insets.bottom,
    paddingTop: 0,
    elevation: 0,
    shadowOpacity: 0,
  }), [theme, insets.bottom]);

  // No `route` argument and no focused-route check: the bar is now
  // unconditional, because the screens that used to hide it aren't in here.
  // A screen can hide the bar for a while (an app in full screen).
  const barHidden = useTabBarHidden();
  const screenOptions = React.useMemo(() => ({
    headerShown: false,
    tabBarShowLabel: false,
    tabBarStyle: barHidden ? [barStyle, styles.barPinned, { display: 'none' }] : [barStyle, styles.barPinned],
    // false on purpose. This option mounts its own keyboard listener and runs
    // a second animation on the bar, concurrent with KeyboardShell's slide —
    // that contention is the hitch when opening search on Rooms. The bar now
    // simply stays put; RoomSearchLayer and the FAB offset by TAB_BAR_H.
    tabBarHideOnKeyboard: false,
    // Explicit zeros: the navigator otherwise applies its own safe-area
    // padding on top of ours, which is the height difference between tabs.
    safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
    freezeOnBlur: true,
    // Preloaded tabs must survive being left again: detaching would undo
    // exactly the work preloading paid for.
    detachPreviousScreen: false,
    lazy: true,
    tabBarButton: renderTabButton,
    tabBarActiveTintColor: theme.colors.accent,
    tabBarInactiveTintColor: theme.colors.textSecondary,
    // The navigator's icon wrapper is ~31×28 by default; size it to the pill so
    // the pill isn't centred on an overflowing box.
    tabBarIconStyle: styles.iconSlot,
    tabBarItemStyle: styles.item,
  }), [barStyle, theme, barHidden]);

  const homeIcon = React.useCallback(({ focused }) => (
    <TabIcon name="message-square" focused={focused} theme={theme} />
  ), [theme]);
  const notebookIcon = React.useCallback(({ focused }) => (
    <TabIcon name="book" focused={focused} theme={theme} />
  ), [theme]);
  const walletIcon = React.useCallback(({ focused }) => (
    <TabIcon name="credit-card" focused={focused} theme={theme} />
  ), [theme]);
  const settingsIcon = React.useCallback(({ focused }) => (
    <TabIcon name="settings" focused={focused} theme={theme} />
  ), [theme]);

  const homeOptions = React.useMemo(() => ({
    tabBarIcon: homeIcon,
    // Rooms is never frozen: thawing it replayed every update it missed
    // (new messages, presence, the list's order) in the frame the tab was
    // tapped — the delay before it appeared. Kept current instead, it shows
    // at once; its rows are memoised, so background updates stay cheap.
    freezeOnBlur: false,
    tabBarAccessibilityLabel: t('tabs.rooms', 'Rooms'),
  }), [homeIcon, t]);
  const notebookOptions = React.useMemo(() => ({
    tabBarIcon: notebookIcon,
    tabBarAccessibilityLabel: t('tabs.notebook', 'Library'),
  }), [notebookIcon, t]);
  const walletOptions = React.useMemo(() => ({
    tabBarIcon: walletIcon,
    tabBarAccessibilityLabel: t('tabs.wallet', 'Wallet'),
  }), [walletIcon, t]);
  const settingsOptions = React.useMemo(() => ({
    tabBarIcon: settingsIcon,
    tabBarAccessibilityLabel: t('tabs.settings', 'Settings'),
  }), [settingsIcon, t]);

  // Web (round 64): react-native-screens' web Screen drops its style when not "enabled", so the
  // tabs had no size there — on the web inactive tabs are detached (display: none) instead.
  return (
    <Tab.Navigator screenOptions={screenOptions} detachInactiveScreens={Platform.OS === 'web'}>
      <Tab.Screen name="Home" component={guard(HomeStackNavigator)} options={homeOptions} />
      <Tab.Screen name="Notebook" component={guard(NotebookStackNavigator)} options={notebookOptions} />
      <Tab.Screen name="Wallet" component={guard(WalletStackNavigator)} options={walletOptions} />
      <Tab.Screen name="Settings" component={guard(SettingsStackNavigator)} options={settingsOptions} />
    </Tab.Navigator>
  );
}

export default function AppStack() {
  const screenOptions = useStackScreenOptions();

  return (
    <View style={styles.fill}>
      <RootStack.Navigator screenOptions={screenOptions}>
        <RootStack.Screen name="Tabs" component={guard(TabsNavigator)} />
        {/* getId: opening a room / an entry that is already in the stack goes BACK
            to it (with navigateTo's pop) instead of stacking another copy — every
            copy stayed mounted, and a long session slowed the whole app down. */}
        <RootStack.Screen name="Room" getId={roomId} getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/room/RoomScreen'), 'default', FIRST) : () => guard(require('../screens/room/RoomScreen').default)} options={INSTANT_OPEN} />
        {/* A room's call (round 45 V1): over the room, from the bottom. */}
        <RootStack.Screen name="Call" getId={roomId} getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/room/CallScreen'), 'default') : () => guard(require('../screens/room/CallScreen').default)} options={{ ...TransitionPresets.ModalSlideFromBottomIOS, gestureEnabled: true, gestureDirection: 'vertical', gestureResponseDistance: 200 }} />
        <RootStack.Screen name="AssistantEditor" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/assistant/AssistantEditorScreen'), 'default') : () => guard(require('../screens/assistant/AssistantEditorScreen').default)} />
        {/* The same screens as in the Notebook tab, pushed OVER the current
            screen: opened from a conversation, Back returns to it. */}
        <RootStack.Screen name="NotesAbout" getId={assistantId} getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/AssistantNotesScreen'), 'default') : () => guard(require('../screens/notebook/AssistantNotesScreen').default)} />
        <RootStack.Screen name="ArtifactView" getId={artifactId} getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/ArtifactScreen'), 'default', FIRST) : () => guard(require('../screens/notebook/ArtifactScreen').default)} />
        {/* Round 64: projects of a server's Library hosted on the web. */}
        <RootStack.Screen name="Shared" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/SharedScreen'), 'default') : () => guard(require('../screens/notebook/SharedScreen').default)} />
        <RootStack.Screen name="Projects" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/servers/ProjectsScreen'), 'default') : () => guard(require('../screens/servers/ProjectsScreen').default)} />
        <RootStack.Screen name="CloudMachines" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/settings/MachineScreen'), 'default') : () => guard(require('../screens/settings/MachineScreen').default)} />
        {/* Round 74: a room's goals — assistants that act on their own. */}
        <RootStack.Screen name="Goals" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/room/GoalsScreen'), 'default') : () => guard(require('../screens/room/GoalsScreen').default)} />
        <RootStack.Screen name="JobsView" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/JobsScreen'), 'default') : () => guard(require('../screens/notebook/JobsScreen').default)} />
        <RootStack.Screen name="SkillEdit" getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/notebook/SkillEditScreen'), 'default') : () => guard(require('../screens/notebook/SkillEditScreen').default)} />
      </RootStack.Navigator>

      {/* Sibling of the navigator: never inside a screen, so freezeOnBlur
          can't freeze it and the Modal isn't tied to a route. */}
      <AudioPlayerHost />
      {/* A project's sheet, opened from anywhere (round 96: no Projects page). */}
      <ProjectSheetHost />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1},
  // Round 120 (asked): the tab bar keeps its order (Rooms … Settings, left to right) in Arabic and any right-to-left language.
  barPinned: { position: 'absolute', left: 0, right: 0, bottom: 0, direction: 'ltr' },
  item: { height: TAB_BAR_H , paddingVertical: 0, justifyContent: 'center' },
  iconSlot: { width: TAB_PILL.w, height: TAB_PILL.h },
  pill: {
    width: TAB_PILL.w, height: TAB_PILL.h, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center',
  },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
