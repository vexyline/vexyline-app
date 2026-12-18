// src/utils/markdown/md.js

const isWord = c => !!c && /[0-9A-Za-z\u00C0-\u024F]/.test(c);
const BARE_URL = /^(?:https?:\/\/|www\.)[^\s<>"`]+/i;

/**
 * Inline markdown -> [{ text, bold, italic, strike, code, href }]
 * Toggle-based: `**a _b_ c**` nests correctly. Unclosed markers stay literal
 * because the flag simply never flips back — no text is ever lost.
 */
export function parseInline(src) {
  const s = String(src ?? '');
  const out = [];
  let buf = '';
  const f = { bold: false, italic: false, strike: false };

  const flush = () => { if (buf) { out.push({ text: buf, ...f }); buf = ''; } };
  const at = (i, str) => s.startsWith(str, i);

  for (let i = 0; i < s.length;) {
    const c = s[i];

    if (c === '\\' && i + 1 < s.length) { buf += s[i + 1]; i += 2; continue; }

    if (c === '`') {
      const end = s.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ text: s.slice(i + 1, end), code: true });
        i = end + 1; continue;
      }
    }

    // A bare address (round 80: links people paste were plain text) — before `_`/`*` can split it.
    if ((c === 'h' || c === 'w' || c === 'H' || c === 'W') && !isWord(s[i - 1])) {
      const m = BARE_URL.exec(s.slice(i, i + 2048));
      if (m) {
        let url = m[0];
        while (/[.,;:!?)\]}'"»”]$/.test(url) && !(url.endsWith(')') && url.split('(').length > url.split(')').length - 1 && url.includes('('))) url = url.slice(0, -1);
        if (url.length > 4) {
          flush();
          out.push({ text: url, href: /^www\./i.test(url) ? `https://${url}` : url, ...f });
          i += url.length; continue;
        }
      }
    }

    if (c === '[') {
      const close = s.indexOf('](', i);
      if (close !== -1) {
        const end = s.indexOf(')', close + 2);
        if (end !== -1 && !/\s/.test(s.slice(close + 2, end))) {
          flush();
          out.push({ text: s.slice(i + 1, close), href: s.slice(close + 2, end), ...f });
          i = end + 1; continue;
        }
      }
    }

    if (at(i, '***') || at(i, '___')) {
      flush(); f.bold = !f.bold; f.italic = !f.italic; i += 3; continue;
    }
    if (at(i, '**') || at(i, '__')) { flush(); f.bold = !f.bold; i += 2; continue; }
    if (at(i, '~~'))               { flush(); f.strike = !f.strike; i += 2; continue; }
    if (c === '*')                 { flush(); f.italic = !f.italic; i += 1; continue; }
    // snake_case must survive: `_` only emphasises at a word boundary.
    if (c === '_' && !(isWord(s[i - 1]) && isWord(s[i + 1]))) {
      flush(); f.italic = !f.italic; i += 1; continue;
    }

    buf += c; i += 1;
  }
  flush();
  return out;
}

const HR   = /^(-{3,}|\*{3,}|_{3,})$/;
const H    = /^(#{1,6})\s+(.*)$/;
const UL   = /^\s*[-*+]\s+(.*)$/;
const OL   = /^\s*(\d+)[.)]\s+(.*)$/;
const QUOTE= /^\s*>\s?(.*)$/;

/** One plain-text segment -> block list. Fences/reasoning are parseBlocks' job. */
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
const ALIGN = (spec) => (/^:-+:$/.test(spec) ? 'center' : /-+:$/.test(spec) ? 'right' : 'left');

export function parseMd(text) {
  const lines = String(text ?? '').split('\n');
  const blocks = [];
  let para = [];
  let list = null;   // { type:'ul'|'ol', items:[] }
  let quote = null;

  const endPara  = () => { if (para.length) { blocks.push({ type: 'p', text: para.join('\n') }); para = []; } };
  const endList  = () => { if (list)  { blocks.push(list);  list = null; } };
  const endQuote = () => { if (quote) { blocks.push({ type: 'quote', text: quote.join('\n') }); quote = null; } };
  const endAll   = () => { endPara(); endList(); endQuote(); };

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (!line.trim()) { endAll(); continue; }

    // Display math: $$ … $$ on one line, or a $$ fence around lines.
    const one = /^\s*\$\$(.+)\$\$\s*$/.exec(line);
    if (one) { endAll(); blocks.push({ type: 'math', text: one[1] }); continue; }
    if (/^\s*\$\$\s*$/.test(line)) {
      endAll();
      const body = [];
      while (li + 1 < lines.length && !/^\s*\$\$\s*$/.test(lines[li + 1])) { li += 1; body.push(lines[li]); }
      li += 1;
      blocks.push({ type: 'math', text: body.join(' ') });
      continue;
    }

    // Pipe table: a header row, a --- separator, then rows. Rendered as a
    // real table (it used to fall through as literal pipes).
    if (line.includes('|') && TABLE_SEP.test(lines[li + 1] || '')) {
      endAll();
      const head = cells(line);
      const align = cells(lines[li + 1]).map(ALIGN);
      const rows = [];
      li += 1;
      while (li + 1 < lines.length && lines[li + 1].includes('|') && lines[li + 1].trim()) {
        li += 1;
        rows.push(cells(lines[li]));
      }
      blocks.push({ type: 'table', head, align, rows });
      continue;
    }

    if (HR.test(line.trim())) { endAll(); blocks.push({ type: 'hr' }); continue; }

    const h = H.exec(line);
    if (h) { endAll(); blocks.push({ type: 'h', level: h[1].length, text: h[2] }); continue; }

    const q = QUOTE.exec(line);
    if (q) { endPara(); endList(); (quote ||= []).push(q[1]); continue; }
    endQuote();

    const ol = OL.exec(line);
    if (ol) {
      endPara();
      if (!list || list.type !== 'ol') { endList(); list = { type: 'ol', items: [] }; }
      list.items.push(ol[2]); continue;
    }
    const ul = UL.exec(line);
    if (ul) {
      endPara();
      if (!list || list.type !== 'ul') { endList(); list = { type: 'ul', items: [] }; }
      list.items.push(ul[1]); continue;
    }

    endList();
    para.push(line);
  }
  endAll();
  return blocks;
}
