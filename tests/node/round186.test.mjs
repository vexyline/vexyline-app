/**
 * Round 186 — asked: "change translate on artifact screen button to just world icon like on message bubble
 * right after text without any gaps". The entry's info line ends with a bare 🌐 right after its text
 * (type · date · size), as a message's foot does — grey, the accent while a translation is shown, a small
 * spinner while one is made; its words are for screen readers only.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const m = src('src/components/notebook/ArtifactMetaRow.js');
  assert.match(m, /<View style=\{st\.lead\}>\s*<Text style=\{\[st\.meta, \{ color: c\.textGhost \}\]\} numberOfLines=\{2\}>[\s\S]*?<\/Text>\s*\{\/\*[^*]*\*\/\}\s*\{!!language && <Globe language=\{language\} theme=\{theme\} \/>\}\s*<\/View>/, 'right after the text');
  assert.match(m, /lead: \{ flex: 1, flexDirection: 'row', alignItems: 'center' \},\s*meta: \{ flexShrink: 1,/, 'the text no longer pushes it to the far end');
  assert.match(m, /<Feather name="globe" size=\{12\} color=\{language\.on \? c\.accent : c\.textGhost\} \/>/, 'a bare icon');
  assert.match(m, /accessibilityLabel=\{language\.label\}/);
  assert.doesNotMatch(m, /icon="globe"/, 'no "Translate" pill any more');
  const a = src('src/screens/notebook/ArtifactScreen.js');
  assert.match(a, /tr\('notebook\.translate\.progress', 'Translating: \{\{n\}\}%'/);
  assert.match(a, /tr\('notebook\.translate\.shownIn', 'In \{\{language\}\} · translate'/);
  for (const l of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const t = JSON.parse(src(`src/i18n/locales/${l}/notebook.json`)).translate;
    assert.ok(t.progress.includes('{{n}}') && t.shownIn.includes('{{language}}'), l);
    const doc = src(l === 'en' ? 'docs/vexy/08-notebook.md' : `docs/translations/${l}/vexy/08-notebook.md`);
    assert.ok(!/\*\*🌐 [^*]+\*\*/.test(doc), `${l}: the manual names a bare 🌐`);
  }
  ok('the entry\'s 🌐 is a bare icon right after its info line, as on a message — spoken labels and the manual in 11 languages');
}
