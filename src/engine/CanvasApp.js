import { t as tx } from '../i18n';
/**
 * A CANVAS app (app.json "engine": "canvas") on the device:
 *
 *   logic      the app's modules run in a hidden, isolated web view (the
 *              runtime: packages/vexy-canvas/src/runtime.js) — they send a
 *              scene and patches, never draw
 *   engine     packages/vexy-canvas: layout, hit-testing, scroll, tweens
 *   drawing    Skia: the display list → one Picture (src/engine/skiaDraw)
 *   touch      a responder over the canvas → engine.pointer → events to the logic
 *   text       a tapped `input` gets a real native field placed exactly over
 *              it; typing goes to the engine (drawn) and to the logic (onChange)
 *   bridge     window.vexy (storage, notices, …) is there too (services/apps/bridge)
 *
 * Frames run only while something moves (tweens, momentum, a game loop's
 * patches); a still app costs nothing.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { withSkia } from '../ui/skiaGate';
import { Canvas, Picture } from '@shopify/react-native-skia';
import { createEngine, formatDiagnostic } from '../../packages/vexy-canvas/src/index';
import { measureText, drawList } from './skiaDraw';
import { handleAppMessage, replyScript, bridgeScript } from '../services/apps/bridge';

import { appNavigation } from '../utils/safeLink';
let WebView = null;
try { WebView = require('react-native-webview').WebView; } catch { WebView = null; }   // eslint-disable-line global-require

function CanvasApp({ html, bridge, themeObj, theme, style, onLog, debug = null, errorBottom = 12 }) {
  const c = theme.colors;
  const eng = useMemo(() => createEngine({ measureText }), []);
  const web = useRef(null);
  const size = useRef({ w: 0, h: 0 });
  const raf = useRef(null);
  const [pic, setPic] = useState(null);
  const [error, setError] = useState(null);
  const [field, setField] = useState(null);   // the focused input: { id, rect, value, … }
  const ready = useRef(false);
  const [frameMs, setFrameMs] = useState(null);
  useEffect(() => { eng.setDebug({ bounds: !!debug?.bounds }); schedule(); }, [eng, debug?.bounds]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = useCallback((m) => {
    web.current?.injectJavaScript(`window.__vexyUi && window.__vexyUi(${JSON.stringify(m).replace(/</g, '\\u003c')});true;`);
  }, []);

  // One frame; keeps going only while the engine says something moves.
  const tick = useCallback(() => {
    raf.current = null;
    const { w, h } = size.current;
    if (!w || !h) return;
    const t0 = Date.now();
    let f;
    try { f = eng.frame(t0); } catch (err) { setError({ message: String(err?.message || err) }); return; }
    if (f.changed) setPic(drawList(f.list, w, h, () => schedule()));
    if (debugFps.current && f.changed) setFrameMs(Date.now() - t0);
    if (f.animating) schedule();
  }, [eng]); // eslint-disable-line react-hooks/exhaustive-deps
  const debugFps = useRef(false);
  debugFps.current = !!debug?.fps;
  const schedule = useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame(tick); }, [tick]);
  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);
  // vexy.net events into the app's logic; leaving leaves its channel (round 36 G3).
  useEffect(() => {
    if (!bridge) return undefined;
    bridge.emit = (script) => web.current?.injectJavaScript(script);
    return () => { bridge.emit = () => {}; bridge.net?.close(); bridge.resetOnce?.(); };
  }, [bridge]);

  const onLayout = useCallback((e) => {
    const { width, height } = e.nativeEvent.layout;
    size.current = { w: Math.round(width), h: Math.round(height) };
    eng.setSize(size.current.w, size.current.h);
    if (ready.current) send({ kind: 'size', w: size.current.w, h: size.current.h });
    schedule();
  }, [eng, send, schedule]);

  const dispatch = useCallback((events) => {
    for (const ev of events || []) {
      if (!ev) continue;
      if (ev.type === 'focus') { setField(ev); continue; }
      if (ev.handler) send({ kind: 'event', handler: ev.handler, event: ev });
    }
    schedule();
  }, [send, schedule]);

  // The scene's problems (packages/vexy-canvas/src/validate.js): each one
  // once, structured, in the app's console — and the first on the app
  // itself, so a missing value is found by its component and property
  // instead of a native "value is undefined, expected string".
  const reported = useRef(new Set());
  const reportProblems = useCallback(() => {
    const list = eng.problems || [];
    for (const d of list) {
      const key = `${d.path}|${d.property}|${d.received}`;
      if (reported.current.has(key)) continue;
      reported.current.add(key);
      onLog?.({ level: 'error', text: formatDiagnostic(d, { engine: 'canvas', contract: 'vexy-canvas 1' }), at: d.path });
    }
    if (list.length) setError({ message: `${list[0].component}: ${list[0].property} is ${list[0].received}, expected ${list[0].expected}`, file: null, line: null, detail: list.length > 1 ? `+${list.length - 1} more in the console` : null });
  }, [eng, onLog]);

  const onMessage = useCallback(async (e) => {
    const raw = e?.nativeEvent?.data;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m?.vexyLog) { onLog?.(m); return; }
    if (m?.vexyUi) {
      if (m.kind === 'ready') { ready.current = true; if (size.current.w) send({ kind: 'size', w: size.current.w, h: size.current.h }); }
      else if (m.kind === 'error') { setError(m); onLog?.({ level: 'error', text: m.message, at: m.file ? `${m.file}${m.line ? `:${m.line}` : ''}` : null }); }
      else {
        // A malformed scene from the app's code is ITS error, shown on the
        // app — never an exception in the host.
        try {
          if (m.kind === 'render') { eng.render(m.tree); setError(null); }
          else if (m.kind === 'patch') eng.patch(m.ops);
          else if (m.kind === 'tween') eng.tween(m.id, m.props || {}, m.ms, m.ease);
          reportProblems();
        } catch (err) {
          const e2 = { message: `The app sent a scene the engine could not use: ${err?.message || err}` };
          setError(e2); onLog?.({ level: 'error', text: e2.message });
        }
      }
      schedule();
      return;
    }
    // The bridge (vexy.storage, vexy.notify, …).
    let r = null;
    try { r = await handleAppMessage(m, bridge); } catch { r = null; }
    if (r) web.current?.injectJavaScript(replyScript(r.id, r.ok, r.value));
  }, [eng, bridge, send, schedule, onLog, reportProblems]);

  // Touch on the JS side (the engine decides what was hit).
  const pointer = useCallback((type) => (e) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    try { dispatch(eng.pointer(type, x, y, Date.now())); } catch { /* a broken scene: the error box says so */ }
  }, [eng, dispatch]);
  const responder = useMemo(() => ({
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderGrant: pointer('down'),
    onResponderMove: pointer('move'),
    onResponderRelease: pointer('up'),
    onResponderTerminate: pointer('cancel'),
    onResponderTerminationRequest: () => false,
  }), [pointer]);

  const closeField = useCallback(() => { eng.blur(); setField(null); schedule(); }, [eng, schedule]);
  const source = useMemo(() => ({ html, baseUrl: 'https://app.vexyline.local/' }), [html]);
  const inject = useMemo(() => bridgeScript(themeObj), [themeObj]);

  if (!WebView) return <Text style={{ padding: 20, color: c.textGhost }}>{tx('notebook.app.noCanvasWebView', 'The canvas engine needs the web view for app logic, which is not in this build.')}</Text>;
  return (
    <View style={[{ flex: 1, backgroundColor: c.bgBase }, style]}>
      <View style={StyleSheet.absoluteFill} onLayout={onLayout} {...responder}>
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          {!!pic && <Picture picture={pic} />}
        </Canvas>
      </View>
      {/* The text field: a real one, exactly over the engine's input. */}
      {!!field && (
        <TextInput
          autoFocus
          defaultValue={field.value}
          placeholder={field.placeholder}
          placeholderTextColor="#8e8e93"
          secureTextEntry={field.secure}
          multiline={field.multiline}
          keyboardType={field.keyboard}
          onChangeText={(v) => dispatch([eng.setText(field.id, v)])}
          onBlur={closeField}
          onSubmitEditing={closeField}
          style={[st.field, { left: field.rect.x, top: field.rect.y, width: field.rect.w, height: field.rect.h, fontSize: field.size }]}
        />
      )}
      {!!debug?.fps && frameMs != null && (
        <View style={[st.fps, { backgroundColor: c.bgElevated }]} pointerEvents="none">
          <Text style={{ fontSize: 11, fontFamily: 'monospace', color: frameMs > 12 ? c.danger : c.textPrimary }}>{`${frameMs} ms`}</Text>
        </View>
      )}
      {!!error && (
        <View style={[st.error, { bottom: errorBottom, backgroundColor: c.bgElevated, borderColor: c.danger }]} pointerEvents="none">
          <Text style={{ color: c.danger, fontSize: 12.5, fontWeight: '700' }}>{error.file ? `${error.file}${error.line ? `:${error.line}` : ''}` : 'Error'}</Text>
          <Text style={{ color: c.textPrimary, fontSize: 12.5 }} numberOfLines={4}>{error.message}</Text>
        </View>
      )}
      {/* The logic: isolated, invisible (1 px, so it is never throttled as hidden). */}
      <View style={st.logic} pointerEvents="none">
        <WebView ref={web} source={source} originWhitelist={['*']} javaScriptEnabled domStorageEnabled={false}
          setSupportMultipleWindows={false} allowFileAccess={false} onShouldStartLoadWithRequest={(r) => appNavigation(r?.url) === 'load'}
          mediaPlaybackRequiresUserAction={false} allowsInlineMediaPlayback injectedJavaScriptBeforeContentLoaded={inject}
          onMessage={onMessage} style={{ width: 1, height: 1, opacity: 0 }} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  field: { position: 'absolute', paddingHorizontal: 12, paddingVertical: 0, color: '#111', backgroundColor: '#fff', borderRadius: 10, borderWidth: 2, borderColor: '#0a84ff' },
  error: { position: 'absolute', left: 12, right: 12, bottom: 12, borderWidth: 1, borderRadius: 12, padding: 10, gap: 2 },
  fps: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  logic: { position: 'absolute', width: 1, height: 1, left: 0, top: 0, opacity: 0.01 },
});

// Round 143: on the web drawn once CanvasKit is in (ui/skiaGate) — its place kept until then.
export default withSkia(CanvasApp, ({ style }) => <View style={[{ flex: 1 }, style]} />);
