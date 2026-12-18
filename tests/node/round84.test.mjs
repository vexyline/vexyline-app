/**
 * Round 84 — written as SPECIFICATIONS (asked for): what a person must see, checked through the
 * modules' behaviour where it is pure.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');

{
  // SPEC: Room info shows what was shared, a tab per kind: pictures and videos, files, voice messages
  // and audio, links — newest first, each item leading back to its message.
  const { groupMedia, linksIn, hostOf, MEDIA_TABS } = await import('../../src/features/room/roomShared.js');
  assert.deepEqual(MEDIA_TABS, ['media', 'files', 'voice', 'links']);
  const rows = [
    { id: 'm3', createdAt: '2026-12-01T10:00:00Z', displayName: 'Ana', text: 'see https://example.com/a. and https://example.com/a', attachments: [] },
    { id: 'm2', createdAt: '2026-11-30T10:00:00Z', displayName: 'Ivo', text: '', attachments: [
      { type: 'image', uri: 'file:///p.jpg' }, { type: 'video', uri: 'file:///v.mp4' }, { type: 'audio', voiceNote: true, uri: 'file:///n.m4a' },
      { type: 'audio', title: 'Set.mp3', uri: 'file:///s.mp3' }, { type: 'file', name: 'plan.pdf' }] },
    { id: 'm1', createdAt: '2026-11-29T10:00:00Z', text: '', attachments: [{ type: 'artifact', artifactId: 'e-pic' }, { type: 'artifact', artifactId: 'e-doc' }, { type: 'artifact', artifactId: 'e-pic' }] },
  ];
  const entries = { 'e-pic': { id: 'e-pic', type: 'image', uri: 'file:///lib.jpg', title: 'Logo' }, 'e-doc': { id: 'e-doc', type: 'document', title: 'Brief' } };
  const g = groupMedia(rows, (id) => entries[id] || null);
  assert.deepEqual(g.media.map(x => x.kind), ['image', 'video', 'image'], 'a Library picture sent in the room is media too, once');
  assert.deepEqual(g.voice.map(x => x.kind), ['voice', 'audio']);
  assert.deepEqual(g.files.map(x => x.a.name || x.a.title), ['plan.pdf', 'Brief']);
  assert.deepEqual(g.links.map(x => x.url), ['https://example.com/a'], 'each address once, without the full stop');
  assert.equal(g.media[0].messageId, 'm2');
  assert.deepEqual(linksIn('no links'), []);
  assert.equal(hostOf('https://www.vexyline.com/x'), 'vexyline.com');
  assert.match(src('src/components/room/sheets/RoomInfoSheet.js'), /<RoomMediaSection roomId=\{room\.id\}/);
  ok('shared media, files, voice and links in Room info');
}

{
  // SPEC: a 3D model (and any entry that is data — a quiz, an app) opens as itself, never as its JSON
  // text; only text is read in pages.
  const s = src('src/screens/notebook/ArtifactScreen.js');
  const line = s.split('\n').find(l => l.startsWith('export const isPageable')).replace('export ', '');
  // eslint-disable-next-line no-new-func
  const isPageable = new Function(`${line}; return isPageable;`)();
  for (const l of ['prose', 'words', 'document', 'report']) assert.equal(isPageable(l), true, l);
  for (const l of ['model3d', 'quiz', 'app', 'audio', 'image', 'video']) assert.equal(isPageable(l), false, l);
  assert.match(s, /const fullText = pageable && /);
  ok('3D models are never cut into text');
}

{
  // SPEC: on the web, holding the mic keeps the text box focused (the phone's keyboard stays up).
  const hook = src('src/hooks/useNoFocusSteal.js');
  assert.match(hook, /addEventListener\('mousedown', keep\)/);
  assert.match(hook, /addEventListener\('touchstart', keep, \{ passive: false \}\)/);
  assert.match(src('src/components/chat/VoiceNoteBar.js'), /ref=\{micRef\}/);
  assert.match(src('src/components/chat/ChatInput.js'), /const btnRef = useNoFocusSteal\(\)/);
  ok('the mic does not take the keyboard away');
}

{
  // SPEC: choosing who can reach you shows at once; the host is told after, and a refusal puts it back.
  const { setReach, reachOf } = await import('../../src/services/server/peopleSync.js');
  const p = setReach('nowhere', { calls: 'contacts' });
  assert.equal(reachOf('nowhere').calls, 'contacts', 'shown before any answer');
  await assert.rejects(p, 'no host: refused');
  ok('who can reach me answers at once');
}

{
  // SPEC: the player bar leaving on the web never fades through white.
  assert.match(src('src/components/audio/DockedPlayerBar.js'), /reduceMotion \|\| Platform\.OS === 'web' \? undefined : FadeOut/);
  ok('no white flash when the player bar goes');
}
