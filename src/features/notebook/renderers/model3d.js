/**
 * A 3D model entry (round 79; round 80: the whole screen). The Three.js viewer fills the space under
 * the header; its buttons are icons inside the viewport (fit, wireframe, turn, full screen). Export
 * is in the entry's ⋯ actions: it opens a sheet — the format first, then that format's options
 * (scale for a printer, binary or text) — in the same sheet. What the viewer measured (meshes,
 * triangles, size, textures) shows in the entry's info sheet.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, Modal, StyleSheet, Animated, Easing } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { viewerPage } from '../../../services/model3d/viewerPage';
import { modelOf, EXPORT_FORMATS, exportName } from '../../../services/model3d/scene';
import { uriBase64 } from '../../../utils/uriBase64';
import { resolveSceneRefs, hasSceneRefs } from '../../../services/model3d/sceneRefs';
import { appGetState } from '../../../services/appState';
import { onExport3d } from '../../../services/model3d/exportRequests';
import { setModelStats } from '../../../services/model3d/modelStats';
import { saveExport } from '../../../services/workspace/transfer';
import { notify } from '../../../ui/notifyStore';
import BottomSheet from '../../../components/ui/BottomSheet';

import { appNavigation } from '../../../utils/safeLink';
let WebView = null;
try { WebView = require('react-native-webview').WebView; } catch { WebView = null; }   // eslint-disable-line global-require

export const normalize = (artifact) => {
  const model = modelOf(artifact);
  return { model, title: artifact?.title || 'model', id: artifact?.id || null, isEmpty: !model };
};

/** What each format can be asked (round 80). Pure. */
export const EXPORT_OPTIONS = {
  glb: [], gltf: [], obj: ['scale'], stl: ['scale', 'binary'], ply: ['scale', 'binary'], usdz: [],
};
export const SCALES = [{ v: 1, label: '1 : 1' }, { v: 100, label: '× 100 (cm)' }, { v: 1000, label: '× 1000 (mm)' }];

/** The viewer, fed its model when it says it is ready; exports come back as files to save. */
function Viewer({ data, theme, tr, style, onStats, viewerRef, autoFocus, onFull, onReady }) {
  const ref = useRef(null);
  const html = useMemo(() => viewerPage({
    background: theme.colors.bgBase, foreground: theme.colors.textPrimary, accent: theme.colors.accent, fullButton: !!onFull,
    labels: { fit: tr('model3d.fit', 'Fit'), wire: tr('model3d.wire', 'Wireframe'), spin: tr('model3d.spin', 'Turn'), full: tr('notebook.app.fullScreen', 'Full screen'), loading: tr('model3d.loading', 'Loading…') },
  }), [theme, tr, onFull]);
  const send = useCallback((m) => { ref.current?.injectJavaScript(`window.__vx3d && window.__vx3d(${JSON.stringify(m)}); true;`); }, []);
  if (viewerRef) viewerRef.current = { send };
  const feed = useCallback(async () => {
    const m = data.model;
    if (!m) return;
    if (m.kind === 'scene') {
      // Models placed in it and textures from image entries (round 87): filled in from the Library.
      if (hasSceneRefs(m.scene)) {
        const arts = appGetState().notebook?.artifacts || [];
        const { scene, missing } = await resolveSceneRefs(m.scene, { entryOf: (id) => arts.find(a => a.id === id) || null, readB64: uriBase64, self: data.id });
        if (missing.length) notify({ kind: 'info', icon: 'alert-triangle', text: tr('model3d.missing', 'Not in your Library here: {{ids}}', { ids: missing.slice(0, 3).join(', ') }) });
        send({ type: 'scene', scene, script: m.script });
        return;
      }
      send({ type: 'scene', scene: m.scene, script: m.script });
      return;
    }
    try { send({ type: 'file', name: m.name, format: m.format, b64: await uriBase64(m.uri) }); }
    catch { notify({ kind: 'error', icon: 'alert-triangle', text: tr('model3d.noFile', 'The model file is not on this device') }); }
  }, [data.model, data.id, send, tr]);
  const onMessage = useCallback(async (e) => {
    let m = null;
    try { m = JSON.parse(e?.nativeEvent?.data || 'null'); } catch { m = null; }
    if (!m?.vx3d) return;
    if (m.vx3d === 'ready') { onReady?.(); feed(); }
    else if (m.vx3d === 'loaded') { setModelStats(data.id, m.stats); onStats?.(m.stats || null); }
    else if (m.vx3d === 'full') onFull?.();
    else if (m.vx3d === 'error') notify({ kind: 'error', icon: 'alert-triangle', text: tr('model3d.error', '3D: {{m}}', { m: String(m.message || '').slice(0, 160) }) });
    else if (m.vx3d === 'file') {
      const f = EXPORT_FORMATS.find(x => x.id === m.format);
      const r = await saveExport(exportName(data.title, m.format), m.b64, f?.mime || 'application/octet-stream').catch(() => ({ ok: false }));
      if (r?.ok) notify({ kind: 'ok', icon: 'download', text: tr('model3d.saved', 'Saved {{name}}', { name: r.where || exportName(data.title, m.format) }) });
      else if (r?.reason !== 'cancelled') notify({ kind: 'error', icon: 'alert-triangle', text: tr('model3d.saveFailed', 'Could not save the file') });
    }
  }, [feed, onStats, onFull, onReady, data.title, data.id, tr]);
  if (!WebView) return null;
  return (
    // The theme's colour behind it from the first frame (round 82: Android flashed white before the
    // page drew), and drawn on the GPU's own layer there.
    <WebView ref={ref} source={{ html, baseUrl: 'https://app.vexyline.local/' }} originWhitelist={['*']} javaScriptEnabled domStorageEnabled
      setSupportMultipleWindows={false} allowFileAccess={false} onMessage={onMessage} autoFocus={autoFocus}
      onShouldStartLoadWithRequest={(r) => appNavigation(r?.url) === 'load'}
      style={[style, { backgroundColor: theme.colors.bgBase }]} containerStyle={{ backgroundColor: theme.colors.bgBase }}
      androidLayerType="hardware" />
  );
}

/** While the viewer starts: a turning cube and a soft shimmer (round 80: the plain skeleton was dull). */
function Loader({ theme }) {
  const c = theme.colors;
  const turn = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }));
    const b = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(glow, { toValue: 0, duration: 900, useNativeDriver: true })]));
    a.start(); b.start();
    return () => { a.stop(); b.stop(); };
  }, [turn, glow]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, st.loader, { backgroundColor: c.bgBase }]}>
      {/* One centred square (round 82): the glow, the cube and its ground line share its middle —
          the line below had pushed the cube off the centre. */}
      <View style={st.loaderBox}>
        <Animated.View style={[st.halo, { backgroundColor: c.accent, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.08, 0.22] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.15] }) }] }]} />
        <Animated.View style={{ transform: [{ perspective: 400 }, { rotateX: '-20deg' }, { rotateY: rotate }] }}>
          <Feather name="box" size={46} color={c.accent} />
        </Animated.View>
        <View style={[st.groundLine, { backgroundColor: c.border }]} />
      </View>
    </View>
  );
}

/** Export: the format, then its options — in one sheet. */
function ExportSheet({ visible, onClose, onExport, theme, tr }) {
  const c = theme.colors;
  const [fmt, setFmt] = useState(null);
  const [scale, setScale] = useState(1);
  const [binary, setBinary] = useState(true);
  useEffect(() => { if (!visible) { setFmt(null); setScale(1); setBinary(true); } }, [visible]);
  const HINT = {
    glb: tr('model3d.hint.glb', 'One file with everything — best for other apps, the web, Blender'),
    gltf: tr('model3d.hint.gltf', 'The same as GLB, as readable text'),
    obj: tr('model3d.hint.obj', 'The classic — opens almost anywhere (no animations)'),
    stl: tr('model3d.hint.stl', 'For 3D printing — the shape only'),
    ply: tr('model3d.hint.ply', 'Shapes and point clouds, with colours'),
    usdz: tr('model3d.hint.usdz', 'For iPhone and iPad: see it in your room (AR)'),
  };
  const opts = fmt ? EXPORT_OPTIONS[fmt] : [];
  const go = (f) => { onExport({ format: f, scale, binary }); onClose(); };
  const Row = ({ icon, label, hint, onPress, on }) => (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, { borderColor: c.border }, on && { borderColor: c.accent, backgroundColor: c.accentMuted }, pressed && { opacity: 0.8 }]} accessibilityRole="button">
      <Feather name={icon} size={17} color={on ? c.accent : c.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.textPrimary, fontWeight: '700', fontSize: 14.5 }}>{label}</Text>
        {!!hint && <Text style={{ color: c.textGhost, fontSize: 12.5, marginTop: 1 }}>{hint}</Text>}
      </View>
      {on ? <Feather name="check" size={17} color={c.accent} /> : null}
    </Pressable>
  );
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.62}>
      <View style={{ paddingHorizontal: 18, paddingBottom: 26, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 }}>
          {fmt ? <Pressable onPress={() => setFmt(null)} hitSlop={10} accessibilityLabel={tr('common.back', 'Back')}><Feather name="chevron-left" size={22} color={c.textPrimary} /></Pressable> : null}
          <Text style={{ fontSize: 17, fontWeight: '800', color: c.textPrimary }}>{fmt ? tr('model3d.exportAs', 'Export as {{f}}', { f: EXPORT_FORMATS.find(x => x.id === fmt)?.label }) : tr('model3d.export', 'Export')}</Text>
        </View>
        {!fmt && EXPORT_FORMATS.map(f => (
          <Row key={f.id} icon="file" label={f.label} hint={HINT[f.id]} onPress={() => (EXPORT_OPTIONS[f.id].length ? setFmt(f.id) : go(f.id))} />
        ))}
        {!!fmt && opts.includes('scale') && (<>
          <Text style={[st.label, { color: c.textSecondary }]}>{tr('model3d.scale', 'Size in the file')}</Text>
          {SCALES.map(x => <Row key={x.v} icon="maximize-2" label={x.label} on={scale === x.v} onPress={() => setScale(x.v)}
            hint={x.v === 1000 ? tr('model3d.scaleMm', 'Most 3D printers read millimetres') : x.v === 1 ? tr('model3d.scaleSame', 'As it is (metres)') : null} />)}
        </>)}
        {!!fmt && opts.includes('binary') && (<>
          <Text style={[st.label, { color: c.textSecondary }]}>{tr('model3d.encoding', 'Kind of file')}</Text>
          <Row icon="cpu" label={tr('model3d.binary', 'Binary')} hint={tr('model3d.binaryHint', 'Small and quick — the usual choice')} on={binary} onPress={() => setBinary(true)} />
          <Row icon="file-text" label={tr('model3d.text', 'Text (ASCII)')} hint={tr('model3d.textHint', 'Larger; readable in an editor')} on={!binary} onPress={() => setBinary(false)} />
        </>)}
        {!!fmt && (
          <Pressable onPress={() => go(fmt)} style={({ pressed }) => [st.cta, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Feather name="download" size={16} color={c.bgBase} />
            <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 15 }}>{tr('model3d.exportNow', 'Export')}</Text>
          </Pressable>
        )}
      </View>
    </BottomSheet>
  );
}

/** The model on the whole screen under the header (ArtifactScreen renders it like an App). */
export const Body = memo(function Model3dBody({ data, artifact, theme, tr, bottomInset }) {
  const entryId = artifact?.id || data.id;
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const [full, setFull] = useState(false);
  const [ready, setReady] = useState(false);
  const [exporting, setExporting] = useState(false);
  const inline = useRef(null);
  const big = useRef(null);
  useEffect(() => (entryId ? onExport3d(entryId, () => setExporting(true)) : undefined), [entryId]);
  const [bigReady, setBigReady] = useState(false);
  // The inline view rests while the full one is open (round 82: both drawing made it lag).
  const openFull = useCallback(() => { setBigReady(false); setFull(true); inline.current?.send({ type: 'pause' }); }, []);
  const closeFull = useCallback(() => { setFull(false); inline.current?.send({ type: 'resume' }); }, []);
  const onBigReady = useCallback(() => setTimeout(() => setBigReady(true), 200), []);
  const onReady = useCallback(() => setTimeout(() => setReady(true), 250), []);
  if (!WebView) return <Text style={{ paddingHorizontal: 20, color: c.textGhost }}>{tr('notebook.app.noWebView', 'Apps need the web view, which is not in this build.')}</Text>;
  const doExport = (o) => (full ? big : inline).current?.send({ type: 'export', ...o });
  // The tab bar floats over the screen's bottom (the web app): the viewport ends above it.
  return (
    <View style={{ flex: 1, paddingBottom: bottomInset ?? insets.bottom }}>
      <View style={{ flex: 1 }}>
        <Viewer data={data} theme={theme} tr={tr} style={{ flex: 1, backgroundColor: 'transparent' }} viewerRef={inline} onFull={openFull} onReady={onReady} autoFocus />
        {!ready && <Loader theme={theme} />}
      </View>
      {full && (
        <Modal visible animationType="fade" onRequestClose={closeFull} statusBarTranslucent navigationBarTranslucent>
          <View style={{ flex: 1, backgroundColor: c.bgBase, paddingTop: insets.top, paddingBottom: insets.bottom }}>
            <Viewer data={data} theme={theme} tr={tr} style={{ flex: 1 }} viewerRef={big} onReady={onBigReady} autoFocus />
            {!bigReady && <Loader theme={theme} />}
            <Pressable onPress={closeFull} hitSlop={10} accessibilityLabel={tr('common.close', 'Close')}
              style={[st.close, { top: insets.top + 10, backgroundColor: c.bgElevated, borderColor: c.border }]}>
              <Feather name="minimize-2" size={18} color={c.textPrimary} />
            </Pressable>
          </View>
        </Modal>
      )}
      <ExportSheet visible={exporting} onClose={() => setExporting(false)} onExport={doExport} theme={theme} tr={tr} />
    </View>
  );
});

/** For copy, share and search: a scene's JSON (and script), or the file's name. */
export const toPlainText = (data) => {
  const m = data.model;
  if (!m) return '';
  if (m.kind === 'file') return `${data.title} (${String(m.format || '').toUpperCase()} 3D model)`;
  return JSON.stringify(m.script ? { scene: m.scene, script: m.script } : { scene: m.scene }, null, 2);
};

const st = StyleSheet.create({
  close: { position: 'absolute', right: 12, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  loader: { alignItems: 'center', justifyContent: 'center' },
  loaderBox: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', left: 0, top: 0, width: 140, height: 140, borderRadius: 70 },
  groundLine: { position: 'absolute', bottom: 34, width: 90, height: 2, borderRadius: 1, opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 12.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 6 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 24, marginTop: 8 },
});
