/**
 * The Monero engine's home on phones (round 101): a hidden WebView that runs the bundled
 * WebAssembly (services/wallet/xmr/engine.js) — Hermes has no WebAssembly. Nothing is mounted until
 * the wallet first asks for the engine; the page is inline and may not load anything else.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { ENGINE_HTML, attachWebView, deliver, onEngineWanted } from '../../services/wallet/xmr/engine';

export default function WalletEngineHost() {
  const [on, setOn] = useState(false);
  const ref = useRef(null);
  useEffect(() => onEngineWanted(() => setOn(true)), []);
  useEffect(() => {
    if (!on) return undefined;
    attachWebView((msg) => ref.current?.postMessage(msg));
    return () => attachWebView(null);
  }, [on]);
  if (!on || Platform.OS === 'web') return null;
  // eslint-disable-next-line global-require
  const { WebView } = require('react-native-webview');
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }}>
      <WebView
        ref={ref}
        source={{ html: ENGINE_HTML, baseUrl: 'about:blank' }}
        originWhitelist={['about:blank']}
        onShouldStartLoadWithRequest={(r) => r.url === 'about:blank'}
        onMessage={(e) => deliver(e.nativeEvent.data)}
        onContentProcessDidTerminate={() => ref.current?.reload()}
        onRenderProcessGone={() => { attachWebView(null); setOn(false); }}
        javaScriptEnabled
        cacheEnabled={false}
        incognito
      />
    </View>
  );
}
