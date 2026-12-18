/**
 * The sandbox on the web and in the desktop app (round 125). react-native-webview has no web version,
 * so there was no sandbox at all: js/python steps could not run there, and check_app could not run an
 * app ("NOT VERIFIED: not run" — the assistant told the person the check was "blocked by the sandbox").
 *
 * A hidden iframe with sandbox="allow-scripts" and NO allow-same-origin: its page has an origin of its
 * own (opaque), so nothing in it can reach this app's storage, cookies or windows. The same page as the
 * phone's WebView (SANDBOX_HTML); messages go both ways with postMessage, and a reset is a new iframe.
 */
import { useEffect, useRef, useState } from 'react';
import { SANDBOX_HTML, attachSandboxHost, detachSandboxHost, onSandboxMessage } from '../../services/exec/sandbox';

// The phone's page talks to window.ReactNativeWebView; here that is the parent window.
const SHIM = '<script>window.ReactNativeWebView = { postMessage: function (s) { parent.postMessage({ vexySandbox: String(s) }, "*"); } };</script>';
export const SANDBOX_WEB_HTML = SANDBOX_HTML.replace('<head><meta charset="utf-8"></head>', `<head><meta charset="utf-8">${SHIM}</head>`);

export default function SandboxHost() {
  const frame = useRef(null);
  const [gen, setGen] = useState(0);   // bump = a new iframe = a runaway script stopped
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    // 1×1 and barely visible, not hidden or far away: browsers slow down frames nobody can see.
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0.01;pointer-events:none';
    f.srcdoc = SANDBOX_WEB_HTML;
    document.body.appendChild(f);
    frame.current = f;
    const onMessage = (e) => { if (e.source === f.contentWindow && e.data && typeof e.data.vexySandbox === 'string') onSandboxMessage(e.data.vexySandbox); };
    window.addEventListener('message', onMessage);
    const h = { post: (msg) => f.contentWindow?.postMessage(msg, '*'), reset: () => setGen(g => g + 1) };
    attachSandboxHost(h);
    return () => { detachSandboxHost(h); window.removeEventListener('message', onMessage); f.remove(); frame.current = null; };
  }, [gen]);
  return null;
}
