/**
 * Round 177 — the 02:02 list (21 Dec):
 *  - "clicking the last image in a room opens the image before it" (the desktop app): the viewer's list
 *    is put at the tapped photo once it is laid out, and the scroll events of the opening are not pages;
 *    a page is as wide as the list really is.
 *  - "the ⋯ bottom sheet actions aren't scrollable vertically on web/small screens": rows that do not fit
 *    scroll inside the sheet.
 *  - "on a tiling WM the lone close button isn't a circle, is the same size as in the header, has no
 *    margins": the strip is 32 px, centred in the 52 px header, and a lone Close is a circle.
 *  - "desktop and widescreen web should focus the room input on open (not on smartphone)".
 *  - "the wallet's first open shows a spinner": its skeleton while its code arrives.
 *  - "a world icon on the artifact's info line to translate to any language and switch between
 *    translations (transcriptions too); the info line on top; Translate in the ⋯ sheet with the language
 *    picker in the same sheet".
 *  - "voice mode doesn't work on the Android app … faster using the phone's built-in speech recognition":
 *    the phone's own recogniser first, the other ways if it cannot work there, silence is not an error.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');
const code = (p) => src(p).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

{
  const g = code('src/components/room/bubble/ImageGallery.js');
  assert.match(g, /const \[boxW, setBoxW\] = useState\(0\);\n\s+const width = boxW \|\| winW;/, 'a page is as wide as the list');
  assert.match(g, /onLayout=\{e => \{ const w = Math\.round\(e\.nativeEvent\.layout\.width\); if \(w > 0 && w !== boxW\) setBoxW\(w\); \}\}/);
  assert.match(g, /if \(Date\.now\(\) < opening\.current\) return;\n\s+const at = Math\.round\(e\.nativeEvent\.contentOffset\.x \/ width\);/, 'the opening\'s scrolls are not pages');
  assert.match(g, /opening\.current = Date\.now\(\) \+ 600;/);
  assert.match(g, /list\.current\?\.scrollToOffset\(\{ offset: index \* width, animated: false \}\)/, 'put at the tapped photo');
  assert.match(g, /const later = \[setTimeout\(put, 120\), setTimeout\(put, 360\)\];/, 'and again in case the engine moves it');
  assert.match(g, /going\.current = \{ to: n, until: Date\.now\(\) \+ 700 \};\n\s+opening\.current = 0;/, 'an arrow or a key ends the opening');
  ok('media viewer: opens at the photo tapped, the last one too');
}

{
  const a = code('src/components/ui/ActionSheet.js');
  assert.match(a, /const scrolls = panel \|\| need > winH \* 0\.9;/);
  assert.match(a, /const Body = scrolls \? ScrollView : View;/);
  assert.match(a, /if \(startWith\) \{ const a = top\.find\(x => x\.id === startWith\); if \(a\) setSub\(a\); \}/, 'opens at a panel');
  assert.match(a, /const sub = picked \? \(top\.find\(x => x\.id === picked\.id\) \|\| picked\) : null;/, 'the panel as it is now');
  ok('action sheets: rows that do not fit scroll; a sheet can open at a panel, which stays live');
}

{
  const W = await import('../../src/components/desktop/WindowFrame.js');
  const { HEADER_H } = await import('../../src/features/rooms/roomsStyles.js');
  const strip = W.BUTTON_H + 2 * W.STRIP_PAD + 2;
  assert.equal(strip, 32);
  assert.ok(strip < 40, 'smaller than the header\'s 40 px buttons');
  assert.equal(W.STRIP_TOP * 2 + strip, HEADER_H, 'centred in the header, 10 px above and below');
  const f = code('src/components/desktop/WindowFrame.js');
  assert.match(f, /const lone = ops\.length === 1;/);
  assert.match(f, /width: lone \? BUTTON_H : 30, height: BUTTON_H, borderRadius: BUTTON_H \/ 2/, 'a lone Close is a circle');
  ok('window strip: 32 px, centred in the header; a lone Close is a circle');
}

{
  const { focusesOnOpen } = await import('../../src/features/room/useRoomComposer.js');
  const win = (fine, w) => ({ innerWidth: w, matchMedia: (q) => ({ matches: fine && q === '(pointer: fine) and (hover: hover)' }) });
  assert.equal(focusesOnOpen('web', win(true, 1280)), true, 'the desktop app, a wide browser');
  assert.equal(focusesOnOpen('web', win(true, 520)), false, 'a narrow window');
  assert.equal(focusesOnOpen('web', win(false, 1280)), false, 'a tablet\'s or phone\'s browser');
  assert.equal(focusesOnOpen('android', win(true, 1280)), false, 'phones');
  const ci = code('src/components/chat/ChatInput.js');
  assert.match(ci, /if \(!focusKey \|\| Platform\.OS !== 'web'\) return undefined;/);
  assert.match(ci, /if \(!busy\) inputRef\.current\?\.focus\?\.\(\);/, 'never taken from another field');
  assert.match(code('src/screens/room/RoomScreen.js'), /focusKey=\{composer\.inputMode === 'text' && focusesOnOpen\(\) \? roomId : null\}/);
  ok('rooms open with the cursor in the field on a computer');
}

{
  const nav = code('src/navigation/AppStack.js');
  assert.match(nav, /webLazy\(\(\) => import\('\.\.\/screens\/wallet\/WalletScreen'\), 'default', \{ \.\.\.FIRST, placeholder: WalletPlaceholder \}\)/);
  assert.match(nav, /import WalletPlaceholder from '\.\.\/screens\/wallet\/WalletSkeleton';/);
  const w = code('src/navigation/webLazy.js');
  // Round 190: the plain placeholder takes the screen's navigation (its Back after 15 s).
  assert.match(w, /<Suspense fallback=\{placeholder \? React\.createElement\(placeholder\) : <Placeholder( navigation=\{props\.navigation\})? \/>\}>/);
  assert.match(code('src/screens/wallet/WalletScreen.js'), /pub === undefined \? <WalletSkeleton c=\{c\} \/>/, 'the same skeleton inside');
  ok('wallet: its skeleton at once, also while its code arrives');
}

{
  const E = await import('../../src/features/notebook/entryTranslation.js');
  const doc = '# Plan\n\nFirst part, line one.\nLine two.\n\n```js\nconst keep = 1;\n```\n\n' + 'A sentence that goes on. '.repeat(80) + '\n\nThe end.';
  const parts = E.piecesOf(doc, 300);
  assert.equal(E.joinPieces(parts.map((p) => p.text)), doc, 'nothing lost or added');
  assert.ok(parts.every((p) => p.text.length <= 300 || p.keep), 'pieces no longer than asked');
  assert.ok(parts.some((p) => p.keep && p.text.startsWith('```js')), 'code is its own piece');
  assert.deepEqual(E.sentences('Hi. Yes! no?x end'), ['Hi. ', 'Yes! ', 'no?x end']);
  assert.equal(E.keepEdges('\n  hola  \n\n', ' hello '), '\n  hello  \n\n');
  const seen = [];
  const prog = [];
  const art = { id: 'e1', type: 'audio', content: doc, cues: [{ start: 0, end: 900, text: 'Good morning' }, { start: 900, end: 1500, text: 'and welcome' }] };
  const r = await E.translateEntry(art, 'es', {
    translateText: async (t, from, to) => { seen.push(t); assert.equal(to, 'es'); assert.equal(from, 'en'); return `«${t.trim()}»`; },
    detect: async () => 'en',
    onProgress: (d, n) => prog.push([d, n]),
  });
  assert.ok(!seen.some((t) => t.includes('const keep')), 'code is never sent');
  assert.match(r.content, /```js\nconst keep = 1;\n```/);
  assert.deepEqual(r.cues.map((c) => [c.start, c.end, c.text]), [[0, 900, '«Good morning»'], [900, 1500, '«and welcome»']], 'a transcript keeps its times');
  assert.deepEqual(prog.at(-1), [prog.at(-1)[1], prog.at(-1)[1]], 'progress ends at the whole');
  assert.equal(E.shownIn(art, 'es').content, r.content, 'shown in Spanish');
  assert.equal(E.shownIn(art, 'es').shownLang, 'es');
  assert.equal(E.shownIn(art, 'fr'), art, 'no French yet: the original');
  assert.equal(E.shownIn({ ...art, content: `${doc}!` }, 'es').shownLang, undefined, 'an edited entry is translated again');
  const before = seen.length;
  await E.translateEntry(art, 'es', { translateText: async () => { throw new Error('asked again'); } });
  assert.equal(seen.length, before, 'made once a session');
  await assert.rejects(E.translateEntry({ id: 'e2', content: 'Hello' }, 'de', { translateText: async () => null }), /no-translator/);
  assert.equal(E.translatable({ type: 'document', content: 'x' }), true);
  assert.equal(E.translatable({ type: 'document', content: 'x', writing: true }), false, 'not while it is written');
  assert.equal(E.translatable({ type: 'image', content: 'x' }), false);
  assert.equal(E.translatable({ type: 'audio', content: '', cues: [{ text: 'hi' }] }), true, 'a transcript');
  assert.equal(E.translatable({ type: 'workspace', content: 'x' }), false);
  // An imported document: its text is a file, read whole for copying — that is what it translates from.
  const file = { id: 'e3', type: 'document', textUri: 'file:///doc.txt', preview: 'Hel…' };
  assert.equal(E.translatable(file, ''), false, 'not before its text is read');
  assert.equal(E.translatable(file, 'Hello world'), true);
  await E.translateEntry(file, 'fr', { text: 'Hello world', translateText: async () => 'Bonjour le monde' });
  const fr = E.shownIn(file, 'fr', E.sourceOf(file, 'Hello world'));
  assert.equal(fr.content, 'Bonjour le monde');
  assert.equal(fr.textUri, null, 'shown from the translation, not the file');
  assert.ok(E.languageChoices('', ['es']).every((l) => l.code !== 'es'), 'a language translated before is not offered again');
  assert.deepEqual(E.languageChoices('русс').map((l) => l.code), ['ru'], 'searched by its own name too');
  assert.deepEqual(E.withLanguage([{ lang: 'es', at: 'a' }, { lang: 'fr', at: 'b' }], 'es', 'c'), [{ lang: 'fr', at: 'b' }, { lang: 'es', at: 'c' }]);
  ok('entry translations: pieces, code untouched, transcripts keep their times, made once, only what can be');
}

{
  const s = code('src/screens/notebook/ArtifactScreen.js');
  const meta = s.indexOf('<ArtifactMetaRow');
  assert.ok(meta > 0 && meta < s.indexOf('<WorkflowPanel') && meta < s.indexOf('<WorkspacePanel'), 'the info line is on top');
  assert.match(s, /language=\{canTranslate \? \{/, 'with the 🌐');
  assert.match(s, /const viewed = useMemo\(\(\) => shownIn\(artifact, viewLang, sourceOf\(artifact, plainTextRef\.current\)\)/);
  assert.match(s, /const fullText = pageable && typeof viewed\?\.content === 'string' \? viewed\.content : null;/, 'pages of the translation');
  assert.match(s, /id: 'translate', icon: 'globe', section: 'primary',/);
  assert.match(s, /actions=\{sheetActions\}/);
  assert.match(s, /startWith=\{sheetAt\}/, 'the 🌐 opens the sheet at Translate');
  assert.match(s, /dispatch\(patchArtifact\(\{ id: artifact\.id, translatedTo: withLanguage\(translationsOf\(artifact\), lang\) \}\)\)/, 'only the language is saved');
  // Round 186: the 🌐 became a bare icon right after the info text (was a pill at the far right).
  assert.match(code('src/components/notebook/ArtifactMetaRow.js'), /\{!!language && (?:<Pill theme=\{theme\} icon="globe" label=\{language\.label\} on=\{language\.on\} onPress=\{language\.onPress\} \/>|<Globe language=\{language\} theme=\{theme\} \/>)\}/);
  ok('entry screen: info line on top with 🌐; Translate in the ⋯ sheet with its languages');
}

{
  const P = await import('../../src/services/speech/phoneSpeech.js');
  assert.deepEqual(P.engineOrder({ phone: true, phoneFirst: true, provider: true, onDevice: true }), ['phone', 'hosted', 'ondevice', 'native']);
  assert.deepEqual(P.engineOrder({ phone: true, phoneFirst: false, provider: true, onDevice: false }), ['hosted', 'native'], 'turned off: as before');
  assert.deepEqual(P.engineOrder({ phone: false, provider: false, onDevice: true }), ['ondevice', 'native'], 'the web, or no recogniser');
  for (const e of ['service-not-allowed', 'language-not-supported', 'network', { error: 'busy' }]) assert.equal(P.cannotRecognize(e), true, JSON.stringify(e));
  for (const e of ['no-speech', 'not-allowed', 'permission-denied', 'aborted']) assert.equal(P.cannotRecognize(e), false, e);
  for (const e of ['no-speech', 'speech-timeout', { code: 'aborted' }]) assert.equal(P.quietSttError(e), true);
  assert.equal(P.quietSttError('network'), false);
  const u = code('src/hooks/useSTT.js');
  assert.match(u, /phoneFirst: store\.getState\(\)\.ui\?\.sttPhoneFirst !== false,/);
  assert.match(u, /if \(onCannot && !heard && cannotRecognize\(e\)\) \{ onCannot\(e\); return; \}/, 'cannot → the next way, not an error');
  assert.match(u, /phoneCannot = true;/, 'not tried again this session');
  assert.match(code('src/services/realSTT.js'), /const hosted = provider !== false && !!transcriptionConnection\(\);/, 'its words are the result');
  assert.match(code('src/features/room/useRoomRecording.js'), /if \(quietSttError\(e\)\) \{/, 'silence is not an error box');
  const app = JSON.parse(src('app.json'));
  const plug = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-speech-recognition');
  assert.ok(plug[1].androidSpeechServicePackages.includes('com.google.android.tts'), 'the speech services are visible to the app');
  const ui = await import('../../src/store/slices/uiSlice.js');
  assert.equal(ui.default(undefined, { type: '@@init' }).sttPhoneFirst, true, 'on by default');
  assert.match(code('src/screens/settings/GeneralSettingsScreen.js'), /dispatch\(setSttPhoneFirst\(v\)\)/);
  ok('voice mode: the phone\'s recogniser first, the others when it cannot, silence just listens again');
}

{
  assert.doesNotMatch(src('src/features/goals/autonomy.js'), /const online = \(id\)/, 'no unused helper (lint)');
  ok('lint clean');
}
