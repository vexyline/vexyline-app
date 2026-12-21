/**
 * Round 163 — "Continue please enhancing everything for hours please" (continued):
 *  - a change taken back says so: dimmed and struck through on the timeline with "taken back", its page
 *    says when instead of offering Undo again (which only said "nothing left"); the undo names what it
 *    took back; an undo undone brings its change back (not marked);
 *  - the web app's first download is smaller: each screen is a file of its own, fetched when first opened
 *    or at idle after the app has drawn (8.9 MB → 6.8 MB + 0.6 MB shared; 2.57 → 2.11 MB gzip); phones are
 *    unchanged (the build folds `process.env.EXPO_OS`); a file that can't be fetched shows Back / Try
 *    again, and Try again fetches it again; the service worker keeps all of them for offline use;
 *  - the app's manual (≈250 KB) is read only when an assistant asks for it or the index is first built;
 *  - files on the web: the service worker counts only when it can really run (else object URLs).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');
const H = await import('../../src/services/server/projectHistory.js');

{
  // Newest first, as the host gives them.
  const commits = [
    { id: 'c_5', message: 'Undid c_4' },          // takes back the undo of c_2 → c_2 is back, c_4 undone
    { id: 'c_4', message: 'Undid c_2' },
    { id: 'c_3', message: 'Undid c_1' },
    { id: 'c_2', message: '' },
    { id: 'c_1', message: 'Cart shows the total' },
  ];
  const u = H.undoneBy(commits);
  assert.equal(u.get('c_1')?.id, 'c_3');
  assert.equal(u.get('c_4')?.id, 'c_5');
  assert.equal(u.has('c_2'), false, 'an undo that was undone brings its change back');
  assert.equal(u.has('c_3'), false);
  assert.equal(H.undoneBy(null).size, 0);
  assert.equal(H.undoneBy([{ id: 'c_9', message: 'Undid the typo' }]).size, 0, 'only the host\'s own "Undid c_…"');
  ok('which changes were taken back, by which — an undo undone brings its change back');
}

{
  const h = src('src/screens/notebook/ProjectHistoryScreen.js');
  assert.match(h, /const undone = useMemo\(\(\) => undoneBy\(data\?\.commits \|\| \[\]\), \[data\]\);/);
  assert.match(h, /textDecorationLine: 'line-through'/);
  assert.match(h, /t\('history\.undone\.tag', 'taken back'\)/);
  assert.match(h, /t\('history\.title\.undidOf', 'Took back “\{\{what\}\}”'/);
  // Round 166: and what an undo took back (`of`).
  assert.match(h, /onPress=\{\(\) => open\(cm, by\?\.updatedAt \|\| null(?:, of)?\)\}/);
  const c = src('src/screens/notebook/ProjectChangeScreen.js');
  assert.match(c, /const undoable = may && !undoneAt && /, 'no Undo for a change already taken back');
  assert.match(c, /t\('history\.undone\.note', 'This change was taken back \{\{when\}\}\.'/);
  ok('the timeline strikes a taken-back change through; its page says when, without Undo');
}

{
  const nav = src('src/navigation/AppStack.js');
  const entries = nav.match(/getComponent=\{[^\n]*?\)\.\w+\)\}/g) || [];
  assert.ok(entries.length >= 74, `every pushed screen (${entries.length})`);
  for (const e of entries) {
    // (Round 173: the often-opened screens add `, FIRST` — fetched first. Round 177: or
    // `{ ...FIRST, placeholder: X }` — their own shape while the file comes.)
    const m = /^getComponent=\{process\.env\.EXPO_OS === 'web' \? webLazy\(\(\) => import\('([^']+)'\), '(\w+)'(?:, FIRST|, \{ \.\.\.FIRST, placeholder: \w+ \})?\) : \(\) => guard\(require\('([^']+)'\)\.(\w+)\)\}$/.exec(e);
    assert.ok(m, `the web/phone form: ${e.slice(0, 120)}`);
    assert.equal(m[1], m[3], 'the same file on the web and the phone');
    assert.equal(m[2], m[4], 'the same export');
  }
  // The warm-up of the phones' screens must not run (or be bundled) on the web.
  assert.match(nav, /React\.useEffect\(\(\) => \(process\.env\.EXPO_OS === 'web' \? undefined : idle\(\(\) => \{\s*try \{\s*\/\* eslint-disable global-require \*\/\s*require\('\.\.\/screens\/room\/RoomScreen'\);/);
  // Round 173: from 600 ms (it was 3 s, one at a time — screens spun until their turn).
  assert.match(nav, /const id = setTimeout\(\(\) => \{ stop = preloadScreens\(\); \}, (?:3000|600)\);/);
  ok(`${entries.length} screens: a file of their own on the web, the same require on phones`);
}

{
  const w = src('src/navigation/webLazy.js');
  assert.match(w, /if \(made\) return made;/, 'the same component every time (a new one would remount the screen)');
  assert.match(w, /class LoadBoundary extends React\.Component/);
  assert.match(w, /onRetry=\{\(\) => setAttempt\(\(a\) => \(\{ n: a\.n \+ 1, Lazy: lazyOf\(\) \}\)\)\}/, 'Try again fetches again');
  assert.match(w, /return \{ default: guard\(m\[pick\], pick\) \}/, 'the screen\'s own errors stay with its error page');
  assert.match(w, /navigation\.goBack\(\)/, 'a way back from a screen that could not come');
  // Round 190: the spinner after 250 ms, then (15 s) Back and Reload — setSlow(1) / setSlow(2).
  assert.match(w, /setTimeout\(\(\) => setSlow\((true|1)\), 250\)/, 'no spinner flash for a cached file');
  const sw = src('public/vxfs-sw.js');
  assert.match(sw, /i < scripts\.length && i < 120;/, 'the worker reads every screen file (55 now; 40 before)');
  const fsw = src('src/platform/web/file-system.js');
  assert.match(fsw, /return typeof navigator !== 'undefined' && !!navigator\.serviceWorker && typeof location !== 'undefined'/);
  assert.match(fsw, /isSecureContext === true\);\s*\} catch \{ return false; \}/);
  ok('a screen file that fails: Back / Try again (fetched again); the worker keeps them all; files without a worker');
}

{
  // The manual is read when an assistant asks for it (import(), its own file on the web) — and it still answers.
  const app = (await import('../../src/services/context/injectors/app.js')).default;
  const manualTool = app.tools().find(x => x.name === 'app_manual');
  const contents = await manualTool.run({});
  assert.match(contents, /^The manual's contents \(id — title: sections\):\n/);
  assert.ok(contents.split('\n').length > 20, 'every article listed');
  const firstId = contents.split('\n')[1].split(' — ')[0];
  const text = await manualTool.run({ article: firstId });
  assert.ok(text.length > 200 && !/^No article/.test(text), 'an article read in full');
  assert.match(await manualTool.run({ article: 'no-such-article-here' }), /^No article "no-such-article-here"\. The contents:/);
  for (const f of ['src/services/context/injectors/app.js', 'src/services/rag/appDocs.js']) {
    assert.doesNotMatch(src(f), /^import [^\n]*generated\/vexyDocs'/m, `${f}: no static import of the manual`);
    assert.doesNotMatch(src(f), /require\('[^']*generated\/vexyDocs'\)/, `${f}: no require of the manual`);
  }
  ok('the manual comes when an assistant asks (app_manual lists and reads it) — not in the first download');
}

{
  const keys = ['history.title.undidOf', 'history.undone.tag', 'history.undone.note', 'nav.loadFailed'];
  const get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
  for (const lang of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
    const dir = `${root}/src/i18n/locales/${lang}`;
    const all = {};
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) all[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
    for (const k of keys) assert.equal(typeof get(all, k), 'string', `${lang}: ${k}`);
    assert.match(get(all, 'history.title.undidOf'), /\{\{what\}\}/, lang);
    assert.match(get(all, 'history.undone.note'), /\{\{when\}\}/, lang);
  }
  ok('the new texts in all 11 languages');
}
