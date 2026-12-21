/**
 * WEB stand-in for react-native-webview (round 64): an <iframe>. Pages given as `html` load from a
 * blob in a sandboxed frame (scripts allowed, no access to the app's origin); `postMessage` from the
 * page arrives as onMessage({ nativeEvent: { data } }) like on phones; `injectJavaScript` posts the
 * code to the page, which the app's bridge evaluates.
 */
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';

// The phone's page bridge: window.ReactNativeWebView.postMessage → the app; code the app injects
// arrives as a message and runs in the page.
// Round 77: the page runs with NO origin of its own (it must not reach the app's data), and there
// `localStorage` / `sessionStorage` throw — a React app that saves anything died before drawing
// ("cannot run from a null origin"). They are given in memory instead: the app works, nothing leaves
// the frame, and the sandbox stays as tight.
const STORAGE_SHIM = `(function(){function mk(){var m={};return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}}`
  + `['localStorage','sessionStorage'].forEach(function(n){var ok=false;try{ok=!!window[n]&&(window[n].getItem('__vx'),true)}catch(e){ok=false}if(!ok){try{Object.defineProperty(window,n,{value:mk(),configurable:true})}catch(e){}}})})();`;
const BRIDGE = `<script>${STORAGE_SHIM}window.ReactNativeWebView={postMessage:function(d){parent.postMessage(d,'*')}};`
  + `window.addEventListener('message',function(e){if(e.source===parent&&e.data&&typeof e.data.__vexyInject==='string'){try{(0,eval)(e.data.__vexyInject)}catch(_){}}});</script>`;
const script = (code) => (code ? `<script>${String(code).replace(/<\/script/gi, '<\\/script')}</script>` : '');

export const WebView = forwardRef(function WebView({ source, style, onMessage, onLoad, onLoadEnd, onError, injectedJavaScriptBeforeContentLoaded, injectedJavaScript, autoFocus = false }, ref) {
  const frame = useRef(null);
  const src = useMemo(() => {
    if (source?.html != null) {
      const html = BRIDGE + script(injectedJavaScriptBeforeContentLoaded) + source.html + script(injectedJavaScript);
      try { return URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' })); } catch { return 'about:blank'; }
    }
    return source?.uri || 'about:blank';
  }, [source?.html, source?.uri, injectedJavaScriptBeforeContentLoaded, injectedJavaScript]);
  useEffect(() => () => { if (src.startsWith('blob:')) URL.revokeObjectURL(src); }, [src]);
  useEffect(() => {
    const on = (e) => { if (e.source === frame.current?.contentWindow) onMessage?.({ nativeEvent: { data: typeof e.data === 'string' ? e.data : JSON.stringify(e.data) } }); };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [onMessage]);
  useImperativeHandle(ref, () => ({
    injectJavaScript: (code) => { try { frame.current?.contentWindow?.postMessage({ __vexyInject: String(code) }, '*'); } catch { /* gone */ } },
    postMessage: (data) => { try { frame.current?.contentWindow?.postMessage(data, '*'); } catch { /* gone */ } },
    reload: () => { try { frame.current.src = frame.current.src; } catch { /* gone */ } },
    goBack: () => {}, goForward: () => {}, stopLoading: () => {},
  }), []);
  // Round 156 — a SITE at its own https address (a hosted project, your own domain) keeps ITS origin: without
  // it the shop could not remember its age check, sign-in or cart (no cookies, no storage). It is another
  // origin than this app's, so it still cannot reach the app's data. Pages given as html (blob:) stay
  // without one — theirs would be this app's. Its popups (a payment page) open as normal windows.
  return React.createElement('iframe', {
    ref: frame, src, title: 'app',
    ...frameAttrs(src),
    allow: 'autoplay; fullscreen; clipboard-write',
    style: { border: 0, width: '100%', height: '100%', flex: 1, ...flatStyle(style) },
    tabIndex: autoFocus ? 0 : undefined,
    onLoad: (e) => {
      if (autoFocus) { try { frame.current?.focus(); frame.current?.contentWindow?.focus(); } catch { /* */ } }
      onLoad?.(e); onLoadEnd?.(e);
    },
    onError,
  });
});
export default WebView;

/**
 * The frame's sandbox for a page (round 156: a site keeps its own origin, a page given as html none).
 * Round 172: the app is cross-origin isolated, so another site's page shows only in a credentialless
 * frame — its own cookies and storage, kept while the app stays open. Pure — tested.
 */
export function frameAttrs(src, { here, isolated = !!globalThis.crossOriginIsolated } = {}) {
  const own = here === undefined ? isOtherSite(src) : isOtherSite(src, here);
  return {
    sandbox: own
      ? 'allow-scripts allow-forms allow-popups allow-modals allow-pointer-lock allow-same-origin allow-popups-to-escape-sandbox'
      : 'allow-scripts allow-forms allow-popups allow-modals allow-pointer-lock',
    ...(own && isolated ? { credentialless: '' } : null),
  };
}

/** An https page of ANOTHER origin than this app's. Pure — tested. */
export function isOtherSite(src, here = (typeof window !== 'undefined' ? window.location?.origin : null)) {
  try {
    const u = new URL(String(src || ''));
    return u.protocol === 'https:' && !!here && u.origin !== here;
  } catch { return false; }
}

/**
 * A React Native style (an object, a registered id, or arrays of them — NESTED arrays too) as one
 * plain object for a DOM element (round 78: a nested array put keys "0", "1" on the element's
 * style — "Failed to set an indexed property [0] on CSSStyleDeclaration" when playing audio).
 */
function flatStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatStyle));
  if (typeof style === 'object') return style;
  return {};
}
