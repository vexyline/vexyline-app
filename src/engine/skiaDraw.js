/**
 * vexy-canvas display list → a Skia Picture (one draw call for the canvas).
 * Also the engine's text measure (Skia fonts, the system typeface).
 *
 * Fonts and paints are cached; images are decoded once (file:// or data:
 * URLs) and drawn when ready (onImage re-draws).
 */
import { Skia, createPicture, ClipOp, PaintStyle, StrokeCap, StrokeJoin } from '@shopify/react-native-skia';
import { arrowHead } from '../../packages/vexy-canvas/src/util';
import { SYSTEM_FAMILY, matchFontSafe } from '../ui/skiaFonts';

const WEIGHTS = new Set(['normal', 'bold', '100', '200', '300', '400', '500', '600', '700', '800', '900']);

/**
 * What matchFont is given — ALWAYS strings it accepts. `fontFamily:
 * undefined` (an app that sets no family — nearly all of them) made the
 * native side throw "value is undefined, expected string": every drawn app
 * with text failed on the phone while the check (no Skia there) passed.
 */
export function fontQuery(size = 15, weight = 'normal', family = null) {
  const s = Number.isFinite(+size) ? Math.max(1, Math.min(400, +size)) : 15;
  const w = String(weight ?? 'normal').toLowerCase();
  const fontWeight = WEIGHTS.has(w) ? w : w === 'medium' ? '500' : w === 'semibold' ? '600' : w === 'light' ? '300' : 'normal';
  const fontFamily = typeof family === 'string' && family.trim() ? family.trim() : SYSTEM_FAMILY;
  return { fontFamily, fontSize: s, fontWeight, fontStyle: 'normal' };
}

const fonts = new Map();
export function fontFor(size = 15, weight = 'normal', family = null) {
  const q = fontQuery(size, weight, family);
  const key = `${q.fontSize}|${q.fontWeight}|${q.fontFamily}`;
  let f = fonts.get(key);
  if (!f) {
    f = matchFontSafe(q);   // an unknown family: the system one (the web: its loaded faces)
    fonts.set(key, f);
  }
  return f;
}

/** The engine's measure: { width, height } of one line. */
export function measureText(text, style) {
  const f = fontFor(style.size, style.weight, style.family);
  const w = f.measureText(String(text)).width;
  return { width: w, height: (style.size || 15) * 1.3 };
}

const color = (hex) => { try { return Skia.Color(typeof hex === 'string' && hex ? hex : '#000000'); } catch { return Skia.Color('#000000'); } };
/** A colour with its own alpha (#rrggbbaa) times the node's opacity. */
function tint(p, hex, alpha) {
  const c = color(hex);
  p.setColor(c);
  p.setAlphaf((c[3] ?? 1) * (alpha ?? 1));
}
const fillPaint = Skia.Paint();
fillPaint.setAntiAlias(true);
const strokePaint = Skia.Paint();
strokePaint.setAntiAlias(true);
strokePaint.setStyle(PaintStyle.Stroke);

const images = new Map();   // src → SkImage | 'loading' | 'failed'
const svgPaths = new Map(); // SVG path data → SkPath | null (round 123)
export function loadImage(src, onReady) {
  if (images.has(src)) return images.get(src);
  images.set(src, 'loading');
  (async () => {
    try {
      const data = /^data:/.test(src)
        ? Skia.Data.fromBase64(src.slice(src.indexOf(',') + 1))
        : await Skia.Data.fromURI(src);
      const img = Skia.Image.MakeImageFromEncoded(data);
      images.set(src, img || 'failed');
    } catch { images.set(src, 'failed'); }
    onReady?.();
  })();
  return 'loading';
}

// Every number from an app is checked: NaN / Infinity / undefined → 0.
const n = (v) => (Number.isFinite(+v) ? +v : 0);
const rrect = (x, y, w, h, r) => Skia.RRectXY(Skia.XYWHRect(n(x), n(y), Math.max(0, n(w)), Math.max(0, n(h))), Math.max(0, n(r)), Math.max(0, n(r)));
/** The longest prefix of `text` that fits `maxW` (binary search, not one char at a time). */
function fit(f, text, maxW) {
  if (f.measureText(text).width <= maxW) return text;
  let lo = 0; let hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (f.measureText(text.slice(0, mid)).width <= maxW) lo = mid; else hi = mid - 1; }
  return text.slice(0, Math.max(1, lo));
}

export function drawList(list, w, h, onImage) {
  return createPicture((cv) => {
    // Saves and restores stay balanced whatever the list says; one bad item
    // is skipped, never the whole frame (and never a crash).
    const at = { depth: 0 };
    for (const o of list || []) {
      if (!o) continue;
      try { drawOne(cv, o, at, onImage); } catch { /* skip this item */ }
    }
    while (at.depth-- > 0) cv.restore();
  }, Skia.XYWHRect(0, 0, Math.max(1, n(w)), Math.max(1, n(h))));
}

function drawOne(cv, o, at, onImage) {
  switch (o.op) {
        case 'save':
          cv.save(); at.depth += 1;
          if (o.transform) {
            const t = o.transform;
            cv.translate(n(t.cx), n(t.cy));
            if (n(t.rotate)) cv.rotate((n(t.rotate) * 180) / Math.PI, 0, 0);
            if (t.scale != null && n(t.scale) !== 1) cv.scale(n(t.scale), n(t.scale));
            cv.translate(-n(t.cx), -n(t.cy));
          }
          if (o.clip) cv.clipRRect(rrect(o.clip.x, o.clip.y, o.clip.w, o.clip.h, o.clip.r), ClipOp.Intersect, true);
          break;
        case 'restore': if (at.depth > 0) { cv.restore(); at.depth -= 1; } break;
        case 'rect':
          if (o.fill) { tint(fillPaint, o.fill, o.alpha); cv.drawRRect(rrect(o.x, o.y, o.w, o.h, o.r), fillPaint); }
          if (o.stroke) { tint(strokePaint, o.stroke, o.alpha); strokePaint.setStrokeWidth(o.strokeWidth || 1); cv.drawRRect(rrect(o.x, o.y, o.w, o.h, o.r), strokePaint); }
          break;
        case 'line': {
          // Round 122: lines and arrows (a board's arrows, a chart's axes).
          const hd = arrowHead(n(o.x1), n(o.y1), n(o.x2), n(o.y2), o.width || 2);
          tint(strokePaint, o.color, o.alpha);
          strokePaint.setStrokeWidth(o.width || 2);
          strokePaint.setStrokeCap(StrokeCap.Round);
          strokePaint.setPathEffect(o.dash ? Skia.PathEffect.MakeDash([o.dash, o.dash], 0) : null);
          cv.drawLine(n(o.x1), n(o.y1), o.arrow ? hd.bx : n(o.x2), o.arrow ? hd.by : n(o.y2), strokePaint);
          strokePaint.setPathEffect(null);
          strokePaint.setStrokeCap(StrokeCap.Butt);
          if (o.arrow) {
            const path = Skia.Path.Make();
            path.moveTo(n(o.x2), n(o.y2)); path.lineTo(hd.lx, hd.ly); path.lineTo(hd.rx, hd.ry); path.close();
            tint(fillPaint, o.color, o.alpha);
            cv.drawPath(path, fillPaint);
          }
          break;
        }
        case 'path': {
          // Round 123: SVG path data scaled from its view box to the node (parsed once, cached).
          let p = svgPaths.get(o.d);
          if (p === undefined) {
            try { p = Skia.Path.MakeFromSVGString(String(o.d || '')) || null; } catch { p = null; }
            svgPaths.set(o.d, p);
            if (svgPaths.size > 500) svgPaths.delete(svgPaths.keys().next().value);
          }
          if (!p) break;
          cv.save();
          cv.translate(n(o.x), n(o.y));
          cv.scale(n(o.w) / (o.vw || 100), n(o.h) / (o.vh || 100));
          if (o.fill) { tint(fillPaint, o.fill, o.alpha); cv.drawPath(p, fillPaint); }
          if (o.stroke) {
            tint(strokePaint, o.stroke, o.alpha);
            strokePaint.setStrokeWidth(o.strokeWidth || 1);
            strokePaint.setStrokeJoin(o.join === 'miter' ? StrokeJoin.Miter : o.join === 'bevel' ? StrokeJoin.Bevel : StrokeJoin.Round);
            strokePaint.setStrokeCap(StrokeCap.Round);
            cv.drawPath(p, strokePaint);
            strokePaint.setStrokeCap(StrokeCap.Butt);
            strokePaint.setStrokeJoin(StrokeJoin.Miter);
          }
          cv.restore();
          break;
        }
        case 'circle':
          if (o.fill) { tint(fillPaint, o.fill, o.alpha); cv.drawCircle(n(o.cx), n(o.cy), Math.max(0, n(o.r)), fillPaint); }
          if (o.stroke) { tint(strokePaint, o.stroke, o.alpha); strokePaint.setStrokeWidth(o.strokeWidth || 1); cv.drawCircle(n(o.cx), n(o.cy), Math.max(0, n(o.r)), strokePaint); }
          break;
        case 'text': {
          const f = fontFor(o.size, o.weight, o.family);
          tint(fillPaint, o.color, o.alpha);
          // The scene was validated before (vexy-canvas validate.js): a bad text is
          // already reported there — here only never hand Skia a non-string.
          let text = typeof o.text === 'string' ? o.text : (o.text == null ? '' : String(o.text));
          if (!text) break;
          if (n(o.maxW) > 0) text = fit(f, text, n(o.maxW));
          cv.drawText(text, n(o.x), n(o.y), fillPaint, f);
          break;
        }
        case 'image': {
          const img = typeof o.src === 'string' && o.src ? loadImage(o.src, onImage) : null;
          if (img && typeof img === 'object') {
            tint(fillPaint, '#000000', o.alpha);
            const iw = img.width(); const ih = img.height();
            if (!(n(o.w) > 0 && n(o.h) > 0 && iw > 0 && ih > 0)) break;
            let src = Skia.XYWHRect(0, 0, iw, ih);
            if (o.fit === 'cover') {
              const k = Math.max(o.w / iw, o.h / ih);
              const sw = o.w / k; const sh = o.h / k;
              src = Skia.XYWHRect((iw - sw) / 2, (ih - sh) / 2, sw, sh);
            }
            cv.save();
            if (o.radius) cv.clipRRect(rrect(o.x, o.y, o.w, o.h, o.radius), ClipOp.Intersect, true);
            cv.drawImageRect(img, src, Skia.XYWHRect(o.x, o.y, o.w, o.h), fillPaint);
            cv.restore();
          } else {
            tint(fillPaint, '#88888833', o.alpha);
            cv.drawRRect(rrect(o.x, o.y, o.w, o.h, o.radius), fillPaint);
          }
          break;
        }
        default: break;
  }
}
