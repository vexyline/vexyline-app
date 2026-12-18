/**
 * An image's pixel size from its first bytes (PNG, JPEG, GIF, WebP, BMP) —
 * no decoding, no native call. → { width, height } | null.
 * Used for images that arrive as bytes (from the web, a machine, a model),
 * so the entry shows its resolution and keeps its shape (round 33 B1).
 */
export function imageSize(b) {
  if (!b || b.length < 24) return null;
  const u16 = (i) => (b[i] << 8) | b[i + 1];
  const u16le = (i) => b[i] | (b[i + 1] << 8);
  const u32 = (i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const u32le = (i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)) + ((b[i + 3] << 24) >>> 0);
  // PNG: IHDR right after the signature.
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ok(u32(16), u32(20));
  // GIF
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return ok(u16le(6), u16le(8));
  // BMP
  if (b[0] === 0x42 && b[1] === 0x4d) return ok(u32le(18), Math.abs(u32le(22) | 0));
  // WebP: VP8 / VP8L / VP8X
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) {
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === 'VP8 ') return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (chunk === 'VP8L') { const v = u32le(21); return ok((v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1); }
    if (chunk === 'VP8X') return ok(1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16)));
    return null;
  }
  // JPEG: walk the segments to a start-of-frame.
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i += 1; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      const len = u16(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok(u16(i + 7), u16(i + 5));
      i += 2 + len;
    }
  }
  return null;
}
const ok = (width, height) => (width > 0 && height > 0 && width < 100000 && height < 100000 ? { width, height } : null);

/** The same from base64 (only the head is decoded; a JPEG's frame can sit after big EXIF). */
export function imageSizeB64(b64, headChars = 400000) {
  // Round 53: a PNG says its size in its first bytes — a short look first (decoding 300 KB of
  // base64 char by char on the JS thread for each generated picture added up).
  if (headChars > 2048) { const quick = imageSizeB64(b64, 2048); if (quick) return quick; }
  try {
    const head = String(b64 || '').slice(0, headChars - (headChars % 4));
    const bin = globalThis.atob(head);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return imageSize(out);
  } catch { return null; }
}
