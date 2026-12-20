/**
 * A mask image from the viewer's mask strokes: white where painted, black
 * elsewhere, at the image's own size (capped) — the usual input of blur /
 * inpaint scripts. Saved next to the app's documents as PNG. → { uri, width, height }
 */
import { writeBase64 } from '../../utils/writeBase64';
import { Skia, PaintStyle, StrokeCap, StrokeJoin, ImageFormat } from '@shopify/react-native-skia';
import { File, Directory, Paths } from 'expo-file-system';
import { skiaReady } from '../../ui/skiaGate';

const MAX_SIDE = 2048;

export function renderMask(strokes, imgW, imgH, id) {
  if (!skiaReady()) return null; // round 143: drawn only after the editor (which waits for Skia) — never before
  const k = Math.min(1, MAX_SIDE / Math.max(imgW, imgH));
  const w = Math.max(1, Math.round(imgW * k)); const h = Math.max(1, Math.round(imgH * k));
  const surface = Skia.Surface.Make(w, h);
  if (!surface) throw new Error('could not draw the mask');
  const cv = surface.getCanvas();
  const black = Skia.Paint(); black.setColor(Skia.Color('#000000'));
  cv.drawRect(Skia.XYWHRect(0, 0, w, h), black);
  const white = Skia.Paint();
  white.setAntiAlias(true); white.setColor(Skia.Color('#ffffff'));
  white.setStyle(PaintStyle.Stroke); white.setStrokeCap(StrokeCap.Round); white.setStrokeJoin(StrokeJoin.Round);
  for (const s of strokes.filter(x => x.mask && x.points?.length >= 2)) {
    white.setStrokeWidth(Math.max(1, s.width * w));
    const p = Skia.Path.Make();
    p.moveTo(s.points[0] * w, s.points[1] * h);
    for (let i = 2; i < s.points.length; i += 2) p.lineTo(s.points[i] * w, s.points[i + 1] * h);
    if (s.points.length === 2) p.lineTo(s.points[0] * w + 0.01, s.points[1] * h);
    cv.drawPath(p, white);
  }
  const b64 = surface.makeImageSnapshot().encodeToBase64(ImageFormat.PNG, 100);
  const dir = new Directory(Paths.document, 'masks');
  if (!dir.exists) dir.create();
  const f = new File(dir, `mask_${id}_${Date.now()}.png`);
  f.create();
  writeBase64(f, b64);
  return { uri: f.uri, width: w, height: h };
}
