/**
 * An App entry on its screen.
 *
 *   starter      what shows first: the app's icon, name and Start (app/AppStarter)
 *                — on it, pulling past the top / bottom opens the previous /
 *                next entry like any other entry. Nothing heavy is mounted.
 *   running      the app fills the space under the header. No pulls (the app
 *                owns its gestures); Exit in the tools returns to the starter.
 *   tools        a thin tip on the right edge (app/AppControls EdgePanel):
 *                Start / Exit, Full screen, Reload, Files, Settings
 *   Files        the project, as for a workspace — over the app (it keeps running)
 *   Settings     icon, permissions, data, screen, developer tools (app/AppSettings)
 *   full screen  the header goes, the system bars hide; Android Back leaves.
 *                Below the status bar's place — or under it too, when the app
 *                asks for the whole screen (Settings, or app.json "screen":
 *                "edge"); vexy.screen tells it the bars' sizes either way.
 *                The SAME app instance: entering or leaving never restarts it.
 *   console      Settings → Developer: errors and logs over the app
 *   hot reload   the app restarts when its files are saved (journal events)
 *   bridge       window.vexy (services/apps/bridge)
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, BackHandler, useWindowDimensions, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { useDispatch, useStore } from 'react-redux';
import { EdgePanel } from './app/AppControls';
import AppSettings, { appSettingsOf } from './app/AppSettings';
import AppConsole from './app/AppConsole';
import AppStarter from './app/AppStarter';
import AppLoading from './app/AppLoading';
import NeighborPull, { PullScrollView } from './NeighborPull';
import { ScreenErrorBoundary } from '../ui/ScreenErrorBoundary';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onWorkspaceChange } from '../../services/workspace/journal';
import CanvasApp from '../../engine/CanvasApp';
import { WorkspacePanel } from './WorkflowPanels';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import { appPage } from '../../services/apps/appPage';
import { makeAppProject } from '../../services/apps/appProject';
import { bridgeScript, replyScript, screenScript, themeFor, handleAppMessage, recordAppUse, NEEDS_GRANT } from '../../services/apps/bridge';
import { setImmersive, allowRotation } from '../../services/media/immersive';
import { notify } from '../../ui/notifyStore';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { setDraft } from '../../store/slices/roomsSlice';
import { store } from '../../store';
import { mayChange } from '../../features/notebook/artifactActions';
import { openRoomById } from '../../features/jobs/openJob';
import { runWorkflow } from '../../services/workflows/engine';
import { saveExport } from '../../services/workspace/transfer';
import { strToU8 } from 'fflate';
import { appNavigation, openExternal } from '../../utils/safeLink';
import { createAppNet } from '../../services/apps/appNet';
import { connectionOf, onServerEvent, linkedInstance } from '../../services/server/instances';
import { fetchAwaitingFiles } from '../../services/server/directory';
import { framesOtherSites } from '../../platform/frameable';
import ActionSheet from '../ui/ActionSheet';
import { t as tx } from '../../i18n';

let WebView = null;
try { WebView = require('react-native-webview').WebView; } catch { WebView = null; }   // eslint-disable-line global-require

/** An app entry that is a web address (round 64) — https only. */
export const isWebApp = (a) => typeof a?.url === 'string' && /^https:\/\/[^\s/]+/i.test(a.url) && !a.workspaceId;

/**
 * The app's page: the entry's HTML, or built from its project → { html, problems } | null.
 * Built only while `on` (the starter needs none of it). A one-page app being
 * written changes on every streamed part: the running page takes the newest
 * text at most every 1.5 s, never per token (that re-loaded the web view many
 * times a second — the crash when opening an app still being written).
 */
function useAppHtml(artifact, reloadKey, on) {
  const [out, setOut] = useState(null);
  const lastAt = useRef(0);
  useEffect(() => {
    if (!on) return undefined;
    // A WEB APP (round 64): a site — a project hosted on Vexyline, or your own domain — opened here.
    if (isWebApp(artifact)) { setOut({ uri: artifact.url, html: '', problems: [], remote: true }); return undefined; }
    if (!artifact.workspaceId) {
      const html = String(artifact.content || '');
      const wait = Math.max(0, 1500 - (Date.now() - lastAt.current));
      const t = setTimeout(() => { lastAt.current = Date.now(); setOut({ html, problems: [] }); }, out ? wait : 0);
      return () => clearTimeout(t);
    }
    let live = true;
    appPage(artifact)
      .then(r => live && setOut(r))
      .catch(e => live && setOut({ html: `<pre style="color:#e5484d;padding:16px">${String(e?.message || e)}</pre>`, problems: [] }));
    return () => { live = false; };
  }, [artifact.workspaceId, artifact.content, artifact.url, reloadKey, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return out;
}

/** True while the app's files were changed in the last few seconds (an assistant writing it). */
function useBeingWritten(artifact) {
  const [busy, setBusy] = useState(!!artifact.writing);
  useEffect(() => {
    if (artifact.writing) { setBusy(true); return undefined; }
    let t = null;
    const off = artifact.workspaceId ? onWorkspaceChange((ws) => {
      if (ws !== artifact.workspaceId) return;
      setBusy(true); clearTimeout(t); t = setTimeout(() => setBusy(false), 6000);
    }) : () => {};
    setBusy(false);
    return () => { clearTimeout(t); off(); };
  }, [artifact.workspaceId, artifact.writing]);
  return busy;
}

/** The bridge's host side for this app: UI, navigation and the store. */
function useBridge(artifact, theme, tr, engine) {
  const navigation = useNavigation();
  const store = useStore();
  const dispatch = useDispatch();
  const appRef = useRef(artifact);
  appRef.current = artifact;
  const engineRef = useRef(engine);
  engineRef.current = engine;
  return useMemo(() => {
  const once = new Set();   // allowed for this run only
  const b = {
    get app() { return appRef.current; },
    get engine() { return engineRef.current; },
    granted: (m) => appRef.current?.appPermissions?.[m] === true || once.has(m),
    grantOnce: (m) => once.add(m),
    resetOnce: () => once.clear(),
    emit: () => {},           // set by the running page (AppWeb / CanvasApp)
    pickRoom: async () => null,   // set by AppView (its sheet)
    grant: (m) => dispatch(patchArtifact({ id: appRef.current.id, appPermissions: { ...(appRef.current.appPermissions || {}), [m]: true } })),
    confirm: (m) => new Promise((resolve) => {
      ConfirmDialogService.show({
        title: tr('notebook.app.allowTitle', 'Allow "{{name}}"?', { name: appRef.current?.title || 'App' }),
        message: tr(`notebook.app.allow.${m}`, `The app wants to ${NEEDS_GRANT[m]}.`),
        confirmLabel: tr('notebook.app.allow', 'Allow'),
        checkbox: { label: tr('notebook.app.allowAlways', 'Always allow for this app'), initial: false },
        onConfirm: (always) => resolve(always ? 'always' : 'once'),
        onCancel: () => resolve(false),
      });
    }),
    notify: (text, detail) => notify({ text, detail, icon: 'box', kind: 'info' }),
    ask: async (prompt) => {
      const a = appRef.current;
      const rooms = store.getState().rooms?.rooms || [];
      const room = rooms.find(r => r.id === a.roomId) || rooms.find(r => a.assistantId && r.assistantId === a.assistantId);
      if (!room) throw new Error(tx('errors.appNotLinked', 'This app is not linked to a conversation.'));
      // In the composer, never sent by itself: the person reads it and sends.
      dispatch(setDraft({ roomId: room.id, text: prompt, editingId: null }));
      openRoomById(navigation, store, room.id);
      return { roomId: room.id, sent: false };
    },
    runWorkflow: async (name, inputs) => {
      const want = String(name).trim().toLowerCase();
      const wf = (store.getState().notebook?.artifacts || []).find(x => x.type === 'workflow' && (x.id === name || String(x.title || '').trim().toLowerCase() === want));
      if (!wf) throw new Error(`No workflow called "${name}".`);
      const r = await runWorkflow(wf, { trigger: 'app', inputs });
      return { status: r.status, summary: r.summary || '' };
    },
    pickFile: async ({ accept } = {}) => {
      const DP = require('expo-document-picker');   // eslint-disable-line global-require
      const res = await DP.getDocumentAsync({ type: accept || '*/*', copyToCacheDirectory: true, multiple: false });
      const f = res?.assets?.[0];
      if (res?.canceled || !f) return null;
      const { File } = require('expo-file-system');   // eslint-disable-line global-require
      if ((f.size || 0) > 15 * 1024 * 1024) return { name: f.name, mime: f.mimeType, size: f.size, dataUrl: null };
      const b64 = await new File(f.uri).base64();
      return { name: f.name, mime: f.mimeType || 'application/octet-stream', size: f.size || 0, dataUrl: `data:${f.mimeType || 'application/octet-stream'};base64,${b64}` };
    },
    saveFile: async (name, data, mime) => {
      const s = String(data ?? '');
      const m = /^data:([^;,]+)?(;base64)?,/.exec(s);
      const body = m ? (m[2] ? s.slice(m[0].length) : strToU8(decodeURIComponent(s.slice(m[0].length)))) : strToU8(s);
      const r = await saveExport(name.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80) || 'file', body, mime || m?.[1] || 'application/octet-stream');
      return { saved: !!r?.ok };
    },
  };
  // Playing together (vexy.net / vexy.user) — services/apps/appNet.
  b.net = createAppNet({
    app: () => appRef.current,
    rooms: () => store.getState().rooms?.rooms || [],
    connection: (id) => connectionOf(id),
    account: (id) => linkedInstance(id),
    firstInstance: () => (store.getState().rooms?.rooms || []).find(r => r.sync?.instanceId)?.sync.instanceId || null,
    onEvent: (l) => onServerEvent(l),
    emit: (script) => b.emit(script),
    pickRoom: (choices) => b.pickRoom(choices),
    remember: (roomId) => dispatch(patchArtifact({ id: appRef.current.id, appSettings: { ...(appRef.current.appSettings || {}), netRoom: roomId } })),
  });
  return b;
  }, [navigation, store, dispatch, tr]);
}

/** The web view alone, memoised: the screen re-rendering never touches it. */
const AppWeb = memo(function AppWeb({ html, uri = null, remote = false, style, bridge, themeObj, onLog, screen, loader = null, gameFiles = null }) {
  const ref = useRef(null);
  // Its loading screen stays over the web view until the page has loaded (round 40 A1) — no blank frame.
  const [loaded, setLoaded] = useState(false);
  // A Bevy game (uri): opened from its project folder so it reads its .wasm there.
  const source = useMemo(() => (uri ? { uri } : { html, baseUrl: 'https://app.vexyline.local/' }), [html, uri]);
  // The screen at load time goes in with the bridge; later changes are pushed.
  const first = useRef(screen);
  const inject = useMemo(() => bridgeScript(themeObj, first.current), [themeObj]);
  const screenKey = JSON.stringify(screen);
  // Events into the page (vexy.net); leaving the page leaves its channel.
  useEffect(() => {
    bridge.emit = (script) => ref.current?.injectJavaScript(script);
    return () => { bridge.emit = () => {}; bridge.net?.close(); bridge.resetOnce?.(); };
  }, [bridge]);
  useEffect(() => { ref.current?.injectJavaScript(screenScript(screen)); }, [screenKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const onMessage = useCallback(async (e) => {
    const raw = e?.nativeEvent?.data;
    if (typeof raw === 'string' && raw.startsWith('{"vexyLog"')) { try { onLog?.(JSON.parse(raw)); } catch { /* */ } return; }
    // A Bevy game on the web asks for its files (round 89): the sandboxed page cannot read them itself.
    if (typeof raw === 'string' && raw.startsWith('{"vexyBevyWant"')) {
      let f = null;
      try { f = gameFiles ? await gameFiles() : { missing: 'game/' }; } catch (err) { f = { missing: err?.message || 'game/' }; }
      ref.current?.postMessage?.({ vexyBevyFiles: f });
      return;
    }
    let r = null;
    try { r = await handleAppMessage(raw, bridge); } catch { r = null; }
    if (r) ref.current?.injectJavaScript(replyScript(r.id, r.ok, r.value));
  }, [bridge, onLog, gameFiles]);
  const onNavigate = useCallback((r) => {
    const how = appNavigation(r?.url, uri);
    if (how === 'open') openExternal(r.url);
    return how === 'load';
  }, [uri]);
  return (
    <View style={{ flex: 1 }}>
    <WebView
      ref={ref}
      source={source}
      // The web (round 77): the app takes the keyboard as soon as it has loaded — its controls
      // worked only after a click inside.
      autoFocus
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled
      setSupportMultipleWindows={false}
      allowFileAccess={!!uri && !remote}
      allowFileAccessFromFileURLs={!!uri && !remote}
      allowingReadAccessToURL={uri && !remote ? uri.replace(/\/\.vexyline\/[^/]+$/, '/') : undefined}
      mediaPlaybackRequiresUserAction
      // A site on the internet gets no bridge to this phone (storage, people, channels): it is a
      // page like in a browser. Apps built in the Library keep window.vexy.
      injectedJavaScriptBeforeContentLoaded={remote ? undefined : inject}
      onMessage={onMessage}
      // Round 139: the web and its own folder only (no intent:, no other app's scheme, no file elsewhere).
      onShouldStartLoadWithRequest={onNavigate}
      androidLayerType="hardware"
      overScrollMode="never"
      // The web view's own process died (memory): show the starter again, never crash.
      onRenderProcessGone={() => bridge?.onGone?.()}
      onLoadEnd={() => setLoaded(true)}
      style={style}
    />
    {!loaded && !!loader && <View style={StyleSheet.absoluteFill} pointerEvents="none">{loader}</View>}
    </View>
  );
});

/** A site this browser cannot show inside the app (round 172): what happened, and its own tab. */
function ElsewhereCard({ url, theme, tr }) {
  const c = theme.colors;
  let host = url;
  try { host = new URL(url).host; } catch { /* the address as it is */ }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14, backgroundColor: c.bgBase }}>
      <Feather name="globe" size={34} color={c.textGhost} />
      <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '600', textAlign: 'center' }}>{host}</Text>
      <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center', maxWidth: 380, lineHeight: 20 }}>
        {tr('notebook.app.elsewhere', 'This browser does not show other sites inside the app. Open it in its own tab, or use Chrome, Edge or the Vexyline app.')}
      </Text>
      <Pressable onPress={() => openExternal(url)} accessibilityRole="button"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, height: 42, borderRadius: 21, backgroundColor: c.accent, opacity: pressed ? 0.85 : 1 })}>
        <Feather name="external-link" size={16} color={c.bgBase} />
        <Text style={{ color: c.bgBase, fontSize: 15, fontWeight: '600' }}>{tr('notebook.app.openBrowser', 'Open in the browser')}</Text>
      </Pressable>
    </View>
  );
}

function FilesTab({ artifact, theme, tr, bottomInset }) {
  const c = theme.colors;
  const [busy, setBusy] = useState(false);
  if (!artifact.workspaceId) {
    return (
      <View style={[st.card, { borderColor: c.border, backgroundColor: c.bgElevated, margin: 16 }]}>
        <Feather name="file-text" size={20} color={c.textSecondary} />
        <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary }}>{tr('notebook.app.onePage', 'This app is one page')}</Text>
        <Text style={{ fontSize: 13, color: c.textSecondary, lineHeight: 18 }}>
          {tr('notebook.app.onePageHint', 'Make it a project to see it as files, keep its changes and checkpoints, map its code and run workflows over it. Its page becomes index.html; assistants then change it file by file.')}
        </Text>
        <Pressable disabled={busy} onPress={async () => {
          setBusy(true);
          try { await makeAppProject(artifact); notify({ kind: 'ok', icon: 'check', text: tr('notebook.app.madeProject', 'The app is now a project') }); }
          catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: tr('notebook.app.projectFailed', 'Could not make it a project'), detail: e?.message || null }); }
          finally { setBusy(false); }
        }} style={({ pressed }) => [st.cta, { backgroundColor: c.accent }, (pressed || busy) && { opacity: 0.8 }]}>
          <Text style={{ color: c.bgBase, fontWeight: '800' }}>{busy ? tr('common.working', 'Working…') : tr('notebook.app.makeProject', 'Make it a project')}</Text>
        </Pressable>
      </View>
    );
  }
  // The same view as a workspace entry: its panel (changes, checkpoints, files) with its own margins.
  return (
    <ScrollView contentContainerStyle={{ paddingTop: 10, paddingBottom: bottomInset + 24 }} showsVerticalScrollIndicator={false}>
      <WorkspacePanel artifact={artifact} theme={theme} />
    </ScrollView>
  );
}

const MAX_LOGS = 200;

/** Files / Settings over the app: a title row with ×, the content under it. */
function Sheet({ title, icon, c, onClose, closeLabel, children }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bgBase, zIndex: 5 }]}>
      <View style={[st.sheetHead, { borderBottomColor: c.border }]}>
        <Feather name={icon} size={16} color={c.textSecondary} />
        <Text style={[st.sheetTitle, { color: c.textPrimary }]}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={closeLabel} style={st.sheetClose}>
          <Feather name="x" size={18} color={c.textSecondary} />
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

let lastAreaH = 0;

export default function AppView({ artifact, theme, tr, bottomInset = 0, prev = null, next = null, onGo, onFullChange, openSheet = null }) {
  const navigation = useNavigation();   // round 156: a web app's project opens from its panel
  const c = theme.colors;
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  // Where this view really starts on screen (round 45 O2): the area is the
  // window below it, minus what covers the bottom — no guess, no measure of a
  // scroll view that may not be laid out yet.
  const rootRef = React.useRef(null);
  const [topY, setTopY] = useState(null);
  const measureTop = useCallback(() => {
    const m = () => rootRef.current?.measureInWindow?.((x, y) => { if (Number.isFinite(y) && y >= 0 && y < winH * 0.5) setTopY(Math.round(y)); });
    m(); setTimeout(m, 450);   // again once an opening slide is over
  }, [winH]);
  const fallbackH = Math.max(320, Math.round(winH - (topY ?? (insets.top + 56)) - bottomInset));
  const [running, setRunning] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Round 95 — "a Bevy app from a shared link shows a black screen with 'Getting its files… 10/28'":
  // opened from a link, it is here at once and its files come in behind its own loading screen, which
  // says what it is doing; it starts when they are all here.
  const pending = artifact.filesPending && !artifact.filesPending.error ? artifact.filesPending : null;
  const built = useAppHtml(artifact, reloadKey, running && !pending);
  const [full, setFull] = useState(false);
  const [sheet, setSheet] = useState(null);   // null | 'files' | 'settings'
  // The starter's area height (the last one seen: right in the first frame).
  const [areaH, setAreaHState] = useState(lastAreaH);
  const setAreaH = useCallback((h) => { lastAreaH = h; setAreaHState(h); }, []);
  const [roomPick, setRoomPick] = useState(null);   // { choices, resolve } — vexy.net.join asks which room
  // Asked from a menu (⋮ → App settings): open that sheet (each request once).
  useEffect(() => { if ((openSheet?.sheet === 'settings' || openSheet?.sheet === 'files') && mayChange(artifact, artifact.serverId ? (store.getState().contacts?.servers || []).find(x => x.id === artifact.serverId) : null)) setSheet(openSheet.sheet); }, [openSheet?.sheet, openSheet?.at]);   // eslint-disable-line react-hooks/exhaustive-deps
  const engine = built?.engine || 'web';
  const bridge = useBridge(artifact, theme, tr, engine);
  const themeObj = useMemo(() => themeFor(theme), [theme]);
  const settings = appSettingsOf(artifact);
  const updating = useBeingWritten(artifact);
  const [logs, setLogs] = useState([]);
  const onLog = useCallback((l) => setLogs(p => [...p.slice(-(MAX_LOGS - 1)), l]), []);
  const reload = useCallback(() => { setLogs([]); setReloadKey(k => k + 1); }, []);
  const color = artifact.appIcon?.color || built?.color || null;

  // Usage, for the app itself (vexy.app.stats): a launch, and the time it ran.
  const startedAt = useRef(0);
  // Round 173: an app opened from search has its files fetched on Play, not before the page could open.
  const awaiting = !!artifact.filesAwaiting;
  const start = useCallback(() => {
    if (awaiting) {
      fetchAwaitingFiles(artifact.id).then((ok) => {
        if (ok) return;
        setRunning(false);
        notify({ kind: 'error', icon: 'wifi-off', text: tr('notebook.app.filesFailed', 'Its files could not be downloaded. Press Start to try again.') });
      });
    }
    setLogs([]); setRunning(true); startedAt.current = Date.now(); recordAppUse(artifact.id, 'start');
  }, [artifact.id, awaiting, tr]);
  const autoStarted = useRef(false);
  useEffect(() => { if (pending && !running && !autoStarted.current) { autoStarted.current = true; start(); } }, [pending, running, start]);
  const stopTimer = useCallback(() => {
    if (startedAt.current) { recordAppUse(artifact.id, 'stop', (Date.now() - startedAt.current) / 1000); startedAt.current = 0; }
  }, [artifact.id]);
  // Full screen: the bars hide and the phone may turn (landscape games); back to portrait on leaving.
  const exitFull = useCallback(() => { setFull(false); setImmersive(false); allowRotation(false); onFullChange?.(false); }, [onFullChange]);
  const enterFull = useCallback(() => { setSheet(null); setFull(true); setImmersive(true); allowRotation(true); onFullChange?.(true); }, [onFullChange]);
  const exit = useCallback(() => { exitFull(); stopTimer(); setRunning(false); }, [exitFull, stopTimer]);
  useEffect(() => () => { stopTimer(); setImmersive(false); allowRotation(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The web view's process died (memory): back to the starter with a word.
  bridge.pickRoom = (choices) => new Promise((resolve) => setRoomPick({ choices, resolve }));
  const endPick = (id) => { roomPick?.resolve(id); setRoomPick(null); };
  bridge.onGone = () => { exit(); notify({ kind: 'error', icon: 'alert-triangle', text: tr('notebook.app.gone', 'The app stopped (out of memory) — start it again') }); };

  // Android Back: closes Files / Settings, then leaves full screen; otherwise the screen's own Back.
  useEffect(() => {
    if (!full && !sheet) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheet) setSheet(null); else exitFull();
      return true;
    });
    return () => sub.remove();
  }, [full, sheet, exitFull]);

  // Hot reload: an assistant (or a sync) saved one of its files → restart it.
  useEffect(() => {
    if (!running || !artifact.workspaceId || !settings.autoReload) return undefined;
    let t = null;
    const off = onWorkspaceChange((ws) => {
      if (ws !== artifact.workspaceId) return;
      clearTimeout(t);
      t = setTimeout(reload, 900);
    });
    return () => { clearTimeout(t); off(); };
  }, [running, artifact.workspaceId, settings.autoReload, reload]);
  // Its own icon.svg becomes its icon (unless one was chosen).
  useEffect(() => {
    if (built?.icon && !artifact.appIcon) dispatch(patchArtifact({ id: artifact.id, appIcon: { svg: built.icon } }));
  }, [built?.icon]); // eslint-disable-line react-hooks/exhaustive-deps
  // Its engine, remembered on the entry (menus offer "Build the game" for Bevy — round 38 W3).
  useEffect(() => {
    if (built?.engine && artifact.engine !== built.engine) dispatch(patchArtifact({ id: artifact.id, engine: built.engine }));
  }, [built?.engine]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!WebView) {
    return <Text style={{ padding: 20, color: c.textGhost }}>{tr('notebook.app.noWebView', 'Apps need the web view, which is not in this build.')}</Text>;
  }

  const edge = full && (settings.edgeToEdge || built?.screen === 'edge');
  const screen = {
    full, edgeToEdge: !!edge,
    insets: edge ? { top: Math.round(insets.top), bottom: Math.round(insets.bottom), left: Math.round(insets.left), right: Math.round(insets.right) } : { top: 0, bottom: 0, left: 0, right: 0 },
  };
  // Round 90: Files and Settings are for whoever may change the app — not a preview from search or a
  // link, not a server's app without the right to change its Library.
  const mayEdit = mayChange(artifact, artifact.serverId ? (store.getState().contacts?.servers || []).find(x => x.id === artifact.serverId) : null);
  const owned = (list) => (mayEdit ? list : list.filter(b => b.id !== 'files' && b.id !== 'settings'));
  // Round 156: a WEB app (a hosted project) has no files of its own — its Files are its project's in the
  // Library (sourceId, written by hosting_app); without one there is nothing to show. And it can always
  // open in the browser (a site that may not be shown inside another page, a payment, sharing its address).
  const web = isWebApp(artifact);
  const filesBtn = web
    ? (artifact.sourceId ? [{ id: 'files', icon: 'folder', label: tr('notebook.app.sourceFiles', 'Its project'), onPress: () => navigation.push('Artifact', { artifactId: artifact.sourceId }) }] : [])
    : [{ id: 'files', icon: 'folder', label: tr('notebook.app.tabFiles', 'Files'), onPress: () => setSheet('files') }];
  const browserBtn = web ? [{ id: 'browser', icon: 'external-link', label: tr('notebook.app.openBrowser', 'Open in the browser'), onPress: () => openExternal(artifact.url) }] : [];
  const panelButtons = owned(running ? [
    { id: 'exit', icon: 'power', label: tr('notebook.app.exit', 'Exit the app'), onPress: exit },
    full
      ? { id: 'unfull', icon: 'minimize', label: tr('notebook.app.exitFull', 'Exit full screen'), onPress: exitFull }
      : { id: 'full', icon: 'maximize', label: tr('notebook.app.fullScreen', 'Full screen'), onPress: enterFull },
    { id: 'reload', icon: 'refresh-cw', label: tr('notebook.app.reload', 'Reload the app'), onPress: reload },
    ...browserBtn,
    ...(full ? [] : [
      ...filesBtn,
      { id: 'settings', icon: 'sliders', label: tr('notebook.app.tabSettings', 'Settings'), onPress: () => setSheet('settings') },
    ]),
  ] : [
    { id: 'start', icon: 'play', label: tr('notebook.app.start', 'Start'), onPress: start },
    ...browserBtn,
    ...filesBtn,
    { id: 'settings', icon: 'sliders', label: tr('notebook.app.tabSettings', 'Settings'), onPress: () => setSheet('settings') },
  ]);

  const pageStyle = { flex: 1, backgroundColor: c.bgBase };
  // What covers the bottom of this view: in full screen the system bar only,
  // otherwise whatever the screen says (tab bar + system bar from the Notebook).
  const sheetBottom = full ? insets.bottom : bottomInset;
  // The error box of a drawn app sits ABOVE the console (they overlapped in full screen).
  const errorBottom = (settings.console ? 8 + 36 + 8 : 12) + (full ? insets.bottom : 0);

  const page = !running ? null : built ? (
    <ScreenErrorBoundary name="App">
      {built.remote && !framesOtherSites()
        // Round 172: this browser cannot show another site inside the app — offer its own tab.
        ? <ElsewhereCard url={built.uri} theme={theme} tr={tr} />
        : engine === 'canvas'
        // A canvas app: Skia draws, its logic runs isolated (src/engine/CanvasApp).
        ? <CanvasApp html={built.html} bridge={bridge} themeObj={themeObj} theme={theme} style={pageStyle} onLog={onLog} debug={{ bounds: settings.bounds, fps: settings.fps }} errorBottom={errorBottom} key={reloadKey} />
        : <AppWeb html={built.html} uri={built.remote || (engine === 'bevy' && Platform.OS !== 'web') ? built.uri : null} remote={!!built.remote} style={pageStyle} bridge={bridge} themeObj={themeObj} onLog={onLog} screen={screen} gameFiles={built.gameFiles || null} key={reloadKey}
            loader={<AppLoading artifact={artifact} theme={theme} tr={tr} color={color} />} />}
    </ScreenErrorBoundary>
  ) : (
    // While it is put together: the app's own loading screen (round 40 A1) — and what it is doing.
    <AppLoading artifact={artifact} theme={theme} tr={tr} color={color}
      // What it is doing (round 173): the file coming now, under the count.
      status={pending ? `${tr('notebook.app.gettingFiles', 'Getting its files… {{n}} of {{of}}', { n: pending.done || 0, of: pending.of || 0 })}${pending.path ? `\n${String(pending.path).split('/').pop()}` : ''}`
        : running ? tr('notebook.app.puttingTogether', 'Putting it together…') : null}
      progress={pending && pending.of ? (pending.done || 0) / pending.of : null} />
  );

  return (
    <View ref={rootRef} onLayout={measureTop} collapsable={false} style={{ flex: 1, paddingTop: full && !edge ? insets.top : 0, paddingBottom: full ? 0 : bottomInset }}>
      {running ? (
        <>
          {!!built?.problems?.length && !full && <Text style={{ paddingHorizontal: 16, paddingVertical: 6, color: c.danger, fontSize: 12.5 }}>{built.problems.join(' ')}</Text>}
          {page}
          {/* Absolutely placed (the padding does not apply): above whatever covers the bottom. */}
          {settings.console && <AppConsole logs={logs} onClear={() => setLogs([])} c={c} tr={tr} bottom={8 + sheetBottom} />}
        </>
      ) : (
        // The starter scrolls like any entry page, so the pull to the
        // previous / next entry works exactly as on the others.
        // This view is already padded by bottomInset: the arrow sits at its
        // bottom edge, where it is on every other entry (it was twice as high).
        <NeighborPull prev={prev} next={next} onGo={onGo} theme={theme} tr={tr} bottomInset={0}>
          {(pull) => (
            <PullScrollView {...pull} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}
              onLayout={(e) => { pull.onLayout?.(e); const h = Math.round(e.nativeEvent.layout.height); if (h && h !== areaH) setAreaH(h); }}>
              {/* The icon at the centre of THIS area — where the loading screen has it (round 41 L2). */}
              <AppStarter artifact={artifact} theme={theme} tr={tr} color={color} engine={built?.engine || artifact.engine || (artifact.workspaceId ? null : 'web')} updating={updating} onStart={start}
                // The area under the header (round 44 P1): measured, and checked against what the
                // screen says it must be — a wrong measure put the icon and its rings at the top.
                // The scroll area's own height first (round 48): measuring where the view starts on
                // screen read the screen WHILE it slid up (y = the bottom) — 320 pt, the icon at the top.
                height={areaH && areaH > 300 ? areaH : fallbackH}
                // No README (round 49): it fills the scroll area by flex — centred where the area really is.
                fill />
            </PullScrollView>
          )}
        </NeighborPull>
      )}
      {sheet === 'files' && (
        <Sheet title={tr('notebook.app.tabFiles', 'Files')} icon="folder" c={c} onClose={() => setSheet(null)} closeLabel={tr('common.close', 'Close')}>
          <FilesTab artifact={artifact} theme={theme} tr={tr} bottomInset={sheetBottom} />
        </Sheet>
      )}
      {sheet === 'settings' && (
        <Sheet title={tr('notebook.app.tabSettings', 'Settings')} icon="sliders" c={c} onClose={() => setSheet(null)} closeLabel={tr('common.close', 'Close')}>
          <AppSettings artifact={artifact} theme={theme} tr={tr} engine={engine} projectIcon={built?.icon || null} bottomInset={sheetBottom} />
        </Sheet>
      )}
      <ActionSheet visible={!!roomPick} onClose={() => endPick(null)}
        title={tr('notebook.app.netPick', 'Play in which conversation?')}
        actions={(roomPick?.choices || []).map(r => ({ id: r.id, label: r.title, icon: r.serverId ? 'hash' : 'message-circle', run: () => endPick(r.id) }))} />
      {/* Absolutely placed: the view's padding does not apply, so the bar below
          (the app's tab bar from the Notebook, the system bar) is added here —
          from the Notebook the tip sat under the tab bar. */}
      {!sheet && <EdgePanel buttons={panelButtons} c={c} bottom={sheetBottom + 4}
        dock={settings.toolsDock || null}
        onDock={(d) => dispatch(patchArtifact({ id: artifact.id, appSettings: { ...(artifact.appSettings || {}), toolsDock: d } }))} />}
    </View>
  );
}

const st = StyleSheet.create({
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 46, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetTitle: { flex: 1, fontSize: 15.5, fontWeight: '700' },
  sheetClose: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 16, gap: 8, alignItems: 'flex-start' },
  cta: { marginTop: 6, paddingHorizontal: 16, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  perm: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
});
