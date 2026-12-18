/**
 * Round 46: the sending mark (spinner → tick, the yellow cloud only when it
 * did not get there), reference pictures for image generation, who wrote in a
 * room when the host is not reachable (you included).
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { markOf } = await import('../../src/features/room/syncMark.js');
const { editParts, MAX_REFERENCES } = await import('../../src/services/llm/imageGen.js');
const { peopleFromMessages } = await import('../../src/features/rooms/roomPeople.js');

{
  assert.equal(markOf(null, {}, { age: 500 }), 'sending', 'just written: a spinner, not a cloud');
  assert.equal(markOf('sending', {}, { age: 60000 }), 'sending', 'on its way');
  assert.equal(markOf(null, {}, { age: 9000 }), 'unsynced', 'did not get there: the yellow cloud');
  assert.equal(markOf('sending', {}, { down: true }), 'unsynced', 'the host is not reachable: the cloud');
  assert.equal(markOf(7, { a: 7 }), 'read');
  assert.equal(markOf(7, { a: 3 }), 'sent');
  ok('your message: a spinner while it goes, the cloud only when it did not get there');
}

{
  const parts = editParts({ model: 'gpt-image-1', prompt: 'Make it night', size: '1024x1024', refs: [{ uri: 'file:///a.png' }, { uri: 'file:///b.jpg', mime: 'image/jpeg' }] });
  const imgs = parts.filter(([k]) => k === 'image[]');
  assert.equal(imgs.length, 2, 'several reference pictures');
  assert.equal(imgs[0][1].type, 'image/png');
  assert.equal(imgs[1][1].type, 'image/jpeg');
  assert.deepEqual(parts.find(([k]) => k === 'model'), ['model', 'gpt-image-1']);
  const many = editParts({ model: 'gpt-image-1', prompt: 'x', refs: Array.from({ length: 20 }, (_, i) => ({ uri: `file:///${i}.png` })) });
  assert.equal(many.filter(([k]) => k === 'image[]').length, MAX_REFERENCES);
  const dalle = editParts({ model: 'dall-e-2', prompt: 'x', refs: [{ uri: 'file:///a.png' }, { uri: 'file:///b.png' }] });
  assert.equal(dalle.filter(([k]) => k === 'image').length, 1, 'DALL·E 2 takes one');
  ok('image generation from one or several reference pictures');
}

{
  const msgs = [
    { role: 'user', isOwn: true, createdAt: '2026-10-31T10:00:00Z' },
    { role: 'user', userId: 'b', displayName: 'Bo', createdAt: '2026-10-31T11:00:00Z' },
    { role: 'assistant', assistantId: 'x', createdAt: '2026-10-31T12:00:00Z' },
    { role: 'user', isOwn: true, createdAt: '2026-10-31T09:00:00Z' },
  ];
  const p = peopleFromMessages(msgs, { accountId: 'me', displayName: 'Me', handle: 'me' });
  assert.deepEqual(p.map(x => x.id), ['b', 'me']);
  assert.equal(p[1].messages, 2);
  assert.equal(p[1].displayName, 'Me', 'you, by your account');
  ok('room info lists who wrote — you included — even with the host away');
}
