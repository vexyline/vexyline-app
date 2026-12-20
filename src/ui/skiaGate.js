/**
 * SKIA WHEN IT IS THERE (round 143). On the web Skia draws with CanvasKit — 7.8 MB of WebAssembly. The
 * app used to wait for it before drawing anything; now the first screen comes with the app's script
 * alone and CanvasKit arrives beside it (platform/loadSkia.web.js marks it ready). Until then a
 * drawing shows its place (`withSkia`) and a Skia job waits (`whenSkiaReady`).
 *
 * The one rule: nothing may touch '@shopify/react-native-skia' before it is ready. Its Skia object is
 * made from the CanvasKit there at that moment, once (Skia.web.js) — touched early, it stays broken.
 * The bundle requires a module where it is first used (inlineRequires), so a component that renders
 * only through `withSkia` and a job that awaits `whenSkiaReady` first is enough. Phones have Skia
 * natively: ready from the start, nothing changes there.
 */
import React, { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

let ready = Platform.OS !== 'web';
const subs = new Set();

export const skiaReady = () => ready;

export function markSkiaReady() {
  if (ready) return;
  ready = true;
  for (const f of [...subs]) f();
}

const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

/** Resolves once Skia can draw (at once on phones). If CanvasKit never loads, it never resolves. */
export function whenSkiaReady() {
  return ready ? Promise.resolve() : new Promise((resolve) => { const f = () => { subs.delete(f); resolve(); }; subs.add(f); });
}

export function useSkiaReady() {
  return useSyncExternalStore(subscribe, skiaReady, skiaReady);
}

/**
 * A component that draws with Skia, rendered only once Skia is ready; before that `placeholder(props)`
 * (or nothing) holds its place. The drawn component's own hooks run only then, so they never change order.
 */
export function withSkia(Drawn, placeholder = null) {
  function SkiaGated(props) {
    if (useSkiaReady()) return <Drawn {...props} />;
    return placeholder ? placeholder(props) : null;
  }
  SkiaGated.displayName = `withSkia(${Drawn.displayName || Drawn.name || 'Drawn'})`;
  return SkiaGated;
}

/** For tests. */
export function __setSkiaReady(v) { ready = !!v; if (ready) for (const f of [...subs]) f(); }
