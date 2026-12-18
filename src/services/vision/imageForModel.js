/**
 * A photo ready for a vision model (round 51).
 *
 * It was read whole into JavaScript (`File.bytes()`), then base64'd in
 * JavaScript: a 12-megapixel photo is ~15 MB of bytes plus ~20 MB of text — the
 * phone's 128 MB heap ran out ("OutOfMemoryError: Failed to allocate 15855960
 * bytes"), and a photo over ~4 MB was refused outright ("too large to send").
 *
 * Now the phone's own image code shrinks it first (expo-image-manipulator,
 * natively — the full picture never enters JavaScript): longest side ≤ 1568 px
 * (what vision models read anyway), JPEG 0.82, base64 straight from native.
 * A few hundred KB, whatever the original.
 *
 * A photo from a synced room that this phone has never downloaded (it was sent
 * from another phone — "no such file or directory"): its blob is fetched from
 * the room's host first.
 */
import { File } from 'expo-file-system';
import { Image } from '../../ui/LiveImage';

let Manip = null;
try { Manip = require('expo-image-manipulator'); } catch { Manip = null; }   // eslint-disable-line global-require

export const MAX_SIDE = 1568;

/** The size to shrink to: longest side ≤ max, never enlarged. Pure — tested. */
export function fitSize(w, h, max = MAX_SIDE) {
  if (!(w > 0) || !(h > 0)) return null;
  const k = Math.min(1, max / Math.max(w, h));
  if (k >= 1) return null;
  return w >= h ? { width: Math.round(w * k) } : { height: Math.round(h * k) };
}

const exists = (uri) => { try { return !!uri && new File(uri).exists; } catch { return false; } };

/** Where the photo is on THIS phone (downloading a synced room's photo when needed) → uri | null. */
export async function localImageUri(im, { roomId = null } = {}) {
  if (exists(im?.uri)) return im.uri;
  if (im?.blob?.hash) {
    // eslint-disable-next-line global-require
    const { syncInstanceOf } = require('../server/roomSync');
    // eslint-disable-next-line global-require
    const { localFile } = require('../server/blobs');
    const instanceId = (roomId && syncInstanceOf(roomId)) || im.instanceId || null;
    if (instanceId) {
      try { return await localFile(instanceId, im.blob); } catch { return null; }
    }
  }
  return null;
}

export const sizeOf = (uri) => new Promise((resolve) => {
  try { Image.getSize(uri, (w, h) => resolve({ w, h }), () => resolve(null)); } catch { resolve(null); }
});

/**
 * im: { uri, mime?, blob? } → { mime, data (base64), width?, height? }.
 * Throws Error('image_missing') when it is not on this phone and cannot be fetched,
 * Error('image_unreadable') when it is there but could not be read.
 */
export async function imageForModel(im, { roomId = null, readBytes = null, toBase64 = null } = {}) {
  const uri = await localImageUri(im, { roomId });
  if (!uri) throw Object.assign(new Error('image_missing'), { detail: 'The photo is not on this phone and could not be fetched from its host.' });
  if (Manip?.ImageManipulator?.manipulate || Manip?.manipulateAsync) {
    try {
      const dims = await sizeOf(uri);
      const resize = dims ? fitSize(dims.w, dims.h) : { width: MAX_SIDE };
      const save = { compress: 0.82, format: Manip.SaveFormat?.JPEG || 'jpeg', base64: true };
      let out = null;
      // SDK 57's own API first (round 52); the older call where it is all there is.
      if (Manip.ImageManipulator?.manipulate) {
        const ctx = Manip.ImageManipulator.manipulate(uri);
        if (resize) ctx.resize(resize);
        const ref = await ctx.renderAsync();
        out = await ref.saveAsync(save);
        try { ref.release?.(); ctx.release?.(); } catch { /* */ }
      } else {
        out = await Manip.manipulateAsync(uri, resize ? [{ resize }] : [], save);
      }
      if (out?.base64) return { mime: 'image/jpeg', data: out.base64, width: out.width, height: out.height };
    } catch (e) {
      // Its own words for the two failures (Olivia's report): memory, or a file it cannot decode.
      const oom = /OutOfMemory|allocat/i.test(String(e?.message || e));
      throw Object.assign(new Error(oom ? 'image_memory' : 'image_unreadable'), {
        detail: oom ? 'The phone ran out of memory shrinking this photo — it exists; try again after closing other apps.' : `The photo is there but could not be read: ${e?.message || e}`,
      });
    }
  }
  // No image module (tests, an old build): the bytes as they are.
  if (!readBytes || !toBase64) throw Object.assign(new Error('image_unreadable'), { detail: 'This build cannot prepare photos.' });
  const bytes = await readBytes(uri);
  if (bytes.length > 3.7 * 1024 * 1024) throw Object.assign(new Error('image_too_large'), { detail: 'The photo is too large to send (over ~4 MB).' });
  return { mime: im.mime || 'image/jpeg', data: toBase64(bytes) };
}

/**
 * A reference photo for image generation, as a FILE (round 53): shrunk natively (longest
 * side ≤ 1536, JPEG 0.9) — three 12 MP originals went up as ~15 MB of upload each, and a
 * synced room's photo not on this phone was not sent at all. Nothing passes through
 * JavaScript. Kept for the session per photo. → { uri, mime } (the original when it cannot
 * be shrunk).
 */
const refCache = new Map();   // key -> { uri, mime }
export async function referenceFile(im, { roomId = null, max = 1536 } = {}) {
  const uri = await localImageUri(im, { roomId });
  if (!uri) throw Object.assign(new Error('image_missing'), { detail: `Reference ${im?.id || ''} is not on this phone and could not be fetched from its host.` });
  const key = `${uri}|${max}`;
  const hit = refCache.get(key);
  if (hit && exists(hit.uri)) return hit;
  let out = { uri, mime: im?.mime || (/\.png($|\?)/i.test(uri) ? 'image/png' : 'image/jpeg') };
  if (Manip?.ImageManipulator?.manipulate || Manip?.manipulateAsync) {
    try {
      const dims = await sizeOf(uri);
      const resize = dims ? fitSize(dims.w, dims.h, max) : { width: max };
      if (resize) {
        const save = { compress: 0.9, format: Manip.SaveFormat?.JPEG || 'jpeg' };
        let r = null;
        if (Manip.ImageManipulator?.manipulate) {
          const ctx = Manip.ImageManipulator.manipulate(uri);
          ctx.resize(resize);
          const ref = await ctx.renderAsync();
          r = await ref.saveAsync(save);
          try { ref.release?.(); ctx.release?.(); } catch { /* */ }
        } else {
          r = await Manip.manipulateAsync(uri, [{ resize }], save);
        }
        if (r?.uri) out = { uri: r.uri, mime: 'image/jpeg' };
      }
    } catch { /* the original goes as it is */ }
  }
  if (refCache.size > 64) refCache.delete(refCache.keys().next().value);
  refCache.set(key, out);
  return out;
}
