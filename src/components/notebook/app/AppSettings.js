/**
 * An app's Settings tab — for the person using it and for whoever develops it.
 *
 *   Icon          its own icon: the project's icon.svg (when there is one) or
 *                 a glyph and a colour
 *   Permissions   what it may always do (window.vexy) — Reset
 *   Data          what it keeps on the phone — Clear
 *   Developer     Console (errors and logs over the app), Reload when its files
 *                 change, and for canvas apps: Show layout bounds, Frame time
 *   Engine        which kind it is (web / canvas), the bridge version
 *
 * Stored on the entry: artifact.appSettings, artifact.appIcon, artifact.appPermissions.
 *
 * FAST: every switch and icon tap changes LOCAL state at once; the entry is
 * written a moment later (and when the tab closes) — one store write for a
 * burst of taps, never one per tap on the touch's own frame.
 */
import { useSelector } from 'react-redux';
import { hostOfEntry, publishApp, unpublishApp, publishedState } from '../../../services/server/directory';
import { can } from '../../../services/server/serverSync';
import { serverText } from '../../../services/server/protocol';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch } from 'react-redux';
import { patchArtifact } from '../../../store/slices/notebookSlice';
import { clearAppStorage, BRIDGE_VERSION } from '../../../services/apps/bridge';
import ConfirmDialogService from '../../ui/ConfirmDialogService';
import { notify } from '../../../ui/notifyStore';
import { Toggle } from '../../settings/SettingsPrimitives';
import EntryIcon, { cleanSvg } from '../EntryIcon';
import { t as tx } from '../../../i18n';

export const DEFAULT_APP_SETTINGS = { console: false, autoReload: true, bounds: false, fps: false, edgeToEdge: false, starter: 'default' };
export const appSettingsOf = (a) => ({ ...DEFAULT_APP_SETTINGS, ...(a?.appSettings || {}) });

const GLYPHS = ['box', 'grid', 'play-circle', 'music', 'activity', 'award', 'book', 'calendar', 'check-square', 'clock', 'compass', 'cpu', 'dollar-sign', 'feather', 'film', 'gift', 'globe', 'heart', 'image', 'layers', 'map', 'mic', 'moon', 'pie-chart', 'shield', 'star', 'sun', 'target', 'tool', 'zap'];
const COMMIT_MS = 350;

/** Local first, the store after: `value`, `change(patch)`. */
function useLocalCommit(initial, commit) {
  const [value, setValue] = useState(initial);
  const pending = useRef(null);
  const timer = useRef(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (pending.current !== null) { const v = pending.current; pending.current = null; commitRef.current(v); }
  }, []);
  useEffect(() => flush, [flush]);   // written when the tab closes
  const change = useCallback((next) => {
    setValue(prev => {
      const v = typeof next === 'function' ? next(prev) : next;
      pending.current = v;
      return v;
    });
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, COMMIT_MS);
  }, [flush]);
  return [value, change];
}

async function pickSvg() {
  const DP = require('expo-document-picker');   // eslint-disable-line global-require
  const res = await DP.getDocumentAsync({ type: ['image/svg+xml', 'text/xml', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
  const f = res?.assets?.[0];
  if (res?.canceled || !f) return null;
  if ((f.size || 0) > 40000) throw new Error(tx('errors.iconTooBig', 'An icon SVG can be up to 40 KB.'));
  const { File } = require('expo-file-system');   // eslint-disable-line global-require
  const text = await new File(f.uri).text();
  if (!cleanSvg(text)) throw new Error(tx('errors.notSvg', 'That file is not an SVG image.'));
  return text;
}
const COLORS = ['#0a84ff', '#30d158', '#ff9f0a', '#ff375f', '#bf5af2', '#64d2ff', '#ffd60a', '#8e8e93'];

function Row({ c, icon, title, hint, right }) {
  return (
    <View style={[st.row, { borderTopColor: c.border }]}>
      <Feather name={icon} size={16} color={c.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>
        {!!hint && <Text style={[st.hint, { color: c.textSecondary }]}>{hint}</Text>}
      </View>
      {right}
    </View>
  );
}

export default function AppSettings({ artifact, theme, tr, engine = 'web', projectIcon = null, bottomInset = 0 }) {
  const c = theme.colors;
  const dispatch = useDispatch();
  const id = artifact.id;
  const [set, setSet] = useLocalCommit(appSettingsOf(artifact), (v) => dispatch(patchArtifact({ id, appSettings: v })));
  const save = useCallback((patch) => setSet(prev => ({ ...prev, ...patch })), [setSet]);
  const [icon, setIcon] = useLocalCommit(artifact.appIcon || null, (v) => dispatch(patchArtifact({ id, appIcon: v })));
  const [granted, setGranted] = useState(() => Object.entries(artifact.appPermissions || {}).filter(([k, v]) => v === true && k !== 'assistantData').map(([k]) => k));
  const [shareData, setShareData] = useLocalCommit(artifact.appPermissions?.assistantData !== false,
    (v) => dispatch(patchArtifact({ id, appPermissions: { ...(artifact.appPermissions || {}), assistantData: v } })));
  const upload = useCallback(async () => {
    try { const svg = await pickSvg(); if (svg) setIcon({ svg }); }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: tr('notebook.app.set.svgFailed', 'Could not use that icon'), detail: e?.message || null }); }
  }, [setIcon, tr]);

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: bottomInset + 24, gap: 14 }} showsVerticalScrollIndicator={false}>
      <Text style={[st.section, { color: c.textSecondary }]}>{tr('notebook.app.set.icon', 'Icon')}</Text>
      <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        <View style={st.iconHead}>
          <View style={[st.iconBox, { backgroundColor: c.bgBase }]}><EntryIcon icon="box" color={c.accent} size={26} appIcon={icon} /></View>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Pressable onPress={upload} style={[st.chip, { borderColor: c.border }]} accessibilityRole="button">
                <Feather name="upload" size={13} color={c.textPrimary} />
                <Text style={[st.chipText, { color: c.textPrimary }]}>{tr('notebook.app.set.uploadSvg', 'Upload SVG')}</Text>
              </Pressable>
              {!!projectIcon && (
                <Pressable onPress={() => setIcon({ svg: projectIcon })} style={[st.chip, { borderColor: icon?.svg === projectIcon ? c.accent : c.border }]} accessibilityRole="button">
                  <Text style={[st.chipText, { color: icon?.svg === projectIcon ? c.accent : c.textPrimary }]}>{tr('notebook.app.set.useSvg', 'Use icon.svg')}</Text>
                </Pressable>
              )}
            </View>
            <Text style={[st.hint, { color: c.textSecondary }]}>{tr('notebook.app.set.iconHintShort', 'Or a glyph and a colour. An assistant can draw icon.svg for it.')}</Text>
          </View>
        </View>
        {/* One scrolling row of glyphs, one of colours — compact. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.row1}>
          {GLYPHS.map(g => {
            const on = icon?.glyph === g;
            return (
              <Pressable key={g} onPress={() => setIcon(prev => ({ glyph: g, color: prev?.color || c.accent }))} style={[st.glyph, { borderColor: on ? c.accent : 'transparent', backgroundColor: c.bgBase }]} accessibilityLabel={g}>
                <Feather name={g} size={17} color={on ? (icon.color || c.accent) : c.textSecondary} />
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={[st.row1, { gap: 10, paddingTop: 0 }]}>
          {COLORS.map(col => (
            <Pressable key={col} onPress={() => setIcon(prev => ({ glyph: prev?.glyph || 'box', color: col }))} style={[st.dot, { backgroundColor: col, borderColor: icon?.color === col ? c.textPrimary : 'transparent' }]} accessibilityLabel={col} />
          ))}
        </View>
      </View>

      <Text style={[st.section, { color: c.textSecondary }]}>{tr('notebook.app.set.useTitle', 'Use')}</Text>
      <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        <Row c={c} icon="shield" title={tr('notebook.app.set.perms', 'Permissions')}
          hint={granted.length ? tr('notebook.app.allowed', 'Always allowed: {{list}}', { list: granted.join(', ') }) : tr('notebook.app.allowedNone', 'It asks before opening a conversation or running a workflow.')}
          right={granted.length ? <Pressable hitSlop={8} onPress={() => { setGranted([]); setTimeout(() => dispatch(patchArtifact({ id, appPermissions: shareData ? {} : { assistantData: false } })), 0); }}><Text style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>{tr('notebook.app.resetPerms', 'Reset')}</Text></Pressable> : null} />
        <Row c={c} icon="cpu" title={tr('notebook.app.set.shareData', 'Assistants can read shared data')} hint={tr('notebook.app.set.shareDataHint', 'Only what the app marks as shared (its scores, progress, a log) — so you can ask an assistant about it.')}
          right={<Toggle value={shareData} onValueChange={setShareData} />} />
        <Row c={c} icon="database" title={tr('notebook.app.set.data', 'Saved data')} hint={tr('notebook.app.set.dataHint', 'What the app keeps on this phone (its scores, settings, lists).')}
          right={<Pressable hitSlop={8} onPress={() => ConfirmDialogService.show({
            title: tr('notebook.app.clearDataTitle', 'Clear "{{name}}"\'s data?', { name: artifact.title || 'App' }),
            message: tr('notebook.app.clearDataBody', 'Its saved progress, scores and settings on this phone are deleted. The app itself stays.'),
            confirmLabel: tr('notebook.app.clearData', 'Clear data'), destructive: true,
            onConfirm: () => { clearAppStorage(artifact.id); notify({ text: tr('notebook.app.storageCleared', 'The app\'s saved data was cleared'), kind: 'ok', icon: 'trash-2' }); },
          })}><Text style={{ color: c.danger, fontWeight: '700', fontSize: 13 }}>{tr('notebook.app.clearData', 'Clear data')}</Text></Pressable>} />
      </View>

      <PublishSection artifact={artifact} c={c} tr={tr} />

      <Text style={[st.section, { color: c.textSecondary }]}>{tr('notebook.app.set.screen', 'Screen')}</Text>
      <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        <Row c={c} icon="maximize" title={tr('notebook.app.set.edge', 'Use the whole screen')} hint={tr('notebook.app.set.edgeHint', 'In full screen the app also draws under the status bar; it gets the bars\' sizes (vexy.screen) to keep its own buttons clear. Its app.json can ask for this too ("screen": "edge").')}
          right={<Toggle value={!!set.edgeToEdge} onValueChange={v => save({ edgeToEdge: v })} />} />
      </View>

      <Text style={[st.section, { color: c.textSecondary }]}>{tr('notebook.app.set.dev', 'Developer')}</Text>
      <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        <Row c={c} icon="terminal" title={tr('notebook.app.set.console', 'Console')} hint={tr('notebook.app.set.consoleHint', 'Errors and logs over the app, with file and line.')}
          right={<Toggle value={set.console} onValueChange={v => save({ console: v })} />} />
        <Row c={c} icon="refresh-cw" title={tr('notebook.app.set.autoReload', 'Reload when its files change')} hint={tr('notebook.app.set.autoReloadHint', 'An assistant saves a file → the app restarts by itself.')}
          right={<Toggle value={set.autoReload} onValueChange={v => save({ autoReload: v })} />} />
        {engine === 'canvas' && (<>
          <Row c={c} icon="square" title={tr('notebook.app.set.bounds', 'Show layout bounds')} hint={tr('notebook.app.set.boundsHint', 'Outlines every box the engine lays out.')}
            right={<Toggle value={set.bounds} onValueChange={v => save({ bounds: v })} />} />
          <Row c={c} icon="activity" title={tr('notebook.app.set.fps', 'Frame time')} hint={tr('notebook.app.set.fpsHint', 'How long each frame takes (ms), in the corner.')}
            right={<Toggle value={set.fps} onValueChange={v => save({ fps: v })} />} />
        </>)}
      </View>

      <Text style={[st.section, { color: c.textSecondary }]}>{tr('notebook.app.set.engine', 'Engine')}</Text>
      <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        <Row c={c} icon={engine === 'canvas' ? 'pen-tool' : engine === 'bevy' ? 'box' : 'globe'}
          title={engine === 'canvas' ? tr('notebook.app.set.engineCanvas', 'Canvas — drawn by the phone (Skia)') : engine === 'bevy' ? tr('notebook.app.set.engineBevy', 'Bevy — a Rust game engine (WebAssembly, WebGL2)') : tr('notebook.app.set.engineWeb', 'Web — a page in a web view')}
          hint={tr('notebook.app.set.bridge', 'Vexyline bridge v{{v}} · {{kind}}', { v: BRIDGE_VERSION, kind: artifact.workspaceId ? tr('notebook.app.set.project', 'a project') : tr('notebook.app.set.page', 'one page') })} />
      </View>
    </ScrollView>
  );
}

/**
 * PUBLISH (round 43 P2): the app in its host's directory — anyone signed in
 * there finds it (Rooms → Search → Apps) and adds a copy to their Library.
 * What goes out is the app as it is now: "Publish again" sends later changes.
 * Yours needs your Library synced to a host; a server's needs PUBLISH_APPS.
 */
function PublishSection({ artifact, c, tr }) {
  const inst = useMemo(() => hostOfEntry(artifact), [artifact]);
  const server = useSelector(st => (artifact.serverId ? (st.contacts?.servers || []).find(x => x.id === artifact.serverId) : null));
  const may = !!inst && (!artifact.serverId || (server && can(server, 'PUBLISH_APPS')));
  const [pub, setPub] = useState(undefined);   // undefined: loading · null: not published
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!may) { setPub(null); return undefined; }
    let live = true;
    publishedState(inst, artifact).then(x => live && setPub(x)).catch(() => live && setPub(null));
    return () => { live = false; };
  }, [may, inst, artifact.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (on) => {
    setBusy(true);
    try {
      if (on) { setPub(await publishApp(inst, artifact)); notify({ kind: 'ok', icon: 'globe', text: tr('notebook.app.published', '"{{name}}" is published', { name: artifact.title || 'App' }) }); }
      else { await unpublishApp(inst, artifact); setPub(null); notify({ kind: 'ok', icon: 'eye-off', text: tr('notebook.app.unpublished', 'Not published any more') }); }
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message }); } finally { setBusy(false); }
  };
  return (<>
    <Text style={[st.section, { color: c.textSecondary }]}>{tr('notebook.app.set.publish', 'Publish')}</Text>
    <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
      <Row c={c} icon="globe" title={tr('notebook.app.set.publishRow', 'Others can find it')}
        hint={!inst ? tr('notebook.app.set.publishNeedsSync', 'Sync your Library with a host first (Settings → Connections) — the host keeps what is published.')
          : !may ? tr('notebook.app.set.publishNoRight', 'Publishing this server\'s apps needs the right to publish apps.')
            : pub ? tr('notebook.app.set.publishedOn', 'In the directory of your host — Rooms → Search → Apps. Changes go out when you publish again.')
              : tr('notebook.app.set.publishHint', 'Put it in your host\'s directory: people there find it in Search → Apps and add a copy to their Library.')}
        right={may ? (pub === undefined || busy ? <ActivityIndicator color={c.accent} /> : <Toggle value={!!pub} onValueChange={run} />) : null} />
      {may && !!pub && !busy && (
        <Row c={c} icon="upload-cloud" title={tr('notebook.app.set.publishAgain', 'Publish again')} hint={tr('notebook.app.set.publishAgainHint', 'Send the app as it is now')}
          right={<Pressable hitSlop={8} onPress={() => run(true)}><Text style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>{tr('notebook.app.set.update', 'Update')}</Text></Pressable>} />
      )}
    </View>
  </>);
}

const st = StyleSheet.create({
  section: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 4 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  title: { fontSize: 14.5, fontWeight: '600' },
  hint: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  iconHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  chipText: { fontSize: 13, fontWeight: '600' },
  iconBox: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 8 },
  glyph: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 30, borderRadius: 15, borderWidth: 1 },
});
