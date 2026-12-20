/**
 * Effects on the area the user masked — on the phone, with Skia, no machine:
 *
 *   blur      a Gaussian blur (strength → radius)
 *   pixelate  large square blocks (strength → block size)
 *   blackout  solid black
 *   fill      a solid colour
 *
 * `area: 'mask'` changes the painted area; `'outside'` everything else
 * (e.g. blur the background around a person).
 *
 * How: the photo is drawn; the effect goes into a layer; the mask strokes,
 * drawn into a nested layer as ONE shape, cut that layer with DstIn (or
 * DstOut for outside) — so overlapping strokes form their union, not their
 * intersection — and the layer lands on the photo.
 *
 * Also renderMarked(): the photo with the user's drawings on it, small, for
 * a vision model to look at ("what did they mark?").
 */
import { writeBase64 } from '../../utils/writeBase64';
import {
  Skia, PaintStyle, StrokeCap, StrokeJoin, ImageFormat, BlendMode, TileMode, FilterMode, MipmapMode, BlurStyle,
} from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { whenSkiaReady } from '../../ui/skiaGate';

export const EFFECTS = ['blur', 'pixelate', 'blackout', 'fill'];
const MAX_SIDE = 3000;

const loadImageAsync = async (uri) => {
  const f = new File(uri);
  const b64 = await f.base64();
  const img = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(b64));
  if (!img) throw new Error('could not read the photo');
  return img;
};

function strokePath(s, W, H) {
  const p = Skia.Path.Make();
  p.moveTo(s.points[0] * W, s.points[1] * H);
  for (let i = 2; i < s.points.length; i += 2) p.lineTo(s.points[i] * W, s.points[i + 1] * H);
  if (s.points.length === 2) p.lineTo(s.points[0] * W + 0.01, s.points[1] * H);
  return p;
}

function strokePaint(width, color = '#ffffff') {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  p.setStyle(PaintStyle.Stroke);
  p.setStrokeCap(StrokeCap.Round);
  p.setStrokeJoin(StrokeJoin.Round);
  p.setStrokeWidth(Math.max(1, width));
  return p;
}

/** Native memory back NOW: a 3000-px surface held until a JS GC is ~36 MB each. */
const free = (...xs) => xs.forEach((x) => { try { x?.dispose?.(); } catch { /* already freed */ } });

const sizeOf = (img, max) => {
  const w = img.width(); const h = img.height();
  const k = Math.min(1, max / Math.max(w, h));
  return { w, h, W: Math.max(1, Math.round(w * k)), H: Math.max(1, Math.round(h * k)) };
};

/**
 * → { b64, width, height, ext } — the changed photo, encoded.
 * strength 1..100 (default 50); feather 0..100 softens the mask's edge. Throws if the photo has no mask strokes.
 */
export async function applyMaskEffect({ uri, strokes, effect = 'blur', strength = 50, color = '#000000', area = 'mask', png = false, feather = 0 }) {
  await whenSkiaReady(); // round 143: on the web Skia may still be arriving (ui/skiaGate)
  const masks = (strokes || []).filter(s => s.mask && s.points?.length >= 2);
  if (!masks.length) throw new Error('no mask painted on this photo');
  if (!EFFECTS.includes(effect)) throw new Error(`unknown effect "${effect}" (use ${EFFECTS.join(', ')})`);
  const img = await loadImageAsync(uri);
  const { w, h, W, H } = sizeOf(img, MAX_SIDE);
  const surface = Skia.Surface.Make(W, H);
  if (!surface) throw new Error('could not draw');
  const cv = surface.getCanvas();
  const src = Skia.XYWHRect(0, 0, w, h);
  const dst = Skia.XYWHRect(0, 0, W, H);
  const plain = Skia.Paint(); plain.setAntiAlias(true);
  cv.drawImageRect(img, src, dst, plain);
  const k = Math.max(1, Math.min(100, Number(strength) || 50)) / 100;

  // The effect, in its own layer.
  cv.saveLayer();
  if (effect === 'blur') {
    const sigma = Math.max(2, k * Math.max(W, H) * 0.03);
    const p = Skia.Paint();
    p.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Clamp, null));
    cv.drawImageRect(img, src, dst, p);
  } else if (effect === 'pixelate') {
    const block = Math.max(4, Math.round(k * Math.max(W, H) * 0.05));
    const sw = Math.max(1, Math.ceil(W / block)); const sh = Math.max(1, Math.ceil(H / block));
    // Blurred at full size first, so each block is the colour of its AREA —
    // a plain downscale samples one pixel per block (stripes stayed stripes).
    const soft = Skia.Surface.Make(W, H);
    const sp = Skia.Paint();
    sp.setImageFilter(Skia.ImageFilter.MakeBlur(block / 2, block / 2, TileMode.Clamp, null));
    soft.getCanvas().drawImageRect(img, src, dst, sp);
    const small = Skia.Surface.Make(sw, sh);
    const softImg = soft.makeImageSnapshot();
    small.getCanvas().drawImageRectOptions(softImg, dst, Skia.XYWHRect(0, 0, sw, sh), FilterMode.Linear, MipmapMode.None, null);
    const tiny = small.makeImageSnapshot();
    cv.drawImageRectOptions(tiny, Skia.XYWHRect(0, 0, sw, sh), dst, FilterMode.Nearest, MipmapMode.None, null);
    free(tiny, softImg, small, soft);
  } else {
    const p = Skia.Paint(); p.setColor(Skia.Color(effect === 'fill' ? (color || '#000000') : '#000000'));
    cv.drawRect(dst, p);
  }
  // The mask cuts it: all strokes as ONE shape (a nested layer), applied once.
  const cut = Skia.Paint(); cut.setBlendMode(area === 'outside' ? BlendMode.DstOut : BlendMode.DstIn);
  cv.saveLayer(cut);
  // feather 0..100: soft edges (the effect fades out over a few % of the photo) instead of a hard brush edge.
  const soft = Math.max(0, Math.min(100, Number(feather) || 0)) / 100 * Math.max(W, H) * 0.02;
  for (const s of masks) {
    const p = strokePaint(s.width * W);
    if (soft > 0.5) p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, soft, true));
    cv.drawPath(strokePath(s, W, H), p);
  }
  cv.restore();
  cv.restore();

  const out = surface.makeImageSnapshot();
  const b64 = png ? out.encodeToBase64(ImageFormat.PNG, 100) : out.encodeToBase64(ImageFormat.JPEG, 92);
  free(out, surface, img);
  return { b64, width: W, height: H, ext: png ? 'png' : 'jpg' };
}

/** The photo with the drawings on it (mask in translucent magenta), ≤ 1024 px, as a JPEG file → uri. */
export async function renderMarked({ uri, strokes, id = 'img' }) {
  await whenSkiaReady(); // round 143: on the web Skia may still be arriving (ui/skiaGate)
  const img = await loadImageAsync(uri);
  const { w, h, W, H } = sizeOf(img, 1024);
  const surface = Skia.Surface.Make(W, H);
  if (!surface) throw new Error('could not draw');
  const cv = surface.getCanvas();
  const plain = Skia.Paint(); plain.setAntiAlias(true);
  cv.drawImageRect(img, Skia.XYWHRect(0, 0, w, h), Skia.XYWHRect(0, 0, W, H), plain);
  for (const s of (strokes || []).filter(x => x.points?.length >= 2)) {
    const p = strokePaint(s.width * W, s.mask ? '#ff00aa' : (s.color || '#ff3b30'));
    if (s.mask) p.setAlphaf(0.5);
    cv.drawPath(strokePath(s, W, H), p);
  }
  const snap = surface.makeImageSnapshot();
  const b64 = snap.encodeToBase64(ImageFormat.JPEG, 85);
  free(snap, surface, img);
  const f = new File(Paths.cache, `marked_${id}_${Date.now()}.jpg`);
  f.create();
  writeBase64(f, b64);
  return f.uri;
}
