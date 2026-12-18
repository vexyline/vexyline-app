/**
 * What the on-device embedder may be given. The models here (MiniLM / MPNet)
 * read at most 256–384 word pieces; ~2000 characters (the old cut) is far
 * more — Spanish runs ~3 characters a piece — and an over-long input can
 * abort NATIVELY (no JS error to catch: the app just closes, which is what
 * a PDF import did at its "semantic search" step). So: control characters
 * out, at most EMBED_MAX_WORDS words and EMBED_MAX_CHARS characters, and
 * never empty (an empty tensor is the other native trap).
 */
export const EMBED_MAX_CHARS = 900;
export const EMBED_MAX_WORDS = 160;
export function embedSafeText(t) {
  const clean = String(t ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFD\uD800-\uDFFF]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ').slice(0, EMBED_MAX_WORDS).join(' ').slice(0, EMBED_MAX_CHARS);
  return words || '.';
}
