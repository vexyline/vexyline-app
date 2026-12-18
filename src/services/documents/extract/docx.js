/**
 * DOCX → markdown-ish text. A .docx is a zip; the body is word/document.xml.
 *
 * Kept: paragraphs, headings (as #, so the chunker gets a heading path —
 * which is most of what makes retrieval land on the right passage), list
 * items (as "- "), tables (cells joined with " | ", one row per line), tabs
 * and line breaks. Headings are recognised by style NAME from styles.xml, so
 * localised style ids ("berschrift1", "Titre1") work too.
 *
 * Dropped: formatting, images, comments, tracked-change deletions (w:delText
 * is never read), headers and footers.
 */
import { unzipSync, strFromU8 } from 'fflate';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unescapeXml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') {
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(n) ? String.fromCodePoint(n) : m;
  }
  return ENT[e] ?? m;
});

const attr = (attrs, name) => {
  const m = new RegExp(`${name}="([^"]*)"`).exec(attrs || '');
  return m ? unescapeXml(m[1]) : null;
};

/**
 * styleId → heading level (1..6), from style names. List styles ("List
 * Bullet", "List Number", "Liste…") are marked with level -1: Word often
 * makes a list item by style alone, without numbering properties.
 */
function headingStyles(stylesXml) {
  const map = new Map();
  if (!stylesXml) return map;
  const re = /<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g;
  let m;
  while ((m = re.exec(stylesXml))) {
    const id = attr(m[1], 'w:styleId');
    const name = attr(/<w:name\b([^>]*)\/?>/.exec(m[2])?.[1], 'w:val') || '';
    const outline = /<w:outlineLvl\b[^>]*w:val="(\d)"/.exec(m[2]);
    let level = null;
    if (/^title$/i.test(name)) level = 1;
    else if (/heading\s*(\d)/i.test(name)) level = Math.min(6, parseInt(/heading\s*(\d)/i.exec(name)[1], 10));
    else if (outline) level = Math.min(6, parseInt(outline[1], 10) + 1);
    if (!level && /^list\b|^liste\b|^lista\b/i.test(name)) level = -1;
    if (id && level) map.set(id, level);
  }
  return map;
}

export function extractDocx(bytes) {
  let files;
  try {
    files = unzipSync(bytes, {
      filter: f => f.name === 'word/document.xml' || f.name === 'word/styles.xml',
    });
  } catch (e) {
    const err = new Error('not_a_docx'); err.userMessage = 'This file is not a valid Word document.'; throw err;
  }
  if (!files['word/document.xml']) {
    const err = new Error('not_a_docx'); err.userMessage = 'This file is not a valid Word document.'; throw err;
  }
  const xml = strFromU8(files['word/document.xml']);
  const levels = headingStyles(files['word/styles.xml'] ? strFromU8(files['word/styles.xml']) : '');

  const out = [];
  let para = null;          // { text, level, list }
  let inText = false;
  let tableDepth = 0;
  let cell = [];            // paragraphs of the current cell
  let row = [];             // cells of the current row

  const flushPara = () => {
    if (!para) return;
    const txt = para.text.replace(/[ \u00a0]+/g, ' ').trim();
    if (tableDepth) { if (txt) cell.push(txt); para = null; return; }
    if (txt) {
      if (para.level) out.push(`${'#'.repeat(para.level)} ${txt}`);
      else if (para.list) out.push(`- ${txt}`);
      else out.push(txt);
    }
    para = null;
  };

  const re = /<(\/?)(w:[A-Za-z]+)\b([^>]*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const [, close, tag, attrs, selfClose, text] = m;
    if (text !== undefined) {
      if (inText && para) para.text += unescapeXml(text);
      continue;
    }
    if (tag === 'w:t') { inText = !close && !selfClose; continue; }
    if (tag === 'w:p') {
      if (close) flushPara();
      else if (!selfClose) { flushPara(); para = { text: '', level: 0, list: false }; }
      continue;
    }
    if (!para && !['w:tbl', 'w:tr', 'w:tc'].includes(tag)) continue;
    switch (tag) {
      case 'w:pStyle': {
        const lv = para ? levels.get(attr(attrs, 'w:val')) : null;
        if (lv === -1) para.list = true;
        else if (lv) para.level = lv;
        break;
      }
      case 'w:numPr': if (para && !close) para.list = true; break;
      case 'w:tab': if (para && !close) para.text += '\t'; break;
      case 'w:br': case 'w:cr': if (para && !close) para.text += '\n'; break;
      case 'w:tbl': if (close) { tableDepth = Math.max(0, tableDepth - 1); if (!tableDepth) out.push(''); } else tableDepth += 1; break;
      case 'w:tc':
        if (close) { row.push(cell.join(' ')); cell = []; }
        break;
      case 'w:tr':
        if (close) { if (row.some(Boolean)) out.push(row.join(' | ')); row = []; }
        break;
      default: break;
    }
  }
  flushPara();

  // Blank line between blocks, except consecutive list items / table rows.
  const blocks = [];
  out.forEach((line, i) => {
    const prev = out[i - 1];
    const tight = prev != null && ((line.startsWith('- ') && prev.startsWith('- ')) || (line.includes(' | ') && prev.includes(' | ')));
    blocks.push(i && !tight ? `\n${line}` : line);
  });
  return { text: blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim(), pages: null, warnings: [] };
}
