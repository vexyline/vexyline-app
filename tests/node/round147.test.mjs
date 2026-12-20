/**
 * Round 147 — the long run goes on (18 Dec): the share panel shows the picture the link carries — "pasted
 * on X, Telegram or Slack, the link shows this" — once it has been drawn and uploaded (round 145), and
 * only for an open link (one kept for chosen people shows nothing of the entry to anyone else).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const C = await import('../../src/services/share/shareCard.js');
  assert.equal(C.cardPreview('nope'), null, 'nothing drawn: nothing shown');
  const c = src('src/services/share/shareCard.js');
  assert.match(c, /const blob = await uploadFile\(host, f\.uri, 'image\/png', \{ stamp \}\);\n    if \(blob\?\.hash\) drawn\.set\(a\.id, f\.uri\);/, 'kept only once the host has it');
  const p = src('src/components/notebook/ShareLinkPanel.js');
  assert.match(p, /const preview = link && !link\.people\?\.length \? cardPreview\(artifact\.id\) : null;/);
  assert.match(p, /\{!!preview && \(\n\s+<View style=\{\{ gap: 6 \}\}>\n\s+<Text[^\n]*t\('share\.link\.preview', 'Pasted on X, Telegram or Slack, the link shows this'\)/);
  assert.match(p, /aspectRatio: 1200 \/ 630/);
  for (const l of ['es', 'ru', 'ja', 'ar']) {
    const j = JSON.parse(src(`src/i18n/locales/${l}/share.json`));
    assert.ok(j.link?.preview && j.link?.previewLabel, l);
  }
  ok('the share panel shows the link\'s picture as X / Telegram / Slack will — open links only, once the host has it');
}

{
  // Found by making a link in the browser against a real host: the web's File stored a base64 write
  // as its letters — the link's picture (and a QR code's PNG) uploaded as text. Now as on phones.
  const { File, Paths } = await import('../../src/platform/web/file-system.js');
  const f = new File(Paths.cache, 'r147.png');
  f.write('iVBORw0KGgo=', { encoding: 'base64' });
  assert.deepEqual([...f.bytesSync()], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'the bytes, not the letters');
  assert.equal(f.base64Sync(), 'iVBORw0KGgo=');
  f.write('hola');
  assert.equal(f.textSync(), 'hola', 'text stays text');
  ok('the web: a base64 write stores the bytes (link pictures and QR images are pictures)');
}

{
  // Found the same way: an imported document (its text in a file of its own, textUri) reached the host
  // — and the link's page — as "This entry has no content yet". Its text now goes with it.
  const { textInFile, entryText } = await import('../../src/utils/entryText.js');
  const { File, Paths } = await import('../../src/platform/web/file-system.js');
  const tf = new File(Paths.document, 'r147-text.txt');
  tf.write('# Saturday\n\n- Hike up the hill');
  const doc = { id: 'd1', type: 'document', title: 'weekend-plan', textUri: tf.uri, createdAt: 5 };
  assert.equal(textInFile(doc), true);
  assert.equal(textInFile({ ...doc, content: 'x' }), false, 'content wins');
  assert.equal(textInFile({ ...doc, textUri: 'https://x.y/t.txt' }), false, 'only a file on this device');
  assert.equal(await entryText({ content: 'hi' }), 'hi');
  assert.equal(await entryText({ textUri: 'file:///gone.txt' }), null);
  const NB = await import('../../src/services/server/notebookSync.js');
  const body = { type: 'document', title: 'weekend-plan', createdAt: 5 };
  assert.equal(NB.sameAsHost(doc, body), false, 'the host lacks its text: sent again');
  assert.equal(NB.sameAsHost(doc, { ...body, content: '# Saturday\n\n- Hike up the hill' }), true);
  const src2 = src('src/services/server/notebookSync.js');
  assert.match(src2, /const text = await entryText\(a\);\n  if \(typeof text === 'string'\) \{\n    if \(text\.length > TEXT_INLINE\) b\.contentBlob = await uploadText\(inst, a\.id, text\);\n    else b\.content = text;/);
  assert.match(src('src/services/share/shareCard.js'), /cardText\(textInFile\(a\) \? \{ \.\.\.a, content: \(\(await entryText\(a\)\) \|\| ''\)\.slice\(0, 4000\) \} : a\)/);
  ok('an imported document goes to the host — and its shared link — with its text (and its picture with its first words)');
}

{
  // And the page that opened it said "Shown as plain text: could not be displayed in its usual form":
  // a document from a host has its text in `content`, which the document view did not look at.
  const D = await import('../../src/features/notebook/renderers/document.js');
  const d = D.normalize({ type: 'document', title: 'weekend-plan', format: 'text', words: 23, content: '# Saturday\n\n- Hike' });
  assert.equal(d.isEmpty, false, 'not empty: no prose fallback, no "could not be displayed"');
  assert.equal(d.content, '# Saturday\n\n- Hike');
  assert.equal(D.toPlainText(d), '# Saturday\n\n- Hike', 'copy / share has the text');
  assert.equal(D.normalize({ type: 'document' }).isEmpty, true);
  ok('a document opened from a link (or synced from another device) shows as a document');
}
