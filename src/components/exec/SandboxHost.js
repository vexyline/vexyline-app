/**
 * Mounts the hidden sandbox WebView (services/exec/sandbox). Without
 * react-native-webview in the build it renders nothing and the sandbox
 * reports that it is unavailable.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { SANDBOX_HTML, attachSandboxHost, detachSandboxHost, onSandboxMessage } from '../../services/exec/sandbox';

let WebView = null;
try {
  // eslint-disable-next-line global-require, import/no-unresolved
  WebView = require('react-native-webview').WebView;
} catch { WebView = null; }

export default function SandboxHost() {
  const ref = useRef(null);
  const [gen, setGen] = useState(0);   // bump = reload = kill a runaway script
  useEffect(() => {
    if (!WebView) return undefined;
    const h = {
      // A direct call into the page (see SANDBOX_HTML: window.__vexyRun).
      post: (msg) => ref.current?.injectJavaScript(`window.__vexyRun && window.__vexyRun(${msg}); true;`),
      reset: () => setGen(g => g + 1),
    };
    attachSandboxHost(h);
    return () => detachSandboxHost(h);
  }, []);
  if (!WebView) return null;
  return (
    // 1×1, not 0×0: Android may never load a zero-size WebView (no page, no
    // JavaScript — every script waited for its timeout).
    <View style={{ width: 1, height: 1, position: 'absolute', left: -2, top: -2, opacity: 0.01 }} pointerEvents="none">
      <WebView
        key={gen}
        ref={ref}
        // No made-up baseUrl: some WebView versions refuse to load a page at
        // an address that can't exist.
        source={{ html: SANDBOX_HTML }}
        // Backup handshake: once loaded, ask the page to confirm it's ready.
        onLoadEnd={() => ref.current?.injectJavaScript('window.__vexyPing && window.__vexyPing(); true;')}
        domStorageEnabled
        mixedContentMode="always"
        originWhitelist={['*']}
        javaScriptEnabled
        onMessage={e => onSandboxMessage(e.nativeEvent.data)}
        onContentProcessDidTerminate={() => setGen(g => g + 1)}
        onRenderProcessGone={() => setGen(g => g + 1)}
      />
    </View>
  );
}
