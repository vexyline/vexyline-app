/**
 * Round 172 — "Velora app still looks like this: velora.vexy.online refused to connect". The web app is
 * cross-origin isolated (Cross-Origin-Embedder-Policy: credentialless — its SQLite needs it), and under
 * that policy a browser shows a frame of another site only if that site says the same, which a hosted
 * shop does not. A frame marked `credentialless` is let through (Chrome and Edge 110+, Chrome on
 * Android); where a browser has no such frames (Firefox), the app page offers the site in its own tab
 * instead of a broken frame. Pure — tested.
 */
export function framesOtherSites(g = globalThis) {
  if (!g?.crossOriginIsolated) return true;
  const F = g.HTMLIFrameElement;
  return !!F && 'credentialless' in F.prototype;
}
