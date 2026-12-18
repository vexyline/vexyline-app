/**
 * Round 45: invite people into your rooms, read marks, calls (who is in
 * them, a 1:1 room for a call), a turn handed to the host from the same
 * step, the host's steps in the app's words (need_tools, a call).
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { invitablePeople } = await import('../../src/features/rooms/invitePeople.js');
const { readState, peopleIn, amIn, setRoomCall, roomCall, setRead, readsOf } = await import('../../src/services/calls/callStore.js');
const { lastRoomWith } = await import('../../src/services/calls/callRooms.js');
const { turnStateOf, isTurnState } = await import('../../src/services/agent/turnState.js');
const { hostStepsOf } = await import('../../src/services/server/hostSteps.js');
const { ROUTE_ROLES } = await import('../../src/features/servers/roleRoutes.js');

{
  const lists = [
    ['Studio', [{ id: 'me', handle: 'me' }, { id: 'a', handle: 'ana', displayName: 'Ana' }, { id: 'b', handle: 'bo' }]],
    ['Book club', [{ id: 'a', handle: 'ana', displayName: 'Ana' }, { id: 'c', displayName: 'Cy' }]],
  ];
  const p = invitablePeople(lists, 'me', ['c']);
  assert.deepEqual(p.map(x => x.id), ['b', 'a', 'c'].sort((x, y) => ({ b: '@bo', a: 'Ana', c: 'Cy' }[x]).localeCompare({ b: '@bo', a: 'Ana', c: 'Cy' }[y])));
  assert.equal(p.find(x => x.id === 'a').via.join(', '), 'Studio, Book club', 'one row per person, with every server you share');
  assert.equal(p.find(x => x.id === 'c').inRoom, true);
  assert.ok(!p.some(x => x.id === 'me'), 'not yourself');
  assert.deepEqual(invitablePeople(lists, 'me', [], 'an').map(x => x.id), ['a']);
  ok('invite people you share a server with into your room');
}

{
  assert.equal(readState(null, {}), 'unsynced', 'not on the host yet');
  assert.equal(readState(-1, {}), 'sent', 'synced before seqs were kept');
  assert.equal(readState(5, { a: 4 }), 'sent');
  assert.equal(readState(5, { a: 4, b: 5 }), 'read');
  assert.equal(readState(5, { me: 9 }, 'me'), 'sent', 'your own reading does not count');
  setRead('r1', 'a', 3); setRead('r1', 'a', 2);
  assert.equal(readsOf('r1').a, 3, 'read marks never go backwards');
  ok('your messages: not synced → sent → read');
}

{
  const call = { id: 'c', people: [{ account: 'me', device: 'd1', mic: false, cam: false }, { account: 'a', device: 'd2', speaking: true }] };
  assert.equal(peopleIn(call).length, 2);
  assert.equal(amIn(call, 'me'), true); assert.equal(amIn(call, 'x'), false);
  assert.deepEqual(peopleIn(null), []);
  setRoomCall('r1', call); assert.equal(roomCall('r1').id, 'c');
  setRoomCall('r1', null); assert.equal(roomCall('r1'), null);
  ok('a room\'s call: who is in it, kept per room');
}

{
  const rooms = [
    { id: 'old', sync: { instanceId: 'h' }, guestIds: ['a'], updatedAt: '2026-10-01' },
    { id: 'new', sync: { instanceId: 'h' }, guestOf: 'a', updatedAt: '2026-10-20' },
    { id: 'group', sync: { instanceId: 'h' }, guestIds: ['a', 'b'], updatedAt: '2026-10-28' },
    { id: 'server', sync: { instanceId: 'h', serverId: 's' }, guestOf: 'a', updatedAt: '2026-10-29' },
    { id: 'other', sync: { instanceId: 'h2' }, guestOf: 'a', updatedAt: '2026-10-29' },
  ];
  assert.equal(lastRoomWith(rooms, 'a', 'h').id, 'new', 'the newest room that is just you two, on that host');
  assert.equal(lastRoomWith(rooms, 'z', 'h'), null, 'none: a new room is made');
  ok('calling a person uses your last 1:1 room with them');
}

{
  const s = turnStateOf({ messageId: 'm1', replyId: 'r1', steps: [
    { kind: 'search', label: 'Searching the web: zip', status: 'done' },
    { kind: 'note', label: 'Now the files.' },
    { kind: 'step', label: 'Running a command', status: 'running' },
  ] });
  assert.equal(s.v, 1); assert.equal(s.message, 'm1');
  assert.deepEqual(s.steps[1], { kind: 'note', text: 'Now the files.' });
  assert.deepEqual(s.interrupted, { name: 'Running a command' }, 'a step cut off is not run again blindly');
  assert.ok(isTurnState(s)); assert.equal(turnStateOf({}), null);
  // The host shows those steps as they were.
  const shown = hostStepsOf(s.steps);
  assert.equal(shown[0].label, 'Searching the web: zip');
  assert.deepEqual(shown[1], { kind: 'note', label: 'Now the files.' });
  ok('a turn handed to the host carries its steps: it goes on from there');
}

{
  const steps = hostStepsOf([{ kind: 'load', tool: 'need_tools', arg: 'web', status: 'done' }, { kind: 'notify', tool: 'call_people', arg: 'Done', status: 'done' }]);
  assert.equal(steps[0].label, 'Loading web', 'the phone\'s own words for loading tools');
  assert.equal(steps[1].label, 'Called you');
  assert.ok(!ROUTE_ROLES.includes('machine'));
  ok('host steps in the app\'s words: loading tools, a call');
}
