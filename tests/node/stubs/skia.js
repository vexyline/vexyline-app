// No GPU in Node: Skia components render nothing; pictures are inert.
const node = () => null;
export const Canvas = node; export const Path = node; export const LinearGradient = node;
export const vec = (x = 0, y = 0) => ({ x, y });
export const StrokeCap = { Butt: 0, Round: 1, Square: 2 }; export const StrokeJoin = { Miter: 0, Round: 1, Bevel: 2 }; export const ImageFormat = { JPEG: 3, PNG: 4, WEBP: 6 }; export const Group = node; export const Picture = node; export const Circle = node; export const Rect = node;
export const PaintStyle = { Fill: 0, Stroke: 1 };
export const ClipOp = { Difference: 0, Intersect: 1 };
// With globalThis.__skiaRecord = [] the drawing runs against a canvas that
// records its calls (tests of src/engine/skiaDraw).
export const createPicture = (fn) => {
  const rec = globalThis.__skiaRecord;
  if (!rec || typeof fn !== 'function') return {};
  const cv = new Proxy({}, { get: (_, name) => (...args) => { rec.push([name, ...args]); } });
  fn(cv);
  return { recorded: rec.length };
};
// Strict like the native one: a missing family threw "value is undefined, expected string" on phones.
export const matchFont = (o = {}) => { if (typeof o.fontFamily !== 'string') throw new Error('value is undefined, expected string'); return ({ size: o.fontSize, measureText: t => ({ width: String(t).length * (o.fontSize || 10) * 0.5 }) }); };
const paint = () => ({ setAntiAlias() {}, setColor() {}, setAlphaf() {}, setStyle() {}, setStrokeWidth() {} });
export const Skia = { Paint: paint, Color: c => c, XYWHRect: (x, y, w, h) => ({ x, y, width: w, height: h }), RRectXY: (r, rx, ry) => ({ ...r, rx, ry }), Matrix: () => ({ translate() {}, scale() {} }), Path: { Make: () => ({ moveTo() {}, lineTo() {} }) } };
export const RoundedRect = node; export const Image = node; export const BlurMask = node;
export const TextDirection = { RTL: 0, LTR: 1 }; export const TextAlign = { Left: 0, Right: 1, Center: 2 }; export const BlendMode = { DstIn: 6, DstOut: 8 }; export const TileMode = { Clamp: 0, Decal: 3 }; export const FilterMode = { Nearest: 0, Linear: 1 }; export const MipmapMode = { None: 0, Nearest: 1, Linear: 2 };
export const BlurStyle = { Normal: 0 };
export const FractalNoise = node; export const ColorMatrix = node; export const RadialGradient = node;
