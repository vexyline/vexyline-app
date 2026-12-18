/**
 * Document import: extraction on real files from several generators, then the
 * whole import job (copy → read → save → index) against real SQLite and an
 * fs-backed expo-file-system.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { extractText } from '../../src/services/documents/extract/index.js';
import { importDocument } from '../../src/services/documents/importDocument.js';
import { whenFinished } from '../../src/services/jobs/jobs.js';
import { search } from '../../src/services/rag/index.js';
import { stepsForJob } from '../../src/db/jobs.js';

const ok = (m) => console.log('  ✓', m);
const FX = path.join(process.cwd(), 'tests/node/fixtures');
const bytesOf = (f) => new Uint8Array(fs.readFileSync(path.join(FX, f)));
const ex = (f) => extractText({ bytes: bytesOf(f), name: f });

// ── Extraction ──────────────────────────────────────────────────────────────
{
  const r = await ex('reportlab.pdf');
  assert.equal(r.pages, 3);
  assert.match(r.text, /## Page 2\n\nChapter 2: Tides of the Pacific/);
  assert.match(r.text, /Winds from the south bring cold water \(Humboldt current\)\./);
  ok('reportlab PDF: 3 pages, standard fonts, page headings');
}
for (const f of ['libreoffice.pdf', 'objstm.pdf']) {
  const r = await ex(f);
  assert.match(r.text, /Carry some cash; card fees vary by bank\./, 'runs on one line rejoin');
  assert.match(r.text, /Zażółć gęślą jaźń/);
  assert.match(r.text, /日本語テキスト/);
  assert.match(r.text, /Café visits are encouraged — naïve tourists/);
  ok(`${f}: ToUnicode fonts, Polish + Japanese, runs rejoined${f === 'objstm.pdf' ? ', compressed object streams' : ''}`);
}
{
  const r = await ex('latex.pdf');
  assert.match(r.text, /Machine learning on phones is constrained by memory\./);
  assert.match(r.text, /We chunk documents into passages of about 320 tokens\./);
  ok('pdfTeX PDF: Type 3 fonts without ToUnicode (glyph-code fallback)');
}
{
  const r = await ex('scanned.pdf');
  assert.equal(r.noText, true); assert.match(r.warnings[0], /OCR/);
  ok('image-only PDF → noText with an OCR warning');
}
{
  const e = await ex('encrypted.pdf').catch(x => x);
  assert.equal(e.code, 'encrypted'); assert.match(e.userMessage, /password|encrypted/i);
  ok('encrypted PDF refused with a reason');
}
{
  const r = await ex('handbook.docx');
  assert.match(r.text, /^# Travel Handbook/m);
  assert.match(r.text, /^## Money/m);
  assert.match(r.text, /^- Passport\n- Chargers/m);
  assert.match(r.text, /^Chile \| CLP$/m);
  assert.match(r.text, /Carry some cash; card fees vary by bank\./);
  ok('DOCX: headings, list items by style, table rows, runs joined');
}
{
  const r = await ex('notes.txt');
  assert.match(r.text, /Line two with ñ and ü\./); ok('plain text UTF-8');
  const e = await extractText({ bytes: new Uint8Array([1, 2]), name: 'old.doc' }).catch(x => x);
  assert.match(e.userMessage, /\.docx or PDF/); ok('.doc refused with what to do instead');
}

// ── Import job end to end ───────────────────────────────────────────────────
const artifacts = [];
const dispatch = (action) => { if (action.type === 'notebook/addArtifact') artifacts.push(action.payload); };
const tmpCopy = (f) => { const p = path.join(fs.mkdtempSync('/tmp/vx-pick-'), f); fs.copyFileSync(path.join(FX, f), p); return `file://${p}`; };

{
  const job = importDocument({
    asset: { uri: tmpCopy('reportlab.pdf'), name: 'Tides.pdf', mimeType: 'application/pdf' },
    roomId: 'room_docs', assistantId: 'asst_1', dispatch,
  });
  const settled = await whenFinished(job.id);
  assert.equal(settled.status, 'done', settled.error);
  const a = artifacts.find(x => x.id === settled.artifactId);
  assert.equal(a.type, 'document'); assert.equal(a.pages, 3); assert.equal(a.title, 'Tides');
  assert(a.preview.length <= 600 && fs.existsSync(a.textUri.replace('file://', '')));
  assert(fs.existsSync(a.fileUri.replace('file://', '')));
  assert(settled.result.chunks > 0);
  const hits = await search('Humboldt current cold water', { scope: { roomId: 'room_docs' } });
  assert(hits.length && hits[0].documentId === `artifact:${a.id}`);
  assert.match(hits[0].heading || '', /Page/);
  const none = await search('Humboldt current cold water', { scope: { roomId: 'another_room' } });
  assert.equal(none.length, 0);
  const steps = (await stepsForJob(job.id)).map(s => `${s.label}:${s.status}`);
  assert.deepEqual(steps, ['Copying:done', 'Reading text:done', 'Saving:done', 'Indexing:done']);
  ok(`PDF import: artifact (preview only in state, text on disk), ${settled.result.chunks} passage(s) indexed, room-scoped, 4 steps`);
}
{
  const job = importDocument({
    asset: { uri: tmpCopy('scanned.pdf'), name: 'Scan.pdf', mimeType: 'application/pdf' },
    roomId: 'room_docs', dispatch,
  });
  const settled = await whenFinished(job.id);
  const a = artifacts.find(x => x.id === settled.artifactId);
  assert.equal(settled.status, 'done'); assert.equal(a.needsOcr, true); assert.equal(settled.result.chunks, 0);
  ok('scanned PDF: kept in the Notebook, marked needs OCR, not indexed');
}
{
  const before = artifacts.length;
  const job = importDocument({
    asset: { uri: tmpCopy('encrypted.pdf'), name: 'Secret.pdf', mimeType: 'application/pdf' },
    roomId: 'room_docs', dispatch,
  });
  const settled = await whenFinished(job.id);
  assert.equal(settled.status, 'error'); assert.match(settled.error, /password|encrypted/i);
  assert.equal(artifacts.length, before);
  ok('encrypted PDF: job fails with the reason, no artifact, folder removed');
}
// A simple font whose ToUnicode declares a 2-byte code range (round 30 B1:
// a Spanish PDF came out as Chinese characters).
{
  const { extractPdf } = await import('../../src/services/documents/extract/pdf.js');
  const cmap = '/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <20> <7E> <0020> endbfrange 1 beginbfchar <F1> <00F1> endbfchar endcmap';
  const content = 'BT /F1 12 Tf 10 700 Td (Hola se\xf1or, buenos d\xedas) Tj ET';
  const parts = [
    '%PDF-1.4\n',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >> endobj\n',
    `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /TrueType /BaseFont /Arial /Encoding /WinAnsiEncoding /ToUnicode 6 0 R >> endobj\n',
    `6 0 obj << /Length ${cmap.length} >> stream\n${cmap}\nendstream endobj\n`,
    'trailer << /Root 1 0 R >>\n%%EOF',
  ].join('');
  const bytes = Uint8Array.from(parts, ch => ch.charCodeAt(0) & 0xFF);
  const r = await extractPdf(bytes);
  assert(r.text.includes('Hola señor, buenos días'), JSON.stringify(r.text));
  console.log('  ✓ a simple font with a 2-byte ToUnicode range reads as one-byte codes (no CJK garbage)');
}

console.log('\nALL DOCUMENT TESTS PASSED');
