/**
 * Round 167 — "Continue and continue after this" (continued):
 *  - accessibility: buttons that are only an icon now say what they do to a screen reader — the message
 *    box's send, attach, voice mode, microphone and speech language; the room's back, menu and selection
 *    bar; closes, backs, clears, removes and adds across sheets and editors (44 in all; they said nothing);
 *    this spec fails on a new one;
 *  - a table in a message: on a desktop its "N columns · open" sits at the table's edge, not a screen away.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');

/** Pressables whose content is only an icon and that have no accessibilityLabel (as the audit found them). */
function unlabeledIconButtons() {
  const out = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (f.name !== 'generated') walk(p); continue; }
      if (!f.name.endsWith('.js')) continue;
      const s = fs.readFileSync(p, 'utf8');
      const re = /<Pressable\b/g;
      let m;
      while ((m = re.exec(s))) {
        let i = m.index + m[0].length, depth = 0;
        for (; i < s.length; i++) { const ch = s[i]; if (ch === '{') depth++; else if (ch === '}') depth--; else if (ch === '>' && depth === 0) break; }
        const props = s.slice(m.index + m[0].length, i);
        if (props.trimEnd().endsWith('/')) continue;
        let j = i, d = 1;
        const tags = /<Pressable\b|<\/Pressable>/g; tags.lastIndex = i;
        let t;
        while ((t = tags.exec(s))) { d += t[0].startsWith('<Pressable') ? 1 : -1; if (d === 0) { j = t.index; break; } }
        const body = s.slice(i, j);
        if (/accessibilityLabel|aria-label/.test(props)) continue;
        if (/<Text\b|<Inline\b|label=|\{children\}|<Avatar|<Image\b/.test(body)) continue;
        if (/<Feather\b|Icon\b|<Svg\b/.test(body)) out.push(`${path.relative(root, p)}:${s.slice(0, m.index).split('\n').length}`);
      }
    }
  };
  walk(`${root}/src`);
  return out;
}

{
  const left = unlabeledIconButtons();
  assert.deepEqual(left, [], `icon-only buttons without a label:\n${left.join('\n')}`);
  ok('every icon-only button says what it does (a screen reader read nothing for 44 of them)');
}

{
  const c = src('src/components/chat/ChatInput.js');
  for (const [k, f] of [['send', 'Send'], ['saveEdit', 'Save the change'], ['attach', 'Attach'], ['voiceMode', 'Voice mode'], ['typeInstead', 'Type instead'], ['mic', 'Microphone'], ['cancelEdit', 'Stop editing']]) {
    assert.ok(c.includes(`tx('room.ui.chatInput.${k}', '${f}')`), k);
  }
  assert.match(c, /accessibilityState=\{\{ disabled: !canSend \}\}/, 'an empty message: the send button says it is off');
  assert.match(c, /\{ name: info\.nativeName \|\| info\.name \|\| lang \}/, 'the spoken language in its own name');
  const top = src('src/components/room/RoomTopBar.js');
  for (const k of ['common.back', 'common.more', 'common.copy', 'common.delete', 'common.cancel']) assert.ok(top.includes(`tx('${k}'`), k);
  ok('the message box and the room bar read out: send, attach, voice mode, back, menu…');
}

{
  const m = src('src/components/room/bubble/MessageContent.js');
  assert.match(m, /<View key=\{i\} style=\{Platform\.OS === 'web' \? md\.tableBlockWeb : null\}>/);
  assert.match(m, /tableBlockWeb: \{ alignSelf: 'flex-start', maxWidth: '100%' \},/);
  ok('a table\'s "N columns · open" at the table\'s edge on a wide screen (phones unchanged)');
}

{
  const get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
  const keys = ['room.ui.chatInput.send', 'room.ui.chatInput.attach', 'room.ui.chatInput.voiceMode', 'room.ui.chatInput.speechLang', 'common.moveUp', 'common.moveDown', 'common.rename', 'models.download', 'models.resume'];
  for (const lang of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const dir = `${root}/src/i18n/locales/${lang}`;
    const all = {};
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) all[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
    for (const k of keys) assert.equal(typeof get(all, k), 'string', `${lang}: ${k}`);
    assert.match(get(all, 'room.ui.chatInput.speechLang'), /\{\{name\}\}/, lang);
  }
  ok('the labels in all 11 languages');
}
