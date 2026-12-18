/**
 * Writes base64 to a file IN PIECES (round 54).
 *
 * `File.write(b64, { encoding: 'base64' })` hands the whole text to Java at once: a 3 MB
 * picture became a ~6 MB Java string plus its 2 MB of bytes, in one go — on a phone whose
 * Java heap was already tight that was the "OutOfMemoryError … failed to allocate 2347448
 * bytes" that closed the app. Here 192 KB pieces are decoded in JavaScript and written as
 * bytes: no allocation in Java bigger than one piece. Falls back to the plain write where
 * file handles or atob are missing.
 */
const PIECE = 256 * 1024;   // base64 chars per piece (a multiple of 4) → 192 KB of bytes

export function decodePiece(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function writeBase64(file, b64) {
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const canPieces = typeof atob === 'function' && typeof file?.open === 'function';
  if (!canPieces) { file.write(clean, { encoding: 'base64' }); return; }
  // A fresh file: writing fewer bytes into an old, longer one would leave its tail behind.
  // (A just-created file — a save folder's, say — is left as it is: it is empty.)
  if (file.exists && (file.size || 0) > 0) { file.delete(); file.create(); }
  else if (!file.exists) file.create();
  const h = file.open();
  try {
    for (let i = 0; i < clean.length; i += PIECE) h.writeBytes(decodePiece(clean.slice(i, i + PIECE)));
  } finally {
    try { h.close(); } catch { /* */ }
  }
}
