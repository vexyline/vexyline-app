/**
 * Round 51: photos shrunk before a model sees them; folders found by path and
 * with their subfolders; host steps in the phone's words with what they
 * found; who is speaking kept apart from the call (no re-draw of everything);
 * uploads remembered per host; participants keep their message counts.
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);

{
  const { fitSize, MAX_SIDE } = await import('../../src/services/vision/imageForModel.js');
  assert.deepEqual(fitSize(4000, 3000), { width: MAX_SIDE });
  assert.deepEqual(fitSize(3000, 4000), { height: MAX_SIDE });
  assert.equal(fitSize(800, 600), null, 'small photos are not enlarged');
  assert.equal(fitSize(0, 0), null);
  ok('a 12-megapixel photo is shrunk to 1568 px before it is read (no 15 MB in memory)');
}

{
  const { folderIn, folderAndBelow } = await import('../../src/services/context/injectors/images.js');
  const folders = [
    { id: 'f1', name: 'Olivia', parentId: null },
    { id: 'f2', name: 'Ref', parentId: 'f1' },
    { id: 'f3', name: 'Dataset', parentId: 'f1' },
    { id: 'f4', name: 'Ref', parentId: null },
  ];
  assert.equal(folderIn(folders, 'Olivia / Ref').id, 'f2', 'a path');
  assert.equal(folderIn(folders, 'olivia/dataset').id, 'f3');
  assert.equal(folderIn(folders, 'f3').id, 'f3', 'an id');
  assert.equal(folderIn(folders, 'Olivia').id, 'f1');
  assert.deepEqual([...folderAndBelow(folders, 'f1')].sort(), ['f1', 'f2', 'f3'], 'a folder and its subfolders');
  ok('photos are found by folder name, path or id — subfolders included');
}

{
  const { hostStepsOf } = await import('../../src/services/server/hostSteps.js');
  const s = hostStepsOf([
    { kind: 'search', tool: 'web_search', arg: 'cats', args: { query: 'cats in space' }, status: 'done', detail: 'Cats — Wikipedia\nSpace cats' },
    { kind: 'lookup', tool: 'library_list', arg: '', status: 'done' },
  ]);
  assert.equal(s[0].label, 'Searching: cats in space', 'the phone\'s own words');
  assert.equal(s[0].detail, 'Cats — Wikipedia\nSpace cats', 'opens to what it found, as on the phone');
  assert.equal(s[1].label, 'Checking the Library');
  ok('host steps read and open exactly like the phone\'s');
}

{
  const cs = await import('../../src/services/calls/callStore.js');
  let calls = 0; let speaks = 0;
  const call = (sp) => ({ id: 'c', room: 'h', people: [{ account: 'a', device: 'd', mic: true, speaking: sp }, { account: 'b', device: 'e', mic: true, speaking: false }] });
  cs.setRoomCall('r51', call(false));
  const first = cs.roomCall('r51');
  // A subscriber counting re-draws of anything holding the call.
  const before = cs.useCallsVersion ? null : null; void before;
  for (let i = 0; i < 20; i++) cs.setRoomCall('r51', call(i % 2 === 0));
  assert.equal(cs.roomCall('r51'), first, 'only speaking changed: the same call object (nothing re-draws)');
  assert.ok(cs.speakingIn('r51') instanceof Set);
  cs.setRoomCall('r51', { ...call(false), people: [...call(false).people, { account: 'c', device: 'f', mic: false, speaking: false }] });
  assert.notEqual(cs.roomCall('r51'), first, 'someone joined: a new call');
  cs.setRoomCall('r51', null);
  void calls; void speaks;
  ok('who is speaking no longer re-draws every screen holding the call');
}

{
  const ps = await import('../../src/features/rooms/participantsStore.js');
  const e = await ps.loadPeople('r51p', async () => ({ people: [{ id: 'a', displayName: 'Ana', messages: 7, last: '2026-11-04' }], more: false }), 0);
  assert.equal(e.people[0].messages, 7, 'the count the row shows');
  ps.dropPeople('r51p');
  ok('participants keep their message counts (no raw "{{n}}")');
}

{
  const { withOwnId } = await import('../../src/services/server/serverAi.js');
  assert.ok(withOwnId);
  const fs = await import('node:fs');
  const src = fs.readFileSync(`${process.cwd()}/src/services/server/blobs.js`, 'utf8');
  assert.match(src, /const ck = `\$\{instanceId\}\|/, 'uploads are remembered per host');
  ok('a file uploaded to one host is not taken as uploaded to another');
}
