/**
 * Round 58: settings search (local, any language + English, typos, synonyms);
 * room cards show voice / photos / documents; storage counts every folder;
 * the sheet waits for the keyboard; About reads the installed app.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const { searchSettings, normalize, editDistance } = await import('../../src/features/settings/settingsSearch.js');
  const { SETTINGS_INDEX } = await import('../../src/generated/settingsIndex.js');
  assert.ok(SETTINGS_INDEX.length > 50, 'every page and row is indexed');
  const top = (q, o) => searchSettings(q, SETTINGS_INDEX, o)[0]?.entry;
  assert.equal(top('dark mode').title[1], 'Theme', 'a synonym finds the theme');
  assert.equal(top('notifcations').title[1], 'Notifications', 'one typo is forgiven');
  assert.match(top('api key').title[1], /Providers/);
  assert.equal(top('members', { scope: 'server' }).route, 'ServerPeople', 'inside a server: its settings');
  assert.ok(!searchSettings('members', SETTINGS_INDEX, { scope: 'app' }).some(r => r.entry.scope === 'server'), 'a server\'s settings stay out of the app\'s');
  assert.deepEqual(searchSettings('zzqxv', SETTINGS_INDEX), []);
  // The app's language first, English as well.
  const es = (k, en) => ({ 'settings.theme.label': 'Tema' }[k] || en);
  assert.equal(top('tema', { t: es }).title[1], 'Theme');
  assert.equal(top('theme', { t: es }).title[1], 'Theme', 'English still works in another language');
  assert.equal(normalize('Notificación'), 'notificacion');
  assert.equal(editDistance('lenguage', 'language'), 1);
  ok('settings search: synonyms, typos, accents, the app\'s language and English, scoped to the server');
}

{
  const { previewFrom, mediaOf } = await import('../../src/features/rooms/previewKind.js');
  assert.equal(mediaOf({ attachments: [{ type: 'artifact', voiceNote: true }] }).kind, 'voice');
  assert.equal(mediaOf({ attachments: [{ type: 'artifact', name: 'song.mp3' }] }).kind, 'audio', 'an attached audio file is not a voice message');
  assert.equal(mediaOf({ audio: { uri: 'file://tts.wav' } }).kind, null, 'a reply read aloud is not media');
  assert.deepEqual(mediaOf({ attachments: [{ type: 'image' }, { type: 'image' }] }), { kind: 'image', count: 2 });
  assert.equal(mediaOf({ artifactIds: ['a1'] }).kind, 'doc');
  assert.equal(previewFrom({ id: 'm', originalText: '', attachments: [{ type: 'image' }] }).media, 'image', 'a photo alone is a preview');
  assert.equal(previewFrom({ id: 'm', originalText: '  ' }), null);
  const q = src('src/db/messages.js');
  assert.match(q, /OR attachments IS NOT NULL/, 'the last message may be a voice message or photos');
  ok('room cards show a voice message, photos or a document as the last message');
}

{
  const { BUCKETS } = await import('../../src/services/storage/usage.js');
  const dirs = BUCKETS.flatMap(b => b.dirs || []);
  for (const d of ['pictures', 'drafts', 'apps', 'synced', 'blob-cache']) assert.ok(dirs.includes(d), `${d} is counted`);
  ok('Data and storage counts every folder the app writes');
}

{
  const sheet = src('src/components/ui/BottomSheet.js');
  assert.match(sheet, /Keyboard\.isVisible\(\)[\s\S]{0,700}Keyboard\.dismiss\(\)/, 'a sheet closes the keyboard before it opens');
  const mic = src('src/hooks/useMicPermission.js');
  assert.match(mic, /PermissionsAndroid\.check/, 'the mic permission is checked before it is asked (no keyboard flicker)');
  const about = src('src/screens/settings/AboutScreen.js');
  assert.match(about, /nativeApplicationVersion/);
  assert.match(about, /MIGRATIONS\.length/);
  const pkg = JSON.parse(src('package.json'));
  assert.ok(pkg.dependencies['expo-application'], 'About reads the installed app');
  assert.match(pkg.scripts['eas-build-post-install'], /build-info/);
  ok('sheets wait for the keyboard; the mic is not re-asked; About shows the real build');
}
