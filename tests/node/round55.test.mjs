/**
 * Round 55: pictures between the Library and projects (stems, captions paired, streamed ZIPs);
 * assistants posting to other rooms they are in — drafts, never without the person.
 */
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';

const ok = (m) => console.log('  ✓', m);

{
  const { ZipWriter, crc32, handleReader } = await import('../../src/utils/zipStream.js');
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  const parts = [];
  const z = new ZipWriter({ write: (b) => parts.push(Uint8Array.from(b)) });
  const big = new Uint8Array(500000).map((_, i) => (i * 7) % 256);
  let off = 0;
  const handle = { readBytes: (n) => { const b = big.subarray(off, off + n); off += b.length; return b; } };
  await z.addStream(z.unique('Saya/smile.jpg'), handleReader(handle, big.length, 65536));
  await z.addText(z.unique('Saya/smile.txt'), 'gentle smile, window light — ñ');
  await z.addText(z.unique('Saya/smile.txt'), 'second');
  await z.addText('manifest.json', JSON.stringify({ included: 1 }));
  const r = z.finish();
  const total = parts.reduce((n, p) => n + p.length, 0);
  const zip = new Uint8Array(total); let o = 0; for (const p of parts) { zip.set(p, o); o += p.length; }
  assert.equal(r.bytes, total);
  const files = unzipSync(zip);
  assert.deepEqual(Object.keys(files).sort(), ['Saya/smile-2.txt', 'Saya/smile.jpg', 'Saya/smile.txt', 'manifest.json']);
  assert.ok(Buffer.from(files['Saya/smile.jpg']).equals(Buffer.from(big)), 'the picture byte for byte');
  assert.equal(strFromU8(files['Saya/smile.txt']), 'gentle smile, window light — ñ');
  ok('a ZIP written in pieces opens with a standard unzip: originals byte for byte, captions in UTF-8');
}

{
  const { stemOf, stemsFor, pairCaptions } = await import('../../src/services/media/imageTransfer.js');
  assert.equal(stemOf('Olivia · Bedroom Portrait 01 — Gentle Smile'), 'Olivia_Bedroom_Portrait_01_Gentle_Smile');
  assert.equal(stemOf('café.png'), 'cafe');
  assert.equal(stemOf('', 'img_1'), 'img_1');
  assert.deepEqual(stemsFor([{ title: 'a' }, { title: 'a' }, { title: 'A', fileStem: 'b' }], new Set(['b'])), ['a', 'a-2', 'b-2']);
  assert.deepEqual(pairCaptions(['images/a.jpg', 'images/a.txt', 'images/b.png', 'notes.txt', 'c.webp']), [
    { path: 'images/a.jpg', captionPath: 'images/a.txt' },
    { path: 'images/b.png', captionPath: null },
    { path: 'c.webp', captionPath: null },
  ]);
  ok('pictures get unique file stems; a <stem>.txt next to a picture is its caption');
}

{
  const { roomsOfAssistant, resolveRoom, composePost, draftDetail, postingOf } = await import('../../src/features/rooms/roomPosts.js');
  const rooms = [
    { id: 'r1', title: 'Pilot', assistantId: 'a1' },
    { id: 'r2', title: 'Team', assistantIds: ['a2', 'a1'] },
    { id: 'r3', title: 'Private', assistantId: 'a2' },
    { id: 'r4', title: 'team', assistantIds: ['a1'] },
  ];
  const mine = roomsOfAssistant('a1', rooms, 'r1');
  assert.deepEqual(mine.map(r => r.id), ['r2', 'r4'], 'only rooms it is in, not this one');
  assert.match(resolveRoom('Team', mine).error, /Several rooms are called "Team": r2, r4/);
  assert.equal(resolveRoom('r4', mine).room.id, 'r4');
  assert.match(resolveRoom('Private', mine).error, /^ROOM_UNRESOLVED: you are not in a room "Private"/, 'a room it is not in cannot be posted to');
  const post = composePost({ postId: 'post_1', from: { id: 'r1', title: 'Pilot' }, to: mine[0], assistant: { id: 'a1', name: 'Vex' }, text: 'Batch 2 is ready', entries: [{ id: 'img1', type: 'image', uri: 'file:///x.jpg' }, { id: 'doc1', type: 'document', title: 'Notes' }], links: ['https://example.com/a', 'javascript:alert(1)'] });
  assert.equal(post.originalText, 'Batch 2 is ready\nhttps://example.com/a', 'only web links');
  assert.deepEqual(post.attachments.map(a => a.type), ['image', 'artifact']);
  assert.deepEqual(post.postedFrom, { roomId: 'r1', title: 'Pilot', postId: 'post_1' });
  assert.match(draftDetail({ to: mine[0], text: 'hi', entries: [{ id: 'doc1', title: 'Notes' }], links: [] }), /^To: Team\n\nhi\n\nAttachments: Notes$/);
  assert.deepEqual([postingOf({}), postingOf({ roomPosting: 'off' }), postingOf({ roomPosting: 'yolo' })], ['ask', 'off', 'ask']);
  ok('posts go only to rooms the assistant is in; drafts show destination, text and attachments; default is "ask"');
}

{
  const { selectGroups, resolveGroupNames } = await import('../../src/services/context/intent.js');
  assert.ok(selectGroups('post this summary to the Team room').has('rooms'));
  assert.ok(!selectGroups('what is the weather').has('rooms'));
  assert.ok(resolveGroupNames(['post_to_room']).includes('rooms'));
  assert.ok(resolveGroupNames(['export_images_zip']).includes('images'));
  ok('the posting and picture tools load when asked for');
}

{
  const s = await import('../../src/store/slices/roomsSlice.js');
  let st = s.default(undefined, { type: '@@init' });
  st = s.default(st, s.logRoomPost({ id: 'p1', status: 'pending', text: 'x' }));
  st = s.default(st, s.logRoomPost({ id: 'p1', status: 'sent', decidedBy: 'you' }));
  assert.deepEqual(st.posts, [{ id: 'p1', status: 'sent', text: 'x', decidedBy: 'you' }]);
  ok('every post is logged, its status updated in place');
}
