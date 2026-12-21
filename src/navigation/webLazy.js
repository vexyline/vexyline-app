/**
 * Round 163 — ON THE WEB, A SCREEN'S CODE IS DOWNLOADED WHEN IT IS FIRST OPENED (or at idle after the app has
 * drawn), not with the first page: AppStack names each screen as
 *
 *   getComponent={process.env.EXPO_OS === 'web' ? webLazy(() => import('../screens/X'), 'default') : () => guard(require('../screens/X').default)}
 *
 * The build replaces process.env.EXPO_OS, so phones keep the synchronous require (nothing changes there)
 * and the web bundle has an import() per screen, which Expo turns into a file of its own.
 *
 *  - The screen shows its own error page if it throws (guard), and a quiet placeholder while its file
 *    arrives — after 250 ms a spinner, never a flash for a file already cached; after 15 s Back and Reload
 *    (round 190), and when the file is gone because the app was updated, Reload instead of Try again.
 *  - A file that cannot be fetched (no connection, an update removed it) shows the error page; its Try
 *    again fetches it again (a failed lazy component is never reused).
 *  - preloadScreens() fetches every screen's file right after the first screen has drawn, the often-opened
 *    ones first (FIRST), four at a time, so the next taps are instant; the service worker keeps them for
 *    offline use.
 */
import React, { Suspense, useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { guard } from '../components/ui/ScreenErrorBoundary';
import { useTheme } from '../theme';
import { useT } from '../i18n/useT';
import { newerVersion, reloadApp } from '../platform/web/appVersion';

const loaders = [];
const loaded = new Map();     // the loader → its module, once fetched
/** A screen opened often (a tab, a room, an entry): fetched before the others (round 173). */
export const FIRST = { first: true };

/** Round 190: past this the spinner says so and offers Back and Reload (the call screen spun with no way out). */
export const SLOW_MS = 15000;

function Actions({ navigation, onRetry, reload }) {
  const { colors: c } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', gap: 24 }}>
      {!!navigation?.canGoBack?.() && (
        <Pressable onPress={() => navigation.goBack()} accessibilityRole="button" hitSlop={8}>
          <Text style={{ color: c.textSecondary, fontWeight: '700', fontSize: 14 }}>{t('common.back', 'Back')}</Text>
        </Pressable>
      )}
      {!!onRetry && !reload && (
        <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
          <Text style={{ color: c.accent, fontWeight: '700', fontSize: 14 }}>{t('common.retry', 'Try again')}</Text>
        </Pressable>
      )}
      {!!reload && (
        <Pressable onPress={reloadApp} accessibilityRole="button" hitSlop={8}>
          <Text style={{ color: c.accent, fontWeight: '700', fontSize: 14 }}>{t('update.reload', 'Reload')}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Placeholder({ navigation }) {
  const { colors: c } = useTheme();
  const t = useT();
  const [slow, setSlow] = useState(0);   // 0 · 1 the spinner · 2 still nothing after SLOW_MS
  useEffect(() => {
    const a = setTimeout(() => setSlow(1), 250);
    const b = setTimeout(() => setSlow(2), SLOW_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: c.bgBase, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
      {slow > 0 && <ActivityIndicator color={c.accent} />}
      {slow > 1 && (
        <>
          <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>{t('nav.loadSlow', 'This screen is taking long to download.')}</Text>
          <Actions navigation={navigation} reload />
        </>
      )}
    </View>
  );
}

function LoadFailed({ onRetry, navigation }) {
  const { colors: c } = useTheme();
  const t = useT();
  // Round 190: the file is gone because the app was updated (a tab open on the version before) — no
  // retry brings it back; the new version does.
  const [updated, setUpdated] = useState(false);
  useEffect(() => { let on = true; newerVersion().then((v) => { if (on && v) setUpdated(true); }); return () => { on = false; }; }, []);
  return (
    <View style={{ flex: 1, backgroundColor: c.bgBase, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
      <Feather name={updated ? 'download' : 'wifi-off'} size={24} color={c.textGhost} />
      <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>{updated
        ? t('nav.loadUpdated', 'Vexyline was updated. Reload to open this screen — nothing is lost.')
        : t('nav.loadFailed', 'This screen could not be downloaded. Check the connection.')}</Text>
      <Actions navigation={navigation} onRetry={onRetry} reload={updated} />
    </View>
  );
}

/** Catches only a file that could not be fetched: the screen's own errors are caught by guard() inside. */
class LoadBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* shown below */ }
  render() { return this.state.failed ? <LoadFailed onRetry={this.props.onRetry} navigation={this.props.navigation} /> : this.props.children; }
}

/** The getComponent of a screen whose code comes in its own file. `pick` is the export ('default' or a name).
 *  It returns the SAME component every time (a different one would remount the screen and lose its state). */
export function webLazy(load, pick = 'default', { first = false, placeholder = null } = {}) {
  if (first) loaders.splice(loaders.filter((l) => l.first).length, 0, Object.assign(load, { first: true }));
  else loaders.push(load);
  const lazyOf = () => React.lazy(() => load().then((m) => { loaded.set(load, m); return { default: guard(m[pick], pick) }; }));
  let made = null;
  return () => {
    if (made) return made;
    function Screen(props) {
      const mod = loaded.get(load);
      const [attempt, setAttempt] = useState(() => ({ n: 0, Lazy: mod ? null : lazyOf() }));
      if (!attempt.Lazy && mod) { const G = guard(mod[pick], pick); return <G {...props} />; }
      return (
        <LoadBoundary key={attempt.n} navigation={props.navigation} onRetry={() => setAttempt((a) => ({ n: a.n + 1, Lazy: lazyOf() }))}>
          {/* Round 177: a screen can bring its own shape (the wallet's skeleton) instead of the spinner. */}
          <Suspense fallback={placeholder ? React.createElement(placeholder) : <Placeholder navigation={props.navigation} />}><attempt.Lazy {...props} /></Suspense>
        </LoadBoundary>
      );
    }
    Screen.displayName = `Lazy(${pick})`;
    made = Screen;
    return made;
  };
}

/**
 * Every screen's file, after the first screen has drawn: the often-opened ones first, then the rest, `at` at a
 * time (round 173: one by one at idle took a minute or more, and a screen opened before its turn spun).
 * A file fetched is kept by the service worker, so later visits take them from there.
 */
export function preloadScreens({ at = 4 } = {}) {
  let stop = false;
  let i = 0;
  const lane = () => {
    while (!stop && i < loaders.length && loaded.has(loaders[i])) i += 1;
    if (stop || i >= loaders.length) return;
    const load = loaders[i++];
    load().then((m) => loaded.set(load, m), () => {}).finally(lane);
  };
  for (let n = 0; n < at; n++) lane();
  return () => { stop = true; };
}

/** The order screens are fetched in (tested). */
export const preloadOrder = () => loaders.slice();

export const screenFileCount = () => loaders.length;
