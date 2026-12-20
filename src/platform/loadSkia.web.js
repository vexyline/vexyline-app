/**
 * THE WEB (round 73): Skia draws with CanvasKit (WebAssembly), which must be loaded before anything
 * draws — without it every Skia canvas threw "CanvasKit is not defined" (the colour picker, the
 * assistant editor, the image editor). public/canvaskit.wasm is copied there at install
 * (scripts/patch-deps.js). Only the web bundle carries this. Since round 143 the app draws its first
 * screen without waiting for it (ui/skiaGate).
 */
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { markSkiaReady } from '../ui/skiaGate';

/** Fonts for Skia's text on the web (round 74): no system fonts there — Inter, served from public/fonts. */
async function loadFonts() {
  // Required after CanvasKit is loaded: Skia's web API needs it.
  // eslint-disable-next-line global-require
  const { Skia } = require('@shopify/react-native-skia');
  // eslint-disable-next-line global-require
  const { setWebTypefaces } = require('../ui/skiaFonts');
  const face = async (file) => {
    const r = await fetch(`/fonts/${file}`);
    if (!r.ok) return null;
    return Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(new Uint8Array(await r.arrayBuffer())));
  };
  const [regular, bold] = await Promise.all([face('Inter-Regular.ttf'), face('Inter-SemiBold.ttf')]);
  setWebTypefaces({ regular, bold: bold || regular });
}

/** Round 143: the app no longer waits for this — drawings wait (ui/skiaGate), marked ready here once
 *  CanvasKit and the fonts are in. If CanvasKit cannot load, the drawings keep their places empty. */
export function loadSkia() {
  return LoadSkiaWeb({ locateFile: (file) => `/${file}` })
    .then(() => loadFonts().catch((e) => console.warn('[skia] fonts did not load', e?.message)))
    .then(() => markSkiaReady());
}
