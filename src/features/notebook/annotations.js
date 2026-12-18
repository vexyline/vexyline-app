/**
 * Drawings on an image (the viewer's draw mode), in IMAGE coordinates: every
 * point is 0..1 across the picture, so strokes line up whatever the screen,
 * the zoom, or the size the image is shown at.
 *
 *   annotations = { strokes: [{ color, width, mask, points: [x, y, x, y, …] }], updatedAt }
 *   width: a fraction of the image's width (so a mask covers the same area at any size)
 */

/** Where an image of this ratio sits inside a box with resizeMode "contain". */
export function fitRect(boxW, boxH, ratio) {
  const r = ratio > 0 ? ratio : 1;
  const w = Math.min(boxW, boxH * r);
  const h = w / r;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

/** Screen point → image fraction (clamped to the picture). */
export function toImage(x, y, rect) {
  'worklet';
  return [Math.min(1, Math.max(0, (x - rect.x) / rect.w)), Math.min(1, Math.max(0, (y - rect.y) / rect.h))];
}

/** Image fraction → screen point. */
export const fromImage = (fx, fy, rect) => [rect.x + fx * rect.w, rect.y + fy * rect.h];

/** A stroke's points thinned (no two within `minGap` of a fraction): smaller saves, same look. */
export function thin(points, minGap = 0.002) {
  if (points.length <= 4) return points.slice();
  const out = [points[0], points[1]];
  for (let i = 2; i < points.length; i += 2) {
    const dx = points[i] - out[out.length - 2]; const dy = points[i + 1] - out[out.length - 1];
    if (dx * dx + dy * dy >= minGap * minGap) out.push(points[i], points[i + 1]);
  }
  const n = points.length;
  if (out[out.length - 2] !== points[n - 2] || out[out.length - 1] !== points[n - 1]) out.push(points[n - 2], points[n - 1]);
  return out;
}

export const hasMask = (a) => !!a?.annotations?.strokes?.some(s => s.mask);
