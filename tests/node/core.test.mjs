/**
 * The JS ports and the Rust core agree: the JS side of the shared fixtures
 * (rust/vexyline-core/tests/conformance.rs checks the Rust side against the
 * same files) — PDF text, passages, mask regions, sync fingerprints — and the
 * text protocols between them.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { extractPdf } from '../../src/services/documents/extract/pdf.js';
import { extractText } from '../../src/services/documents/extract/index.js';
import { chunkText } from '../../src/services/rag/chunk.js';
import { rasterize, regionsOf, describeMarks } from '../../src/features/notebook/maskInfo.js';
import { sha256 } from '../../src/services/security/sha256.js';
import {
  pdfToProtocol, parsePdf, chunksToProtocol, parseChunks, maskToProtocol, parseMasks, maskInput, parseHashes,
} from '../../src/services/core/protocols.js';
import { pdfTextNative, chunkTextNative, maskRegionsNative, hashFilesNative, filePath } from '../../src/services/core/native.js';

const ok = (m) => console.log('  ✓', m);
const FX = path.join(process.cwd(), 'tests/fixtures');
const NODE_FX = path.join(process.cwd(), 'tests/node/fixtures');

{
  let n = 0;
  for (const f of fs.readdirSync(path.join(FX, 'pdf'))) {
    const name = f.replace(/\.out$/, '');
    const expected = fs.readFileSync(path.join(FX, 'pdf', f), 'utf8');
    let got;
    try { got = pdfToProtocol(await extractPdf(new Uint8Array(fs.readFileSync(path.join(NODE_FX, `${name}.pdf`))))); }
    catch (e) { got = `ERR\t${e.code}`; }
    assert.equal(got, expected, `${name}.pdf: the JS reader and the Rust core give the same text`);
    const parsed = parsePdf(expected);
    if (!expected.startsWith('ERR')) assert.equal(parsed.pageTexts.length, parsed.pages);
    n += 1;
  }
  assert(n >= 6);
  ok(`PDF text: JS reader = Rust core on ${n} real files (shared fixtures)`);
}

{
  for (const name of ['chunk', 'chunk-small']) {
    const input = fs.readFileSync(path.join(FX, `${name}.txt`), 'utf8');
    const nl = input.indexOf('\n');
    const [maxChars, overlapChars] = input.slice(0, nl).split('\t').map(Number);
    const chunks = chunkText(input.slice(nl + 1), { maxChars, overlapChars });
    const expected = fs.readFileSync(path.join(FX, `${name}.out`), 'utf8');
    assert.equal(chunksToProtocol(chunks), expected, `${name}: same passages`);
    assert.deepEqual(parseChunks(expected).map(c => [c.heading, c.text]), chunks.map(c => [c.heading, c.text]), 'the protocol reads back');
  }
  ok('passages: JS chunker = Rust core (headings, long paragraphs, CRLF, Unicode)');
}

{
  const input = fs.readFileSync(path.join(FX, 'mask.txt'), 'utf8');
  const items = input.split('\u001e').map((it) => {
    const [ratio, s] = it.split('\u001f');
    return { ratio: Number(ratio), strokes: s.split(';').filter(Boolean).map((x) => { const v = x.split(',').map(Number); return { mask: true, width: v[0], points: v.slice(1) }; }) };
  });
  const results = items.map(({ ratio, strokes }) => {
    const grid = rasterize(strokes, ratio);
    return { coverage: grid.g.reduce((n, v) => n + v, 0) / grid.g.length, regions: regionsOf(grid) };
  });
  const expected = fs.readFileSync(path.join(FX, 'mask.out'), 'utf8');
  assert.equal(maskToProtocol(results), expected);
  const parsed = parseMasks(expected, items.length);
  assert.deepEqual(parsed, results, 'regions read back exactly (numbers round-trip)');
  // describeMarks with the native numbers says the same as without.
  items.forEach((it, i) => assert.equal(describeMarks(it.strokes, it.ratio, parsed[i]).text, describeMarks(it.strokes, it.ratio).text));
  assert.equal(maskInput([{ ratio: 1.5, strokes: [{ width: 0.1, points: [0.1, 0.2, 0.3, 0.4] }, { width: 0.2, points: [0.5] }] }]), '1.5\u001f0.1,0.1,0.2,0.3,0.4');
  ok('mask regions: JS = Rust core; the descriptions are identical either way');
}

{
  const input = fs.readFileSync(path.join(FX, 'hash.txt'), 'utf8').split('\n');
  const expected = parseHashes(fs.readFileSync(path.join(FX, 'hash.out'), 'utf8'));
  for (const p of input.slice(1)) assert.equal(sha256(fs.readFileSync(path.join(process.cwd(), input[0], p)).toString('base64')), expected[p], p);
  ok('sync fingerprints: SHA-256 of the base64, JS = Rust core');
}

{
  // Without the native module (this build): every helper answers null and callers use JS.
  assert.equal(await pdfTextNative('file:///x.pdf'), null);
  assert.equal(await chunkTextNative('a', 10, 2), null);
  assert.equal(await maskRegionsNative([{ ratio: 1, strokes: [] }]), null);
  assert.equal(await hashFilesNative('file:///w', ['a']), null);
  assert.equal(filePath('file:///data/user/0/x/My%20File.pdf'), '/data/user/0/x/My File.pdf');
  assert.equal(filePath('content://media/1'), null);
  const r = await extractText({ uri: 'file:///nowhere.pdf', loadBytes: async () => new Uint8Array(fs.readFileSync(path.join(NODE_FX, 'reportlab.pdf'))), name: 'a.pdf' });
  assert.equal(r.pages, 3, 'falls back to the JS reader, reading the bytes only then');
  ok('no native core: null from every helper, the JS ports run (bytes read lazily)');
}

console.log('\nALL CORE TESTS PASSED');
