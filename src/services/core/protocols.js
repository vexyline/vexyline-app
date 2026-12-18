/**
 * The text formats the Rust core speaks (rust/vexyline-core), both ways —
 * pure, so the node tests check the JS ports against the same fixtures
 * (tests/fixtures/pdf/*.out, chunk*.out, mask.out) the Rust tests use.
 *
 *   pdf    "OK\t<pages>\t<letters>\t<undecodable>\n<page>␞<page>…" | "ERR\t<code>"
 *   chunk  in: "max\toverlap\n<text>"; out: chunks joined by ␞, each "heading␟text"
 *   mask   in: photos joined by ␞, each "ratio␟w,x,y,x,y;w,…";
 *          out: per photo "coverage␟area,x0,x1,y0,y1,cx,cy;…"
 *   hash   in: "root\npath\npath…"; out: "path\tsha" per line
 */
const RS = '\u001e';
const US = '\u001f';

// ── PDF ─────────────────────────────────────────────────────────────────────
export function pdfToProtocol(r) {
  return `OK\t${r.pages}\t${r.letters}\t${r.undecodable || 0}\n${r.pageTexts.join(RS)}`;
}

/** → { pages, letters, undecodable, pageTexts } | { error: code } | null (garbled) */
export function parsePdf(out) {
  if (typeof out !== 'string') return null;
  if (out.startsWith('ERR\t')) return { error: out.slice(4).trim() };
  if (!out.startsWith('OK\t')) return null;
  const nl = out.indexOf('\n');
  const head = (nl < 0 ? out : out.slice(0, nl)).split('\t');
  const pages = Number(head[1]);
  const pageTexts = pages ? (nl < 0 ? '' : out.slice(nl + 1)).split(RS) : [];
  if (pageTexts.length !== pages) return null;
  return { pages, letters: Number(head[2]) || 0, undecodable: Number(head[3]) || 0, pageTexts };
}

// ── Passages ────────────────────────────────────────────────────────────────
export const chunkInput = (text, maxChars, overlapChars) => `${maxChars}\t${overlapChars}\n${text}`;
export const chunksToProtocol = (chunks) => chunks.map(c => `${c.heading || ''}${US}${c.text}`).join(RS);
export function parseChunks(out) {
  if (typeof out !== 'string') return null;
  if (!out) return [];
  return out.split(RS).map((e, index) => {
    const i = e.indexOf(US);
    return { heading: (i < 0 ? '' : e.slice(0, i)) || null, text: i < 0 ? e : e.slice(i + 1), index };
  });
}

// ── Masks ───────────────────────────────────────────────────────────────────
export const maskInput = (items) => items
  .map(({ strokes, ratio }) => `${ratio}${US}${(strokes || []).filter(s => s.points?.length >= 2).map(s => [s.width || 0, ...s.points].join(',')).join(';')}`)
  .join(RS);

export function maskToProtocol(results) {
  return results.map(r => `${r.coverage}${US}${r.regions.map(g => [g.area, g.x0, g.x1, g.y0, g.y1, g.cx, g.cy].join(',')).join(';')}`).join(RS);
}

export function parseMasks(out, count) {
  if (typeof out !== 'string') return null;
  const items = out ? out.split(RS) : [];
  if (items.length !== count) return null;
  return items.map((e) => {
    const [cov, regs] = e.split(US);
    const regions = (regs || '').split(';').filter(Boolean).map((r) => {
      const [area, x0, x1, y0, y1, cx, cy] = r.split(',').map(Number);
      return { area, x0, x1, y0, y1, cx, cy };
    });
    return { coverage: Number(cov) || 0, regions };
  });
}

// ── Fingerprints ────────────────────────────────────────────────────────────
export const hashInput = (root, paths) => [root, ...paths].join('\n');
export function parseHashes(out) {
  if (typeof out !== 'string') return null;
  const map = {};
  for (const line of out.split('\n')) {
    if (!line) continue;
    const t = line.lastIndexOf('\t');
    if (t < 0) continue;
    const sha = line.slice(t + 1);
    if (sha) map[line.slice(0, t)] = sha;
  }
  return map;
}
