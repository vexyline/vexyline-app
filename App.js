import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, InteractionManager, Pressable, ActivityIndicator, Platform } from 'react-native';
import { Provider, useDispatch, useStore } from 'react-redux';
import { initExecutorch } from 'react-native-executorch';
import { ExpoResourceFetcher } from 'react-native-executorch-expo-resource-fetcher';
import { PersistGate } from 'redux-persist/integration/react';
import BootScreen from './src/components/brand/BootScreen';
import { initAppLock, lockState } from './src/services/security/appLock';
import { messageStore } from './src/db/store';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { enableFreeze, enableScreens } from 'react-native-screens';

import 'react-native-gesture-handler';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { initDB, closeDB, gateDB } from './src/db/db';
import { queued } from './src/db/queue';
import { claim, serve, takeOver, openHere, isStandby } from './src/platform/tabLock';
import { t } from './src/i18n';
import { useSelector } from 'react-redux';
import { isRtlLang, alignBaseText } from './src/i18n/rtl';
import { currentLocale, whenLocaleReady, setLocale } from './src/i18n';
import ttsFileService from './src/services/ttsFileService';
import modelManager from './src/services/models/modelManager';
import { store, persistor } from './src/store';
import { setDraftDisk, recoverDrafts } from './src/features/notebook/documentDrafts';
import { draftDisk } from './src/features/notebook/draftDisk';
import { patchArtifact } from './src/store/slices/notebookSlice';

setDraftDisk(draftDisk);
/** Round 53: documents the app was killed while writing get back what was saved of them. */
function recoverWriting() {
  try {
    for (const p of recoverDrafts(store.getState().notebook?.artifacts)) store.dispatch(patchArtifact(p));
  } catch { /* never block the start */ }
}
import { ThemeProvider, useTheme } from './src/theme';
import { hideWebBoot, rememberBootColors } from './src/platform/webBoot';
import RootNavigator from './src/navigation/RootNavigator';
import { setGuestMode } from './src/store/slices/authSlice';
import { generateGuestId } from './src/utils/guestId';

// Must run before any navigator mounts. `freezeOnBlur` in RootNavigator is a
// no-op without this — the frozen trees keep re-rendering.
enableScreens(true);
enableFreeze(true);

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false },
  },
});

// Started at module scope so SQLite migrates while redux-persist is still
// reading AsyncStorage rather than after it. On the web, only in the tab that has the app (round 73):
// another tab answers at once with the "open in another tab" screen instead of waiting to fail.
const OTHER_TAB = 'other_tab';
const owner = isStandby() ? Promise.resolve(false) : claim();
gateDB(owner);
const dbPromise = owner.then((mine) => {
  if (!mine) throw Object.assign(new Error('open in another tab'), { code: OTHER_TAB });
  // Stepping aside for another tab (round 77): what is waiting to be saved is saved first — the
  // app's state, then every queued database write — so the other tab opens with all of it.
  serve(async () => {
    try { await persistor.flush(); } catch { /* */ }
    try { await queued(async () => {}, { background: true, label: 'handover' }); } catch { /* */ }
    await closeDB();
  });
  return initDB();
});
dbPromise.catch(() => {});

// Deferred off the startup path entirely.
InteractionManager.runAfterInteractions(() => {
  try {
    initExecutorch({ resourceFetcher: ExpoResourceFetcher });
  } catch (e) {
    console.log('[ET] initExecutorch skipped:', e.message); // Expo Go — safe no-op
  }
  // The boot-time scan in RootNavigator ran before the fetcher existed and
  // found nothing; scan again now that it does.
  modelManager.refresh();
});

/**
 * Every string in `value` that points into tts/. Shape-agnostic, so message
 * audio is kept no matter where the rooms slice stores it — the old prune only
 * kept notebook artifacts and deleted every message's audio on launch.
 */
function collectTtsUris(value, out = new Set(), depth = 0) {
  if (value == null || depth > 10) return out;
  if (typeof value === 'string') {
    if (value.includes('/tts/')) out.add(value);
    return out;
  }
  if (typeof value !== 'object') return out;
  const items = Array.isArray(value) ? value : Object.values(value);
  for (const v of items) collectTtsUris(v, out, depth + 1);
  return out;
}

function ErrorScreen({ message }) {
  return (
    <View style={styles.fallback}>
      <Text style={styles.errTitle}>{t('boot.dbFailed', "Couldn't open the local database")}</Text>
      <Text style={styles.errBody}>{message}</Text>
    </View>
  );
}

/** Web (round 73): the app is open in another tab — use it there, or move it here with one tap. */
function OtherTabScreen() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const here = async () => {
    setBusy(true); setFailed(false);
    const ok = await takeOver();
    if (ok) openHere(); else { setBusy(false); setFailed(true); }
  };
  return (
    <View style={styles.fallback}>
      <Text style={styles.tabTitle}>{t('boot.otherTab', 'Vexyline is open in another tab')}</Text>
      <Text style={styles.tabBody}>{t('boot.otherTabBody', 'It can be open in one tab at a time. Keep using it there, or move it to this tab.')}</Text>
      <Pressable onPress={here} disabled={busy} accessibilityRole="button" style={({ hovered }) => [styles.tabBtn, hovered && { opacity: 0.9 }]}>
        {busy ? <ActivityIndicator color="#0C0C0F" /> : <Text style={styles.tabBtnText}>{t('boot.useHere', 'Use here')}</Text>}
      </Pressable>
      {failed && <Text style={styles.errBody}>{t('boot.otherTabStuck', "The other tab didn't answer. Close it, then tap Use here again.")}</Text>}
    </View>
  );
}

/**
 * Renders `children` immediately and keeps the native splash up until the DB
 * is ready. No tree swap, so RootNavigator mounts exactly once.
 */
function AppBootstrap({ children }) {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const [db, setDb] = useState({ state: 'loading', error: null });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return undefined;
    ran.current = true;
    let alive = true;
    let task;

    // One-shot decision: read the store directly instead of subscribing.
    const auth = reduxStore.getState().auth;
    if (!auth.token && !auth.guestId) {
      dispatch(setGuestMode({ guestId: generateGuestId(), displayName: 'Guest' }));
    }

    dbPromise
      .then(() => alive && setDb({ state: 'ready', error: null }))
      .catch(e => {
        if (e?.code === OTHER_TAB) { if (alive) setDb({ state: 'otherTab', error: null }); return; }
        console.error('[db] init failed', e);
        if (alive) setDb({ state: 'error', error: e?.message || String(e) });
      });

    // Orphan cleanup. Only after the DB is up, and never on the first frames.
    dbPromise.then(async () => {
      if (!alive) return;
      task = InteractionManager.runAfterInteractions(() => {
        if (!alive) return;
        const keep = collectTtsUris(reduxStore.getState());

        // ⚠️ If message audio lives in SQLite rather than redux, add it here
        // before pruning, e.g.:
        // const rows = await db.getAllAsync(
        //   'SELECT audio_uri FROM messages WHERE audio_uri IS NOT NULL');
        // rows.forEach(r => keep.add(r.audio_uri));

        ttsFileService.prune([...keep]);
      });
    }).catch(() => {});

    return () => { alive = false; task?.cancel?.(); };
  }, [dispatch, reduxStore]);

  // THE BOOT GATE: the boot screen (it looks like the native splash — a
  // seamless handover) stays until the database is ready, the LOCK state is
  // known (a locked app opens straight on the lock screen — the list used to
  // show first, titles visible, then the lock), and the conversation previews
  // are loaded (capped, so startup never hangs on them). Before: black gap,
  // half-empty list, then the lock.
  const [gateOpen, setGateOpen] = useState(false);
  const [bootDone, setBootDone] = useState(false);
  useEffect(() => {
    if (db.state !== 'ready') return undefined;
    let alive = true;
    const cap = new Promise(r => setTimeout(r, 700));
    Promise.all([
      initAppLock().catch(() => {}),
      Promise.race([messageStore.warmPreviews().catch(() => {}), cap]),
      // Round 140: the web fetches its language — the one chosen in Settings, else the device's — and the
      // app opens in it (never longer than 2.5 s).
      Promise.race([(() => { const lang = reduxStore.getState().ui?.appLanguage; if (lang) setLocale(lang); return whenLocaleReady(); })(), new Promise(r => setTimeout(r, 2500))]),
    ]).then(() => {
      if (!alive) return;
      // Locked (round 57): the native splash hands over STRAIGHT to the lock
      // screen — no animated loading first; that plays after the unlock
      // (RootNavigator), while the app mounts.
      if (lockState().locked) setBootDone(true);
      setGateOpen(true);
    });
    return () => { alive = false; };
  }, [db.state, reduxStore]);

  useEffect(() => {
    // The native splash stays until the gate opens (it looks the same as our
    // boot screen), then hands over — to the lock screen when locked, to the
    // boot animation otherwise. Never to a black frame.
    if (db.state === 'error' || db.state === 'otherTab' || gateOpen) { SplashScreen.hideAsync().catch(() => {}); hideWebBoot(); }
  }, [db.state, gateOpen]);
  // The web: the theme's colours for the page's first frame next time (round 77).
  const themeNow = useTheme();
  useEffect(() => { if (Platform.OS === 'web') rememberBootColors(themeNow?.colors); }, [themeNow]);
  useEffect(() => {
    // A slow database never keeps the native splash forever: the boot screen takes over.
    const t = setTimeout(() => { SplashScreen.hideAsync().catch(() => {}); hideWebBoot(); }, 6000);
    return () => clearTimeout(t);
  }, []);

  if (db.state === 'otherTab') return <OtherTabScreen />;
  if (db.state === 'error') return <ErrorScreen message={db.error} />;
  // The app mounts UNDER the boot animation once the gate opens; the animation
  // speeds up to finish, fades out, and only then unmounts — no cut.
  return (
    <>
      {gateOpen && children}
      {!bootDone && <BootScreen ready={gateOpen} onDone={() => setBootDone(true)} />}
    </>
  );
}

/**
 * Round 120 — Arabic on the web: react-native-web reads the writing direction from a parent's `dir` (its
 * texts' "start" becomes right, marginStart flips); the page's own `dir` is not enough. The app's root carries
 * it, and the tree is drawn again when the direction changes (switching to or from Arabic). Phones flip with
 * I18nManager after a restart (src/i18n/rtl.js) and need nothing here.
 */
function DirectionRoot({ children }) {
  const lang = useSelector(s => s.ui.appLanguage) || currentLocale();
  if (Platform.OS !== 'web') return children;
  const dir = isRtlLang(lang) ? 'rtl' : 'ltr';
  if (typeof document !== 'undefined' && document.documentElement.dir !== dir) document.documentElement.dir = dir;   // before any icon asks (isRtlNow)
  alignBaseText(dir === 'rtl');   // texts without their own alignment sit on the page's side (src/i18n/rtl.js)
  return <View key={dir} dir={dir} style={styles.fill}>{children}</View>;
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaProvider>
        <Provider store={store}>
          <QueryClientProvider client={queryClient}>
            <DirectionRoot>
            <ThemeProvider>
              {/* loading is null: the native splash already covers this. */}
              <PersistGate loading={<BootScreen />} persistor={persistor} onBeforeLift={recoverWriting}>
                <AppBootstrap>
                  <RootNavigator />
                </AppBootstrap>
              </PersistGate>
            </ThemeProvider>
            </DirectionRoot>
          </QueryClientProvider>
        </Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#0C0C0F' },
  fallback: {
    flex: 1, backgroundColor: '#0C0C0F',
    alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8,
  },
  errTitle: { color: '#FF5A5A', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  errBody: { color: '#8A8A99', fontSize: 12, textAlign: 'center' },
  tabTitle: { color: '#F2F4F8', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  tabBody: { color: '#A3A8B5', fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 360, marginBottom: 12 },
  tabBtn: { minWidth: 160, height: 44, borderRadius: 22, backgroundColor: '#F2F4F8', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  tabBtnText: { color: '#0C0C0F', fontSize: 15, fontWeight: '700' },
});
