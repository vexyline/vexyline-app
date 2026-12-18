/**
 * Scan a host's QR code (a pairing or an invite link) with the camera —
 * round 31 L5. Full screen; the first code that is a Vexyline link closes it
 * and is handed back. expo-camera is loaded lazily: a build without it says
 * so instead of crashing (it needs the native rebuild).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Dimensions, Linking, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { readScanned } from '../../services/server/qr';

let Cam = null;
try { Cam = require('expo-camera'); } catch { Cam = null; }   // eslint-disable-line global-require

export default function QrScanner({ visible, onClose, onScan, t, read = readScanned, notOurs = null, caption = null }) {
  const insets = useSafeAreaInsets();
  const [perm, setPerm] = useState(null);
  const [hint, setHint] = useState(null);
  const done = useRef(false);
  const ask = React.useCallback(() => {
    const req = Cam?.Camera?.requestCameraPermissionsAsync || Cam?.requestCameraPermissionsAsync;
    if (!req) return;
    req().then(setPerm).catch(() => setPerm({ granted: false, canAskAgain: false }));
  }, []);
  useEffect(() => {
    if (!visible) return;
    done.current = false; setHint(null);
    ask();
  }, [visible, ask]);
  // Blocked (round 49): ask again — or, when Android will not ask any more, its settings.
  const askAgain = () => { if (perm?.canAskAgain === false) Linking.openSettings().catch(() => {}); else ask(); };
  if (!visible) return null;
  // Placed by the SCREEN's size (round 43 U7): the window under an edge-to-edge
  // modal grows once the bars turn translucent, and anything centred in it
  // slid down as it opened. The screen's size never changes.
  // Round 100: on the web the SCREEN is the whole device, the page is smaller (the browser's bars):
  // the frame sat off-centre. The web uses the window, and the frame is centred by layout.
  const scr = Dimensions.get(Platform.OS === 'web' ? 'window' : 'screen');
  const CameraView = Cam?.CameraView;
  const scanned = ({ data }) => {
    if (done.current) return;
    // Round 98: a reader of its own (the wallet reads addresses), else Vexyline links.
    const r = read(data);
    if (!r) { setHint(notOurs || t('servers.scan.notOurs', 'That code is not a Vexyline link.')); return; }
    done.current = true;
    onScan(r);
  };
  return (
    <Modal visible animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[st.wrap, { height: scr.height }]}>
        {!CameraView ? (
          <Text style={[st.msg, { top: scr.height / 2 - 160 }]}>{t('servers.scan.noCamera', 'This build has no camera scanner yet — update the app, or paste the link.')}</Text>
        ) : perm && !perm.granted ? (
          <View style={[st.blocked, { top: scr.height / 2 - 200 }]}>
            <Feather name="camera-off" size={30} color="#fff" />
            <Text style={st.blockedText}>{t('servers.scan.blocked', 'The camera is blocked for Vexyline, so the code cannot be scanned.')}</Text>
            <Pressable onPress={askAgain} style={st.askBtn} accessibilityRole="button">
              <Text style={st.askText}>{perm.canAskAgain === false ? t('common.openSettings', 'Open settings') : t('common.askAgain', 'Allow the camera')}</Text>
            </Pressable>
            <Text style={st.blockedSub}>{t('servers.scan.orPaste', 'Or paste the link instead.')}</Text>
          </View>
        ) : perm ? (
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned} />
        ) : null}
        {!(perm && !perm.granted) && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, st.center]}><View style={st.frame} /></View>
        )}
        <Text style={[st.caption, { bottom: insets.bottom + 90 }]}>{hint || caption || t('servers.scan.hint', 'Point at the QR code your host shows (in its window, or on another phone).')}</Text>
        <Pressable onPress={onClose} style={[st.close, { top: insets.top + 12 }]} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.close', 'Close')}>
          <Feather name="x" size={22} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: '#000' },
  msg: { position: 'absolute', left: 0, right: 0, color: '#fff', fontSize: 15, textAlign: 'center', paddingHorizontal: 32 },
  center: { alignItems: 'center', justifyContent: 'center' },
  frame: { width: 240, height: 240, borderRadius: 24, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' },
  blocked: { position: 'absolute', left: 32, right: 32, alignItems: 'center', gap: 14, zIndex: 2 },
  blockedText: { color: '#fff', fontSize: 15, textAlign: 'center', lineHeight: 21 },
  blockedSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13, textAlign: 'center' },
  askBtn: { paddingHorizontal: 20, height: 42, borderRadius: 21, backgroundColor: '#fff', justifyContent: 'center' },
  askText: { color: '#000', fontWeight: '700', fontSize: 14 },
  caption: { position: 'absolute', left: 24, right: 24, color: '#fff', fontSize: 14, textAlign: 'center' },
  close: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
});
