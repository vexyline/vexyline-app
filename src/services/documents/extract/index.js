/**
 * One entry point: bytes + file name/mime → { text, pages, warnings, format }.
 * Throws an Error with `userMessage` for files the app refuses (encrypted,
 * legacy .doc, unknown type) so the import job can say exactly why.
 */
import { extractPlain } from './text';
import { extractDocx } from './docx';
import { extractPdf, pdfResult, pdfErrorFor } from './pdf';
import { pdfTextNative } from '../../core/native';

const ext = (name = '') => (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase();

export function formatOf({ name, mime }) {
  const e = ext(name);
  if (e === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (e === 'docx' || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx';
  if (['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'log', 'srt', 'vtt'].includes(e)
    || (mime || '').startsWith('text/')) return 'text';
  if (e === 'doc' || mime === 'application/msword') return 'doc';
  return null;
}

export const SUPPORTED_MIME = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/*',
  'application/json',
];

/**
 * bytes, or loadBytes() (read only when needed) — with `uri`, a PDF is read
 * by the native core straight from the file (no bytes through JS, off the JS
 * thread); without the core, or when it fails, the JS reader runs.
 */
export async function extractText({ bytes, loadBytes, uri, name, mime, onPage, onPrepare, pause }) {
  const format = formatOf({ name, mime });
  if (format === 'doc') {
    const e = new Error('legacy_doc');
    e.userMessage = 'Old Word (.doc) files are not supported. Save it as .docx or PDF and import that.';
    throw e;
  }
  if (!format) {
    const e = new Error('unsupported');
    e.userMessage = 'This file type is not supported. Import PDF, Word (.docx) or text files.';
    throw e;
  }
  const getBytes = async () => bytes || (loadBytes ? loadBytes() : new Uint8Array(0));
  if (format === 'pdf') {
    let r = null;
    if (uri) {
      onPrepare?.(0);
      const n = await pdfTextNative(uri);
      if (n?.error) { const e = pdfErrorFor(n.error); if (e) throw e; }   // refusals stay refusals
      else if (n) { r = pdfResult(n); onPage?.(r.pages, r.pages); }
    }
    if (!r) r = await extractPdf(await getBytes(), { onPage, onPrepare, pause });
    const warnings = [...r.warnings];
    // Fewer than ~25 letters per page: a scan, or a PDF of images.
    const noText = r.pages > 0 && r.letters < 25 * r.pages;
    if (noText) {
      warnings.unshift(r.letters
        ? 'Very little text was found. This PDF is probably scanned: only its text layer can be read, and it needs OCR.'
        : 'No text was found. This PDF is probably scanned (pictures of pages) and needs OCR before it can be searched.');
    }
    return { format, text: r.text, pages: r.pages, warnings, noText };
  }
  const data = await getBytes();
  const r = format === 'docx' ? extractDocx(data) : extractPlain(data);
  const noText = !r.text.trim();
  return { format, text: r.text, pages: null, warnings: noText ? ['The file contains no text.'] : r.warnings, noText };
}
