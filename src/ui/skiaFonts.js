/**
 * One Skia font cache for the whole app (the Notebook graph today, audio
 * waveforms and drawing tomorrow): a font is looked up once per size and
 * weight, then reused. The family is NAMED — on Android an unnamed family
 * returns no font and text silently disappears.
 *
 * THE WEB (round 74): a browser's Skia (CanvasKit) has no system fonts — matchFont threw "Not
 * implemented on React Native Web" and the Library's graph failed to open. There, the Inter faces
 * loaded at start (platform/loadSkia.web.js, public/fonts) are used instead.
 */
import { Platform } from 'react-native';
import { matchFont, Skia } from '@shopify/react-native-skia';

export const SYSTEM_FAMILY = Platform.select({ ios: 'Helvetica', default: 'sans-serif' });
const cache = new Map();

// The web's typefaces: { regular, bold } (Skia typefaces), set once they are loaded.
let webFaces = null;
export function setWebTypefaces(faces) { webFaces = faces; cache.clear(); }

/** A Skia font for a matchFont query — on the web, from the loaded faces (bold from 600 up). */
export function matchFontSafe(q) {
  if (Platform.OS === 'web') {
    const w = parseInt(q.fontWeight, 10) || (q.fontWeight === 'bold' ? 700 : 400);
    const face = webFaces ? (w >= 600 ? webFaces.bold : webFaces.regular) || webFaces.regular : null;
    const f = Skia.Font(face || undefined, q.fontSize);
    // measureText is not implemented on the web either; getTextWidth is — the same width.
    f.measureText = (text) => ({ x: 0, y: -q.fontSize, width: f.getTextWidth(String(text)), height: q.fontSize * 1.2 });
    return f;
  }
  try { return matchFont(q); } catch { return matchFont({ ...q, fontFamily: SYSTEM_FAMILY }); }   // an unknown family: the system one
}

export function skiaFont(size = 12, weight = '400') {
  const key = `${size}|${weight}`;
  if (!cache.has(key)) cache.set(key, matchFontSafe({ fontFamily: SYSTEM_FAMILY, fontSize: size, fontWeight: weight }));
  return cache.get(key);
}
