import { linking } from './linking';
import { isGgufActive, unloadGguf, refreshGguf, setGgufGpuPref } from '../services/gguf/store';
import { can, IS_DESKTOP } from '../platform/capabilities';
import { configureCloudServices, configureGuestCloud } from '../services/server/cloudServices';
import React, { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavigationContainer, DarkTheme, CommonActions } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { setGuestMode } from '../store/slices/authSlice';
import { setDefaultLanguages } from '../store/slices/uiSlice';
import { generateGuestId } from '../utils/guestId';
import { isSharedPath } from '../services/share/sharedPath';

import useAppBoot from '../app/useAppBot';

import AuthStack from './AuthStack';
import AppStack from './AppStack';
import ETModelHost from '../services/ETModelHost';
import { DEFAULT_LLM_ID, DEFAULT_STT_ID } from '../constants/models';
import { DEFAULT_VOICE_ID } from '../constants/voices';
import ConfirmDialogHost from '../components/ui/ConfirmDialogHost';
import { configureRegistry } from '../services/llm/registry';
import { configureNetwork } from '../services/network/proxy';
import { configureAppState } from '../services/appState';
import { configureServers } from '../services/server/instances';
import { configureRoomSync } from '../services/server/roomSync';
import { configurePeopleSync } from '../services/server/peopleSync';
import { configureNotebookSync } from '../services/server/notebookSync';
import { configureServerNotebook } from '../services/server/serverNotebook';
import { configureMessageAlerts } from '../services/notify/messageAlerts';
import { configureHostNotify } from '../services/notify/hostNotify';
import { configureApprovals } from '../features/approvals/approvals';
import { configureDeviceGoals } from '../services/goals/deviceGoals';
import { navRef } from './navRef';
import { useShortcutsHost, useCallOverlay } from '../services/shortcuts/useShortcutsHost';
import WindowFrame from '../components/desktop/WindowFrame';
import { deepLinkTarget } from '../services/server/pairLink';
import { appPathOf } from '../features/links/appPath';
import { openAppPath, flushAppPath } from './openPath';
import { onDeepLinks } from '../platform/desktop';
import { startUpdateChecks, installUpdate, openReleases } from '../services/desktop/updates';
import { followTrayLanguage } from '../services/desktop/tray';
import { Linking, Platform } from 'react-native';

// Round 87: the address the web app was opened at. A shared link (/shared/<token>) opens for
// anyone — a visitor who isn't signed in becomes a guest at once and lands on what was shared.
const BOOT_PATH = Platform.OS === 'web' && typeof window !== 'undefined' && window.location ? `${window.location.pathname}${window.location.search}` : '';
import { openRoomById } from '../features/jobs/openJob';
import { configureServerSync } from '../services/server/serverSync';
import { followWorkspaceWrites } from '../services/map';
import { applyThemeIcon } from '../services/brand/appIcon';
import { initAppLock, lockState } from '../services/security/appLock';
import { useAppLock } from '../components/security/useAppLock';
import { startKeyboardResume } from '../services/keyboardResume';
// Registers the page hook early: a room's "Noted" chips load with its messages.
import '../features/notes/notedStore';
import { configureFolders, configureServerScope, configureAssistants } from '../features/notebook/access';
import LockScreen from '../components/security/LockScreen';
import SnapshotHost from '../components/model3d/SnapshotHost';
import ReportSheet from '../components/moderation/ReportSheet';
import BootScreen from '../components/brand/BootScreen';
import StateUnread from '../components/brand/StateUnread';
import NotifyHost from '../components/ui/NotifyHost';
import CelebrateHost from '../components/ui/Celebrate';
import WalletEngineHost from '../components/wallet/WalletEngineHost';
import SayPanel from '../components/speech/SayPanel';
import ThemedStatusBar from '../components/chrome/ThemedStatusBar';
import SandboxHost from '../components/exec/SandboxHost';
import { startScheduler } from '../services/workflows/scheduler';
import { startProxyManager } from '../services/network/proxyManager';
import modelManager from '../services/models/modelManager';
import { store } from '../store';
import { onStorageHealth, storageHealth } from '../store/safeStorage';
import { notify } from '../ui/notifyStore';
import { t as tx } from '../i18n';

// The saved state could not be read / was too large (store/safeStorage.js): say so once.
function storageNotice(h) {
  if (h.unavailable && !h.paused.length) { notify({ kind: 'info', icon: 'eye-off', text: tx('storage.private', 'This browser window does not keep the app’s data (a private window?) — everything works, but it is forgotten when you reload or close it.') }); return; }
  if (h.paused.length) notify({ kind: 'error', icon: 'alert-triangle', text: tx('storage.paused', 'Saved app state could not be read — saving is paused so nothing is overwritten. Your messages and files are safe. See Settings → Diagnostics.') });
  else if (h.usedBackup.length) notify({ kind: 'info', icon: 'rotate-ccw', text: tx('storage.backup', 'The saved app state was damaged — the last good copy was loaded.') });
  else if (h.refused.length) notify({ kind: 'error', icon: 'alert-triangle', text: tx('storage.tooBig', 'The app state got too large to save safely — the last good save is kept. See Settings → Diagnostics.') });
}

const TerminalNavTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#0C0C0F',
    card: '#131318',
    text: '#F0EFE8',
    border: '#222230',
    primary: '#00E5A0',
    notification: '#00E5A0',
  },
};
  
  configureRegistry(store);
  configureNetwork(store);
  configureAppState(store);
  // Calls (round 47 K1): loaded at start, so every connection to a host checks
  // the calls this phone is listed in, and a call ringing plays its ringtone.
  require('../services/calls/calls');   // eslint-disable-line global-require
  // Linked Vexyline servers connect once the saved list is loaded (services/server).
  configureServers(store);
  configureRoomSync(store);
  configurePeopleSync(store);
  configureNotebookSync(store);
  configureServerSync(store);
  // Round 66: a hosted Vexyline's models and web search become connections (no key of your own).
  configureCloudServices(store);
  // Round 74: no account yet → the Cloud's free model and search as a guest, so Vexy answers at once.
  configureGuestCloud(store);
  configureServerNotebook(store);
  // Messages from people while you are elsewhere → a notification; tapping it opens the room.
  configureMessageAlerts(store, { onOpenRoom: (roomId) => { if (navRef.isReady()) openRoomById(navRef, store, roomId); } });
  // Push from your hosts (app closed), mutes / blocks mirrored to them, assistants' notifications (round 37).
  configureHostNotify(store, {
    onOpenRoom: (roomId) => { if (navRef.isReady()) openRoomById(navRef, store, roomId); },
    onOpenJobs: () => { if (navRef.isReady()) navRef.navigate('Settings', { screen: 'SettingsJobs', initial: false }); },
    // Round 121: an assistant asks for your OK.
    // Round 122: Approvals is a page of the Rooms tab.
    onOpenApprovals: () => { if (navRef.isReady()) navRef.navigate('Tabs', { screen: 'Home', params: { screen: 'Approvals', initial: false } }); },
  });
  configureApprovals(store);
  // Round 121 (phase 8): goals on this device — encrypted rooms, rooms on no host, offline.
  configureDeviceGoals(store);
  // vexyline://pair · invite · join links open their sheet (round 37 N4).
  const openLink = (url) => {
    // The ongoing call's notification (round 48): straight to the call screen.
    if (/^vexyline:\/\/call\b/i.test(String(url || ''))) {
      // An incoming call's notification (round 50): its room, answered when Answer was pressed.
      const q = String(url).match(/[?&]room=([^&]+)/);
      if (q) {
        let hostRoom = q[1];
        try { hostRoom = decodeURIComponent(hostRoom); } catch { /* as it is */ }
        require('../services/server/roomSync').openCallLink(hostRoom, { answer: /[?&]answer=1/.test(url) });   // eslint-disable-line global-require
        return;
      }
      const cur = require('../services/calls/callStore').currentCall();   // eslint-disable-line global-require
      const go = () => { if (cur && navRef.isReady()) navRef.navigate('Call', { roomId: cur.localRoomId }); };
      if (navRef.isReady()) go(); else setTimeout(go, 1200);
      return;
    }
    const target = deepLinkTarget(url);
    if (!target) {
      // A page of the app (round 118): vexyline://rooms/…, vexyline://open/…, and on the phone and the
      // desktop app the web app's own addresses.
      const path = appPathOf(url, { https: Platform.OS !== 'web' || IS_DESKTOP });
      if (path) openAppPath(path);
      return;
    }
    const go = () => navRef.navigate('Settings', { screen: 'SettingsConnections', params: { link: target.text, at: Date.now() }, initial: false });
    if (navRef.isReady()) go(); else setTimeout(() => { if (navRef.isReady()) go(); }, 1200);
  };
  Linking.getInitialURL().then(openLink).catch(() => {});
  Linking.addEventListener?.('url', ({ url }) => openLink(url));
  // The desktop app (round 118): links the system hands it (deep-link plugin; lib.rs), and its updates.
  if (IS_DESKTOP) {
    onDeepLinks(openLink);
    followTrayLanguage(store);
    startUpdateChecks((offer) => notify(offer.kind === 'install'
      ? { kind: 'info', icon: 'download', ms: 30000, text: tx('update.ready', 'Vexyline {{v}} is out', { v: offer.version }),
        actions: [{ label: tx('update.restart', 'Restart and update'), run: () => installUpdate().catch(e => notify({ kind: 'error', icon: 'alert-triangle', text: tx('update.failed', 'The update did not install'), detail: String(e?.message || e) })) }] }
      : { kind: 'info', icon: 'download', ms: 30000, text: tx('update.ready', 'Vexyline {{v}} is out', { v: offer.version }),
        detail: tx('update.package', 'Update it with your package manager, or download it.'),
        actions: [{ label: tx('update.download', 'Download'), run: openReleases }] }));
  }
  // Round 190: the web app — a new version on the server is offered as Reload (it took Shift+F5).
  if (Platform.OS === 'web' && !IS_DESKTOP && !__DEV__) {
    const { watchForUpdates, reloadApp } = require('../platform/web/appVersion');   // eslint-disable-line global-require
    // One button, on the pill itself (a detail would fold it away).
    watchForUpdates(() => notify({ kind: 'info', icon: 'download', ms: 10 * 60_000, text: tx('update.web', 'A new version of Vexyline is ready'),
      actions: [{ label: tx('update.reload', 'Reload'), run: reloadApp }] }));
  }
  // Every workspace write re-maps its file (the map never goes stale).
  followWorkspaceWrites();
  // Entries inherit their folder's access (features/notebook/access).
  configureFolders(() => store.getState().notebook?.folders || []);
  configureAssistants((id) => (store.getState().contacts?.contacts || []).find(c => c.id === id && c.type === 'assistant') || null);
  // …and where an assistant is working (a server's Library stays in its server).
  configureServerScope({
    room: (id) => (store.getState().rooms?.rooms || []).find(r => r.id === id) || null,
    server: (id) => (store.getState().contacts?.servers || []).find(x => x.id === id) || null,
  });
modelManager.refresh();


// Screens above the tabs that stay mounted. Room → entry → room … could stack
// without end (each one attached, with its lists, keyboard and player
// listeners) and a long session crawled; past this the oldest are dropped.
const MAX_ROOT_ROUTES = 6;
function capRootStack(state) {
  const routes = state?.routes;
  if (!routes || routes.length <= MAX_ROOT_ROUTES || routes[0]?.name !== 'Tabs') return;
  const kept = [routes[0], ...routes.slice(-(MAX_ROOT_ROUTES - 1))];
  navRef.dispatch(CommonActions.reset({ ...state, routes: kept, index: kept.length - 1 }));
}

// The browser tab's title on the web: "Rooms · Vexyline".
// The page's own title stays (round 91, asked for: "the titles on tabs change after the app is loaded"):
// the one index.html gives is the tab's title for the whole visit.
const DOCUMENT_TITLE = { enabled: false };

export default function RootNavigator() {
  // The app icon follows the theme where the platform allows it
  // (services/brand/appIcon — a no-op without the native module).
  const activeThemeName = useSelector(st => st.ui.activeTheme);
  const appLanguage = useSelector(st => st.ui.appLanguage);
  const localEmbedModel = useSelector(st => st.ui.localEmbedModel) || null;
  const navState = useRef(undefined);
  // App lock: locked at start if a PIN is set (services/security/appLock).
  useEffect(() => { initAppLock(); startScheduler(); startProxyManager(); startKeyboardResume(); }, []);
  useEffect(() => { storageNotice(storageHealth()); return onStorageHealth(storageNotice); }, []);
  useEffect(() => { applyThemeIcon(activeThemeName); }, [activeThemeName]);

  useAppBoot();
  // Round 137: keyboard shortcuts (yours over the defaults; global ones on the desktop) and the
  // desktop's call overlay.
  useShortcutsHost();
  useCallOverlay();
  const { isGuest, token } = useSelector(state => state.auth);
  const onboardingDone = useSelector(state => state.ui.onboardingDone);

  // ExecuTorch hooks bind one model for their lifetime — there is no
  // swap-in-place. ETModelHost keys EACH engine on its own id, so changing
  // one in Settings remounts that engine only (see ETModelHost).
  const activeLLMModel = useSelector(state => state.ui.activeLLMModel) || DEFAULT_LLM_ID;
  // Round 117: what GGUF models are on this device (the "model ready" checks read it).
  useEffect(() => { if (can('ggufModels')) refreshGguf().catch(() => {}); }, []);
  // Back to an ExecuTorch model: the GGUF one leaves memory.
  useEffect(() => { if (!isGgufActive(activeLLMModel)) unloadGguf().catch(() => {}); }, [activeLLMModel]);
  // The GPU or not (round 118) — the engine reads it when it loads a model.
  const ggufGpu = useSelector(st => st.ui.ggufGpu);
  useEffect(() => { setGgufGpuPref(ggufGpu); }, [ggufGpu]);
  const activeVoice = useSelector(state => state.ui.activeVoice) || DEFAULT_VOICE_ID;
  const activeSTTModel = useSelector(state => state.ui.activeSTTModel) || DEFAULT_STT_ID;

  const showApp = (!!token && !isGuest) || (isGuest && onboardingDone);
  // Round 190: the saved state was not read at this start — said, instead of a first screen that looks
  // signed out (signing in there built a second, empty app over the stored one).
  const [stateUnread, setStateUnread] = useState(() => storageHealth().paused.includes('persist:root'));
  const dispatch = useDispatch();
  const visitor = !showApp && isSharedPath(BOOT_PATH);
  useEffect(() => {
    if (!visitor) return;
    const lang = appLanguage || 'en';
    dispatch(setGuestMode({ guestId: generateGuestId(), displayName: 'Guest' }));
    dispatch(setDefaultLanguages({ sourceLang: lang, targetLang: lang }));
  }, [visitor]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Locked at start (round 56): the PIN pad has the phone to itself — the app, its model engines and
  // the sandbox mount only once it is unlocked. They mounted UNDER the lock and every tap on the pad
  // waited behind them. Once unlocked, they stay (a later lock covers them as before).
  const lock = useAppLock();
  const [opened, setOpened] = useState(() => !lockState().locked);
  // The app is BUILT while you unlock (round 60): half a second after the PIN pad is up, the app
  // starts mounting under it as a TRANSITION — React yields to every tap on the pad, so the pad
  // stays quick (mounting it at once, round 56, made each tap wait). Unlocked before it is done:
  // the logo covers the rest, as before. Unlocked after: the rooms are simply there.
  useEffect(() => {
    if (opened) return undefined;
    const timer = setTimeout(() => startTransition(() => setOpened(true)), 500);
    return () => clearTimeout(timer);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // After the unlock (round 57): the animated loading screen covers the app while it mounts — no
  // black frame between the PIN pad and the rooms. It fades once navigation is ready and drawn.
  const [booting, setBooting] = useState(false);
  const [navReady, setNavReady] = useState(false);
  // The logo FIRST (round 58): it is painted in its own frame, then the app mounts under it —
  // mounting both in one commit left an empty frame while the whole app was built.
  useLayoutEffect(() => {
    if (lock.locked || opened) return undefined;
    setBooting(true);
    let f2 = 0;
    const f1 = requestAnimationFrame(() => { f2 = requestAnimationFrame(() => setOpened(true)); });
    return () => { cancelAnimationFrame(f1); cancelAnimationFrame(f2); };
  }, [lock.locked, opened]);
  useEffect(() => {
    if (!booting) return undefined;
    const cap = setTimeout(() => setNavReady(true), 4000);   // never stuck on it
    return () => clearTimeout(cap);
  }, [booting]);
  const onNavReady = useCallback(() => {
    flushAppPath();   // a link the app was opened with (round 118)
    // Two frames: the first screen has drawn before the curtain lifts.
    requestAnimationFrame(() => requestAnimationFrame(() => setNavReady(true)));
  }, []);

  return (
    // Models load once here rather than per-room, so leaving a conversation no
    // longer tears down the LLM and TTS engines.
    <>
      {/* Engines BESIDE the app, each keyed on its own model: switching one
          reloads only that engine and never remounts the navigator. */}
      {/* Round 117: a GGUF model answers with llama.cpp — ExecuTorch loads no assistant model then. */}
      {opened && <ETModelHost llmId={isGgufActive(activeLLMModel) ? null : activeLLMModel} voiceId={activeVoice} sttId={activeSTTModel} embedId={localEmbedModel} />}
      {/* Pictures of 3D models for assistants (round 88), drawn off screen while one is asked for. */}
      {opened && <SnapshotHost />}
      {/* A language change re-renders the whole app (text translated with the
          global t() follows), and the navigation state is kept: you stay
          where you were. */}
      {opened && !visitor && <NavigationContainer
        key={appLanguage || 'device'}
        theme={TerminalNavTheme}
        initialState={navState.current}
        ref={navRef}
        linking={linking}
        documentTitle={DOCUMENT_TITLE}
        onStateChange={(st2) => { navState.current = st2; capRootStack(st2); flushAppPath(); }}
        onReady={onNavReady}
      >
        {showApp ? <AppStack /> : stateUnread ? <StateUnread onContinue={() => setStateUnread(false)} /> : <AuthStack />}
      </NavigationContainer>}
      {/* The one status bar, following the theme (dark icons on light themes). */}
      <ThemedStatusBar />
      {/* The hidden in-app sandbox for js / python steps (WASM). */}
      {opened && <SandboxHost />}
      {/* The floating pronunciation panel (skill "pronunciation"). */}
      <SayPanel />
      {/* The notification pills (exports, saves, results). */}
      <NotifyHost />
      {/* Round 139: confetti when something you made goes live (off with reduce motion). */}
      <CelebrateHost />
      <WalletEngineHost />
      {/* Over everything while the app is locked (PIN). */}
      {opened && <ReportSheet />}
      <LockScreen />
      {booting && !lock.locked && <BootScreen ready={navReady} onDone={() => setBooting(false)} />}
      <ConfirmDialogHost />
      {/* Round 138: the desktop app's own frame — drag, double-click, edges, corner buttons. */}
      <WindowFrame />
    </>
  );
}
