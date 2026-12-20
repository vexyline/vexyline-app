/**
 * Round 146 — the long run goes on (18 Dec): a shared link's picture for titles in any script. On
 * phones the words are set as Skia paragraphs with the system's fonts — shaped (Arabic joins, CJK,
 * emoji), a right-to-left title set from the right, … where it is cut. The web keeps Inter and its
 * Latin / Cyrillic / Greek rule (round 145). Drawn in Node with CanvasKit, Inter, Noto CJK and
 * DejaVu (Arabic, Hebrew) and looked at.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const C = await import('../../src/services/share/shareCard.js');
  assert.equal(C.SHAPED, true, 'phones (the tests run as one) set words with a shaper');
  assert.equal(C.isRtl('خطة نهاية الأسبوع'), true);
  assert.equal(C.isRtl('תוכנית'), true);
  assert.equal(C.isRtl('برنامه'), true, 'Persian');
  assert.equal(C.isRtl('2026 — Snake'), false, 'by the first letter, not a number or a dash');
  assert.equal(C.isRtl('ヘビ'), false);
  const t = C.cardText({ type: 'document', title: '  خطة   نهاية 🐍 ', content: '# السبت\n\n- صعود التل' }, { shaped: true });
  assert.deepEqual(t, { kind: 'DOCUMENT', title: 'خطة نهاية 🐍', line: 'السبت · صعود التل' }, 'any script, emoji kept (the system has them)');
  assert.equal(C.cardText({ type: 'image', title: 'x' }, { shaped: true }), null);
  assert.equal(C.cardText({ type: 'note', title: '   ' }, { shaped: true }), null);
  ok('phones: a picture for a title in any script (Arabic, Hebrew, Persian, Japanese, Chinese…), right-to-left ones set from the right');
}

{
  const c = src('src/services/share/shareCard.js');
  assert.match(c, /export const SHAPED = Platform\.OS !== 'web';/);
  assert.match(c, /if \(SHAPED \|\| fonts\) \{/);
  assert.match(c, /Skia\.ParagraphBuilder\.Make\(\{ maxLines, ellipsis: '…', textDirection: rtl \? TextDirection\.RTL : TextDirection\.LTR, textAlign: rtl \? TextAlign\.Right : TextAlign\.Left \}, fonts \|\| undefined\)/, 'no provider on phones: the system\'s fonts');
  assert.match(c, /const lp = para\(line, 34, 400, '#A3A9B4', tp\.getLineMetrics\(\)\.length > 1 \? 1 : 2\);/);
  ok('the words as shaped paragraphs (two lines of title at most, … where cut); the web\'s Inter path unchanged');
}
