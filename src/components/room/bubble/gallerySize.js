/**
 * How big an assistant's pictures are in a bubble (src/components/room/bubble/ImageGallery.js).
 */
// Round 172 — "in desktop the single image sent in message bubble is very huge": an assistant's bubble is
// the chat's width on a wide window, and its pictures filled it (one picture ~1900 px wide). At most this
// big now, like a photo in a messenger; the viewer shows it whole. (A phone's bubble is narrower: no change
// there, but a very tall picture stops at MAX_H.)
export const MAX_W = 480;
export const MAX_H = 440;
/** One picture's shape in a bubble (wide to tall, within limits). Pure — tested. */
export const shapeOf = (im) => (im?.width && im?.height ? Math.max(0.6, Math.min(1.8, im.width / im.height)) : 1.4);
/** How wide the pictures of a bubble may be (px). Pure — tested. */
export function galleryMaxWidth(images) {
  if (images?.length === 1) return Math.round(Math.min(MAX_W, MAX_H * shapeOf(images[0])));
  return MAX_W;
}
