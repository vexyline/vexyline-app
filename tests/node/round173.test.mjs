/**
 * Round 173 — what was seen on the phone:
 *  - the lock screen froze and "doesn't even let us put pin code almost": the letter rain is gone from it,
 *    and the pad builds each PIN from what was typed so far (quick taps on a busy phone lost digits),
 *    on touch-down;
 *  - the History page on Android: Back and opening files stopped, navigation froze — Reanimated's entering
 *    animations (one per change) are the web's only; the pages no longer reload (and reset the open
 *    files) on every live update of their server;
 *  - the web: screens spun before showing — their files are fetched from 600 ms, the often-opened first,
 *    four at a time (one by one at idle took a minute);
 *  - a voice message to an assistant in its own room never appeared — it counted as nothing and was
 *    dropped; now it shows, is transcribed, and the assistant answers its words;
 *  - a published app from search opened only after all its files had come (a Bevy game: tens of MB) —
 *    now at once, its files fetched on Start with the count and the file on its loading screen;
 *  - Autonomy: what was seen last at once, skeletons the first time, offline hosts not waited for;
 *  - the day badge in a room shows while scrolling and fades 1.6 s after; no clipped dot on your circle;
 *  - `npm run rust:android` + an EAS build failed packaging: the Rust core for the app's ABIs only,
 *    16 KB pages, and Gradle given 4 GB.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');
const json = (p) => JSON.parse(src(p));
const LANGS = ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja'];
const at = (o, path) => path.split('.').reduce((x, k) => (x == null ? x : x[k]), o);

{
  const lock = src('src/components/security/LockScreen.js');
  assert.doesNotMatch(lock, /MatrixField/, 'no letter rain behind the PIN pad');
  const pad = src('src/components/security/PinPad.js');
  assert.match(pad, /const typed = useRef\(value\);\n\s+useEffect\(\(\) => \{ typed\.current = value; \}, \[value\]\);/);
  assert.match(pad, /const put = \(next\) => \{ if \(next === typed\.current\) return; typed\.current = next; live\.current\.onChange\(next\); \};/, 'each tap builds on the last, not on the last render');
  assert.match(pad, /put\(k === 'del' \? was\.slice\(0, -1\) : was\.length < PIN_LENGTH \? was \+ k : was\);/);
  assert.match(pad, /<Pressable key=\{i\} onPressIn=\{\(\) => press\(k\)\}/, 'a digit counts on touch-down');
  assert.match(pad, /const next = keyToPin\(typed\.current, e\.key\);/, 'the keyboard too');
  ok('the lock screen: no letter rain; no digit lost to a busy phone, each taken on touch-down');
}

{
  for (const f of ['src/screens/notebook/ProjectHistoryScreen.js', 'src/screens/notebook/ProjectChangeScreen.js']) {
    const s = src(f);
    assert.match(s, /const enter = \(anim\) => \(Platform\.OS === 'web' \? anim : undefined\);/, f);
    assert.doesNotMatch(s, /entering=\{(?!enter\()/, `${f}: every entering animation is the web's only`);
    assert.match(s, /serverNow\.current = server;/, `${f}: the server read when loading`);
  }
  const h = src('src/screens/notebook/ProjectHistoryScreen.js');
  assert.match(h, /\}, \[serverId, entryId, branch, t\]\);   \/\/ eslint-disable-line react-hooks\/exhaustive-deps\n\n\s+useEffect\(\(\) => \{ setData\(null\); setClashes\(null\); load\(branch\); \}, \[branch, load\]\);/, 'reloaded for another project or branch, not for a live update');
  const c = src('src/screens/notebook/ProjectChangeScreen.js');
  assert.match(c, /\}, \[serverId, entryId, commit\?\.id, preview, since\?\.id, t\]\);/, 'the open files stay open');
  ok('History on Android: no entering animations; no reload (and reset) on every live update');
}

{
  const w = src('src/navigation/webLazy.js');
  assert.match(w, /export const FIRST = \{ first: true \};/);
  assert.match(w, /if \(first\) loaders\.splice\(loaders\.filter\(\(l\) => l\.first\)\.length, 0, Object\.assign\(load, \{ first: true \}\)\);/, 'the often-opened go first, in their order');
  assert.match(w, /export function preloadScreens\(\{ at = 4 \} = \{\}\) \{/);
  assert.match(w, /for \(let n = 0; n < at; n\+\+\) lane\(\);/, 'four at a time');
  assert.doesNotMatch(w, /requestIdleCallback/, 'no wait for idle between files');
  const nav = src('src/navigation/AppStack.js');
  assert.match(nav, /const id = setTimeout\(\(\) => \{ stop = preloadScreens\(\); \}, 600\);/);
  for (const s of ['notebook/NotebookScreen', 'wallet/WalletScreen', 'settings/SettingsScreen', 'room/RoomScreen', 'notebook/ArtifactScreen']) {
    // Round 177: the wallet also brings its skeleton (`{ ...FIRST, placeholder: WalletPlaceholder }`).
    assert.ok(nav.includes(`webLazy(() => import('../screens/${s}'), 'default', FIRST)`) || nav.includes(`webLazy(() => import('../screens/${s}'), 'default', { ...FIRST, placeholder: `), `${s} first`);
  }
  ok('web: screen files from 600 ms, the tabs, a room and an entry first, four at a time');
}

{
  const a = src('src/services/chat/assistantTurns.js');
  assert.match(a, /const sentAudio = \(attachments \|\| \[\]\)\.filter\(a => a\.type === 'audio' && a\.uri\);/);
  assert.match(a, /if \(roomId && assistant && !existingMessageId && !text\?\.trim\(\) && sentAudio\.length && !sentMedia\.length && !sentEntries\.length\) \{/);
  assert.match(a, /messageStore\.add\(roomId, \{ id, clientMessageId: id, avatarColor, userId, displayName, originalText: '', role: 'user', isOwn: true, createdAt: now\(\), ephemeral, attachments: sentAudio \}\);/, 'the voice message shows at once');
  assert.match(a, /transcribeAudio\(sentAudio\[0\]\)\.then\(\n\s+\(heard\) => sendAssistantMessage\(\{ roomId, assistant, text: heard, userId, displayName, avatarColor, multiparty, onFinished, ephemeral, from, existingMessageId: id \}\),/, 'the assistant answers its words');
  assert.match(a, /tx\('assistant\.voice\.noSpeech', /, 'and says why when nothing can hear it');
  // The order matters: before the old check that dropped it.
  assert.ok(a.indexOf('const sentAudio') < a.indexOf("if (!roomId || !assistant || (!text?.trim() && !sentMedia.length && !sentEntries.length)) return null;"));
  ok('a voice message to an assistant: shown, transcribed, answered');
}

{
  const d = src('src/services/server/directory.js');
  assert.match(d, /if \(preview\) entry\.filesAwaiting = \{ source, files: b\.files \};\n\s+else await materialize\(source, ws, b\.files\);/, 'a preview opens before its files');
  assert.match(d, /export function fetchAwaitingFiles\(entryId\) \{/);
  assert.match(d, /onProgress: \(done, n, path\) => store\.dispatch\(patchArtifact\(\{ id: entryId, filesPending: \{ done: of - n \+ done, of, path \} \}\)\),/);
  assert.match(d, /store\.dispatch\(patchArtifact\(\{ id: entryId, filesPending: null, filesAwaiting: null \}\)\);/);
  assert.match(src('src/services/server/projectFiles.js'), /onProgress\?\.\(fetch\.indexOf\(f\) \+ 1, fetch\.length, f\.path\);/);
  const av = src('src/components/notebook/AppView.js');
  assert.match(av, /if \(awaiting\) \{\n\s+fetchAwaitingFiles\(artifact\.id\)\.then\(\(ok\) => \{/, 'fetched on Start');
  assert.match(av, /\$\{pending\.path \? `\\n\$\{String\(pending\.path\)\.split\('\/'\)\.pop\(\)\}` : ''\}/, 'the file coming now, under the count');
  ok('an app from search opens at once; its files come on Start, how far and which shown');
}

{
  const g = src('src/features/goals/autonomy.js');
  assert.match(g, /const LIST_WAIT = 6000;/);
  // Round 174: one still connecting is waited for (reachable), an offline one is not.
  assert.match(g, /if \(!(?:online\(id\)|\(await reachable\(id\)\))\) throw new Error\('offline'\);/, 'an offline host is not waited for');
  assert.match(g, /for \(const g of before\) if \(g\.instanceId === id\) out\.push\(g\);/, 'its goals as last seen');
  assert.match(g, /export const cachedGoals = \(key\) => last\.get\(key\) \|\| null;/);
  const s = src('src/screens/AutonomyScreen.js');
  assert.match(s, /const \[goals, setGoals\] = useState\(\(\) => cachedGoals\(serverId \|\| 'all'\)\);/);
  assert.match(s, /\{goals === null \? <AutonomySkeleton c=\{c\} \/> : \(<>/, 'skeletons, not a spinner');
  assert.doesNotMatch(s, /goals === null \? <ActivityIndicator/);
  ok('Autonomy: what was seen last at once; skeletons the first time; offline hosts not waited for');
}

{
  const ml = src('src/components/room/MessageList.js');
  assert.match(ml, /export const DAY_IDLE = 1600;/);
  assert.match(ml, /awake\.value = withSequence\(withTiming\(1, \{ duration: 120 \}\), withDelay\(DAY_IDLE, withTiming\(0, \{ duration: 260 \}\)\)\);/, 'a scroll wakes it; it fades 1.6 s after');
  assert.match(ml, /const awake = useSharedValue\(0\);/, 'hidden until a scroll');
  const sd = src('src/components/room/StickyDay.js');
  assert.match(sd, /opacity: shown\.value === confirmed\.value \? \(awake \? awake\.value : 1\) : 0,/);
  assert.match(sd, /\? 1 - \(awake \? awake\.value : 1\) : 1/, 'asleep, the day in the list shows');
  const pb = src('src/components/room/ParticipantBar.js');
  assert.doesNotMatch(pb, /youDot/, 'no dot cut by your circle');
  ok('the day badge shows while scrolling, gone 1.6 s after; no clipped dot on your circle');
}

{
  const sh = src('scripts/build-rust-core.sh');
  assert.match(sh, /read -r -a ABIS <<< "\$\{VEXY_ABIS:-arm64-v8a\}"/, 'the app\'s ABI by default');
  assert.match(sh, /removing \$\(basename "\$d"\) \(not built now\)/);
  assert.deepEqual(json('app.json').expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-build-properties')[1].android.buildArchs, ['arm64-v8a'], 'what the app is built for');
  const gr = src('modules/vexyline-core/android/build.gradle');
  assert.match(gr, /def wantedAbis = \(findProperty\('reactNativeArchitectures'\) \?: ''\)\.toString\(\)\.split\(','\)\*\.trim\(\)\.findAll \{ it \}/);
  assert.match(gr, /ndk \{ abiFilters\(\*rustAbis\) \}/);
  assert.match(src('modules/vexyline-core/android/src/main/cpp/CMakeLists.txt'), /target_link_options\(vexyline_core_jni PRIVATE "-Wl,-z,max-page-size=16384" "-Wl,--gc-sections" "-Wl,-s"\)/);
  const cfg = src('app.config.js');
  assert.match(cfg, /const GRADLE_JVM = '-Xmx4096m -XX:MaxMetaspaceSize=1024m -Dfile\.encoding=UTF-8';/);
  assert.match(cfg, /return withGradleMemory\(withOrgCertificates\(withLargeHeap\(out\)\)\);/);
  ok('Android packaging: the Rust core for the app\'s ABIs, 16 KB pages, Gradle given 4 GB');
}

{
  for (const l of LANGS) {
    for (const [ns, key] of [['assistant', 'voice.noSpeech'], ['notebook', 'app.filesFailed']]) {
      assert.ok(at(json(`src/i18n/locales/${l}/${ns}.json`), key), `${l}: ${ns}.${key}`);
    }
    assert.match(at(json(`src/i18n/locales/${l}/notebook.json`), 'app.filesFailed'), new RegExp(at(json(`src/i18n/locales/${l}/notebook.json`), 'app.start').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${l}: names the Start button as it is called`);
  }
  ok('the new texts in all 11 languages');
}
