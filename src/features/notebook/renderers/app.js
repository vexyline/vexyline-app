/**
 * An App entry: its HTML (or React) running in a web view, inside the entry
 * page and FULL SCREEN on a button. The page is sandboxed: no bridge to the
 * app, nothing of the person's data — like a website opened from a file.
 */
import React, { memo, useState } from 'react';
import { View, Text, Pressable, Modal, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appNavigation, openExternal } from '../../../utils/safeLink';

let WebView = null;
try { WebView = require('react-native-webview').WebView; } catch { WebView = null; }   // eslint-disable-line global-require

export const normalize = (artifact) => {
  const html = typeof artifact.content === 'string' ? artifact.content : '';
  return { html, isEmpty: !html.trim() };
};

// Round 139: the web only inside it; mail / phone links to the system; nothing else (intent:, files).
const guardNav = (r) => { const how = appNavigation(r?.url); if (how === 'open') openExternal(r.url); return how === 'load'; };

const Page = ({ html, style }) => (WebView ? (
  <WebView
    source={{ html, baseUrl: 'https://app.vexyline.local/' }}
    originWhitelist={['*']}
    javaScriptEnabled
    domStorageEnabled
    setSupportMultipleWindows={false}
    allowFileAccess={false}
    mediaPlaybackRequiresUserAction
    onShouldStartLoadWithRequest={guardNav}
    style={style}
  />
) : null);

export const Body = memo(function AppBody({ data, theme, tr }) {
  const c = theme.colors;
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [full, setFull] = useState(false);
  if (!WebView) {
    return <Text style={{ paddingHorizontal: 20, color: c.textGhost }}>{tr('notebook.app.noWebView', 'Apps need the web view, which is not in this build.')}</Text>;
  }
  return (
    <View style={{ paddingHorizontal: 12, gap: 8 }}>
      <View style={[st.frame, { height: Math.round(height * 0.62), borderColor: c.border, backgroundColor: c.bgElevated }]}>
        <Page html={data.html} style={{ flex: 1, backgroundColor: 'transparent' }} />
      </View>
      <Pressable onPress={() => setFull(true)} style={({ pressed }) => [st.fullBtn, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]}>
        <Feather name="maximize" size={15} color={c.bgBase} />
        <Text style={{ color: c.bgBase, fontWeight: '800' }}>{tr('notebook.app.fullScreen', 'Full screen')}</Text>
      </Pressable>
      {full && (
        <Modal visible animationType="fade" onRequestClose={() => setFull(false)} statusBarTranslucent navigationBarTranslucent>
          <View style={{ flex: 1, backgroundColor: c.bgBase, paddingTop: insets.top, paddingBottom: insets.bottom }}>
            <Page html={data.html} style={{ flex: 1 }} />
            <Pressable onPress={() => setFull(false)} hitSlop={10} accessibilityLabel={tr('common.close', 'Close')}
              style={[st.close, { top: insets.top + 8, backgroundColor: c.bgElevated, borderColor: c.border }]}>
              <Feather name="x" size={18} color={c.textPrimary} />
            </Pressable>
          </View>
        </Modal>
      )}
    </View>
  );
});

export const toPlainText = (data) => data.html || '';

const st = StyleSheet.create({
  frame: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  fullBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 42, borderRadius: 21 },
  close: { position: 'absolute', right: 12, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
