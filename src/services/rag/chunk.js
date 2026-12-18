/**
 * Markdown-aware chunking. Headings start sections (and are kept on every
 * chunk of that section, so "Assistants › Delete" survives into retrieval);
 * paragraphs are packed up to ~CHUNK_TOKENS with CHUNK_OVERLAP carried over.
 */
/**
 * Sized for the SMALLEST embedder we intend to support (MiniLM-class models
 * read ~256 word pieces), not the largest: a chunk longer than the embedder's
 * window is silently truncated and its tail becomes unfindable by meaning.
 * Smaller chunks also make a cited passage point at something specific.
 *
 * CHUNKER_VERSION is folded into every document's hash (rag/ingest.js).
 * Bump it whenever these numbers or the splitting logic change, and every
 * document re-chunks once on next launch — no migration needed.
 */
export const CHUNKER_VERSION = 2;
export const CHUNK_TOKENS = 320;
export const CHUNK_OVERLAP = 48;
const CHARS_PER_TOKEN = 4;

function tail(s, n) {
  if (s.length <= n) return s;
  const cut = s.slice(-n);
  const sp = cut.indexOf(' ');
  return sp > 0 ? cut.slice(sp + 1) : cut;
}

function hardSplit(text, max, overlap) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    let end = Math.min(text.length, i + max);
    if (end < text.length) {
      const stop = text.lastIndexOf('. ', end);
      if (stop > i + max * 0.5) end = stop + 1;
    }
    out.push(text.slice(i, end).trim());
    if (end >= text.length) break;
    i = Math.max(end - overlap, i + 1);
  }
  return out.filter(Boolean);
}

export function chunkText(text, {
  maxChars = CHUNK_TOKENS * CHARS_PER_TOKEN,
  overlapChars = CHUNK_OVERLAP * CHARS_PER_TOKEN,
} = {}) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  const trail = [];            // heading path, e.g. ['Assistants', 'Delete']
  let buf = [];

  const pushSection = () => {
    const body = buf.join('\n').trim();
    if (body) sections.push({ heading: trail.filter(Boolean).join(' › ') || null, body });
    buf = [];
  };

  for (const l of lines) {
    const m = /^(#{1,4})\s+(.*)$/.exec(l);
    if (m) {
      pushSection();
      const depth = m[1].length;
      trail.length = depth - 1;
      trail[depth - 1] = m[2].trim();
    } else {
      buf.push(l);
    }
  }
  pushSection();

  const chunks = [];
  for (const s of sections) {
    const paras = s.body.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    let cur = '';
    const emit = () => { if (cur.trim()) chunks.push({ heading: s.heading, text: cur.trim() }); };
    for (const p of paras) {
      if (p.length > maxChars) {
        emit(); cur = '';
        hardSplit(p, maxChars, overlapChars).forEach(piece => chunks.push({ heading: s.heading, text: piece }));
      } else if (cur && cur.length + p.length + 2 > maxChars) {
        emit();
        cur = `${tail(cur, overlapChars)}\n\n${p}`;
      } else {
        cur = cur ? `${cur}\n\n${p}` : p;
      }
    }
    emit();
  }
  return chunks.map((c, index) => ({ ...c, index }));
}
