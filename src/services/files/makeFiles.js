/**
 * Files an assistant makes — pure builders (no device APIs), so the tests
 * run them as they are:
 *
 *   docxFromMarkdown(md, { title })  → Uint8Array, a real Word file
 *       headings (# … ######), paragraphs, bullet and numbered lists,
 *       **bold**, *italic*, `code`, fenced code blocks, > quotes, --- rules
 *   zipEntries({ path: Uint8Array })  → Uint8Array (deflated)
 *   mimeOfName(name)                 → a MIME type for sharing / saving
 *   fileIcon(name)                   → a Feather icon name
 *
 * A Word file is a zip of a few XML parts; only the parts Word, LibreOffice,
 * Google Docs and the phone's viewers need are written.
 */
import { zipSync, strToU8 } from 'fflate';

const MIME = {
  zip: 'application/zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf', md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', tsv: 'text/tab-separated-values',
  json: 'application/json', html: 'text/html', htm: 'text/html', xml: 'application/xml', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', mp4: 'video/mp4', mov: 'video/quicktime',
  js: 'text/javascript', py: 'text/x-python', sh: 'text/x-shellscript', ics: 'text/calendar', vcf: 'text/vcard',
};
export const extOf = (name = '') => (String(name).split('?')[0].split('/').pop().split('.').slice(1).pop() || '').toLowerCase();
export const mimeOfName = (name) => MIME[extOf(name)] || 'application/octet-stream';

const ICON = {
  zip: 'archive', docx: 'file-text', pdf: 'file-text', md: 'file-text', txt: 'file-text', csv: 'grid', tsv: 'grid', xlsx: 'grid',
  pptx: 'monitor', png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image',
  mp3: 'music', m4a: 'music', wav: 'music', mp4: 'film', mov: 'film', json: 'code', js: 'code', py: 'code', sh: 'terminal', html: 'globe',
};
export const fileIcon = (name) => ICON[extOf(name)] || 'file';

/** Text formats: written as text (journaled, undoable, readable in the inspector). */
export const isTextName = (name) => /^(md|markdown|txt|csv|tsv|json|html?|xml|svg|js|mjs|ts|py|sh|css|yml|yaml|toml|ini|ics|vcf|sql|log)$/.test(extOf(name));

export function zipEntries(entries, level = 6) {
  return zipSync(entries, { level });
}

// ── Word ─────────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Inline Markdown → runs: **bold**, *italic* / _italic_, `code`. */
export function inlineRuns(text) {
  const runs = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0; let m;
  while ((m = re.exec(text))) {
    if (m.index > last) runs.push({ t: text.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith('**') || tok.startsWith('__')) runs.push({ t: tok.slice(2, -2), b: true });
    else if (tok.startsWith('`')) runs.push({ t: tok.slice(1, -1), code: true });
    else runs.push({ t: tok.slice(1, -1), i: true });
    last = m.index + tok.length;
  }
  if (last < text.length) runs.push({ t: text.slice(last) });
  return runs;
}

const runXml = (r) => {
  const props = [r.b && '<w:b/>', r.i && '<w:i/>', r.code && '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:shd w:val="clear" w:color="auto" w:fill="F1F1F1"/>']
    .filter(Boolean).join('');
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(r.t)}</w:t></w:r>`;
};
const para = (runs, style = null, extra = '') => `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>` : ''}${runs.map(runXml).join('')}</w:p>`;

/** Markdown → the body XML (exported for the tests). */
export function markdownBody(md) {
  const out = [];
  const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  let buf = [];
  const flush = () => { if (buf.length) { out.push(para(inlineRuns(buf.join(' ')))); buf = []; } };
  while (i < lines.length) {
    const line = lines[i];
    const fence = /^\s*```/.exec(line);
    if (fence) {
      flush();
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) { out.push(para([{ t: lines[i] || ' ', code: true }], 'Code')); i += 1; }
      i += 1; continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { flush(); out.push(para(inlineRuns(h[2].trim()), `Heading${Math.min(h[1].length, 6)}`)); i += 1; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flush(); out.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="AAAAAA"/></w:pBdr></w:pPr></w:p>'); i += 1; continue; }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const depth = Math.min(3, Math.floor(li[1].replace(/\t/g, '  ').length / 2));
      const numbered = /\d/.test(li[2]);
      out.push(para([{ t: numbered ? `${li[2].replace(')', '.')} ` : '• ' }, ...inlineRuns(li[3])], 'ListParagraph',
        `<w:ind w:left="${360 + depth * 360}" w:hanging="260"/>`));
      i += 1; continue;
    }
    const q = /^\s*>\s?(.*)$/.exec(line);
    if (q) { flush(); out.push(para(inlineRuns(q[1]), 'Quote')); i += 1; continue; }
    if (!line.trim()) { flush(); i += 1; continue; }
    buf.push(line.trim());
    i += 1;
  }
  flush();
  return out.join('');
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="48"/></w:rPr></w:style>
${[40, 32, 28, 24, 22, 22].map((sz, k) => `<w:style w:type="paragraph" w:styleId="Heading${k + 1}"><w:name w:val="heading ${k + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="${k < 2 ? 280 : 200}" w:after="100"/><w:outlineLvl w:val="${k}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`).join('\n')}
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="567"/></w:pPr><w:rPr><w:i/><w:color w:val="555555"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:shd w:val="clear" w:color="auto" w:fill="F4F4F4"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/></w:rPr></w:style>
</w:styles>`;

export function docxFromMarkdown(md, { title = '' } = {}) {
  const body = (title ? para([{ t: title }], 'Title') : '') + markdownBody(md);
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'),
    _rels: { '.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>') },
    docProps: { 'core.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>Vexyline</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`) },
    word: {
      'document.xml': strToU8(doc),
      'styles.xml': strToU8(STYLES),
      _rels: { 'document.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') },
    },
  }, { level: 6 });
}
