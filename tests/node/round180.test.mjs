/**
 * Round 180 — the Linux desktop app's engine, WebKitGTK 2.52, driven for the first time here (MiniBrowser
 * through WebKitWebDriver, then the real desktop app through tauri-driver):
 *   1. a code block's first line sat against its language bar (no room above it);
 *   2. the photo viewer's round buttons vanished over the black bars beside a photo.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const styles = src('src/components/room/bubble/styles.js');
  assert.match(styles, /codeBody: \{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 10 \}/, 'room above the first line');
  const block = src('src/components/room/bubble/CodeBlock.js');
  assert.match(block, /maxHeight: Math\.min\(limit, total\) \* 18 \+ 32 \}/, 'the cap keeps its 14 px of slack with the new padding');
  ok('a code block\'s first line has room above it; the preview\'s height cap grows by the same 8 px');
}

{
  const g = src('src/components/room/bubble/ImageGallery.js');
  assert.match(g, /round: \{[^}]*borderWidth: StyleSheet\.hairlineWidth, borderColor: 'rgba\(255,255,255,0\.22\)'/, 'a faint ring');
  ok('the viewer\'s round buttons keep a faint ring over black');
}

{
  // 3. Signed in to your own server (Sign in → Use another server): Settings ended in "Leave guest
  //    mode" under a card saying "Ana Test · Connected to Test host" (seen in the desktop app).
  const st = src('src/screens/settings/SettingsScreen.js');
  assert.match(st, /const ownHost = useSelector\(st => \(st\.instances\?\.list \|\| \[\]\)\.find\(h => h\.mode !== 'hosted' && !!h\.accountId\)\) \|\| null;/);
  assert.match(st, /\{!space && isGuest && !cloudHost && !!ownHost && \(/, 'a server account: Sign out of it');
  assert.match(st, /\{!space && isGuest && !cloudHost && !ownHost && \(/, 'Leave guest mode only for a real guest');
  assert.match(st, /await unlinkHost\(ownHost\.id\)\.catch\(\(\) => \{\}\);\s*\/\/[^\n]*\n\s*if \(serverCount <= 1\) dispatch\(setOnboardingDone\(false\)\);/, 'the last host gone → back to the start');
  for (const l of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const s = JSON.parse(src(`src/i18n/locales/${l}/settings.json`));
    for (const k of ['hostSignOut', 'hostSignOutTitle', 'hostSignOutBody']) assert.ok(s[k] && s[k].includes('{{host}}'), `${l}: settings.${k}`);
    assert.ok(s.hostSignOutBody.includes('{{handle}}'), `${l}: the handle`);
  }
  for (const l of ['es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const doc = src(`docs/translations/${l}/vexy/26-vexyline-servers.md`);
    const auth = JSON.parse(src(`src/i18n/locales/${l}/auth.json`));
    assert.ok(doc.includes(`**${auth.cloud.otherServer}**`), `${l}: the manual names the button as the app does`);
  }
  ok('signed in to your own server: "Sign out of <server>" (confirm, unlink, back to the start when it was the last), not "Leave guest mode" — 11 languages, the manual too');
}

{
  // 4. The Library's "+" is the Rooms tab's FabButton: screen readers heard "New room" there.
  const fab = src('src/components/rooms/FabButton.js');
  assert.match(fab, /function FabButton\(\{ hidden, onPress, style, label \}\)/);
  assert.match(fab, /accessibilityLabel=\{label \|\| t\('rooms\.newRoom', 'New room'\)\}/);
  assert.match(src('src/screens/notebook/NotebookScreen.js'), /<FabButton label=\{tr\('notebook\.fab\.label', 'Add to Library'\)\}/);
  for (const l of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    assert.ok(JSON.parse(src(`src/i18n/locales/${l}/notebook.json`)).fab.label, `${l}: notebook.fab.label`);
  }
  ok('the Library\'s "+" is "Add to Library" to a screen reader, not "New room" — 11 languages');
}
