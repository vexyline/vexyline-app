/**
 * The hidden 3D viewer that takes pictures for assistants (round 88; services/model3d/snapshots).
 * Mounted only while a job waits; one job at a time. Drawn off to the side at a fixed size (a WebView
 * must be laid out to draw), never seen, never touched.
 */
import React, { useCallback, useMemo, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { viewerPage } from '../../services/model3d/viewerPage';
import { modelOf } from '../../services/model3d/scene';
import { resolveSceneRefs, hasSceneRefs } from '../../services/model3d/sceneRefs';
import { useSnapshotQueue, finish } from '../../services/model3d/snapshots';
import { appGetState } from '../../services/appState';
import { uriBase64 } from '../../utils/uriBase64';
import { writeBase64 } from '../../utils/writeBase64';

let WebView = null;
try { WebView = require('react-native-webview').WebView; } catch { WebView = null; }   // eslint-disable-line global-require

const SIZE = 640;

export default function SnapshotHost() {
  const queue = useSnapshotQueue();
  const job = queue[0] || null;
  if (!job || !WebView) return null;
  return <Snapper key={job.id} job={job} />;
}

function Snapper({ job }) {
  const ref = useRef(null);
  const got = useRef([]);
  const html = useMemo(() => viewerPage({ background: '#1b1d22', foreground: '#e8e8ee' }), []);
  const send = useCallback((m) => { ref.current?.injectJavaScript(`window.__vx3d && window.__vx3d(${JSON.stringify(m)}); true;`); }, []);
  const feed = useCallback(async () => {
    const a = (appGetState().notebook?.artifacts || []).find(x => x.id === job.entryId);
    const m = a ? modelOf(a) : null;
    if (!m) { finish(job, new Error('No 3D model entry with that id.')); return; }
    try {
      if (m.kind === 'scene') {
        let scene = m.scene;
        if (hasSceneRefs(scene)) {
          const arts = appGetState().notebook?.artifacts || [];
          scene = (await resolveSceneRefs(scene, { entryOf: (id) => arts.find(x => x.id === id) || null, readB64: uriBase64, self: a.id })).scene;
        }
        send({ type: 'scene', scene, script: m.script });
      } else send({ type: 'file', name: m.name, format: m.format, b64: await uriBase64(m.uri) });
    } catch (e) { finish(job, new Error(`The model could not be loaded: ${e?.message || e}`)); }
  }, [job, send]);
  const onMessage = useCallback((e) => {
    let m = null;
    try { m = JSON.parse(e?.nativeEvent?.data || 'null'); } catch { m = null; }
    if (!m?.vx3d) return;
    if (m.vx3d === 'ready') feed();
    else if (m.vx3d === 'loaded') {
      if (job.kind === 'inspect') setTimeout(() => send({ type: 'inspect', id: job.id }), 300);
      else job.views.forEach((v, i) => setTimeout(() => send({ type: 'snap', id: `${job.id}_${i}`, view: v }), 900 + i * 700));
    } else if (m.vx3d === 'inspect' && m.id === job.id) finish(job, m.map || {});
    else if (m.vx3d === 'error' && !got.current.length) finish(job, new Error(String(m.message || 'The viewer failed.')));
    else if (m.vx3d === 'snap' && typeof m.image === 'string') {
      try {
        const f = new File(Paths.cache, `${m.id}.jpg`);
        if (f.exists) f.delete();
        f.create();
        writeBase64(f, m.image.split(',')[1] || '');
        got.current.push(f.uri);
      } catch (err) { finish(job, new Error(`The picture could not be saved: ${err?.message || err}`)); return; }
      if (got.current.length === job.views.length) finish(job, got.current);
    }
  }, [feed, job, send]);
  return (
    <View pointerEvents="none" style={st.off} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView ref={ref} source={{ html, baseUrl: 'https://app.vexyline.local/' }} originWhitelist={['*']} javaScriptEnabled
        onMessage={onMessage} style={{ width: SIZE, height: SIZE, backgroundColor: '#1b1d22' }} androidLayerType="hardware" />
    </View>
  );
}

const st = StyleSheet.create({
  // Laid out (so it draws) but outside the screen.
  off: { position: 'absolute', left: -SIZE * 2, top: 0, width: SIZE, height: SIZE, opacity: 0.01 },
});
