/**
 * Round 44: grouped host steps, the entity bar's sections when arranging,
 * what a push problem means.
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { hostStepsOf } = await import('../../src/services/server/hostSteps.js');
const { sectioned, sectionOf } = await import('../../src/features/rooms/entitySections.js');
const { pushProblemText } = await import('../../src/services/notify/hostNotify.js');

{
  const s = hostStepsOf([{ kind: 'load', tool: 'machine_put', arg: 'cat-25.jpg', status: 'done', count: 25 }, { kind: 'run', tool: 'machine_run', arg: 'zip -r a.zip .', status: 'done' }]);
  assert.equal(s.length, 2);
  assert.equal(s[0].label, 'Copied 25 files to the machine', 'many of the same: one step with a count');
  assert.equal(s[1].label, 'Running on your machine: zip -r a.zip .');
  assert.match(hostStepsOf([{ tool: 'mcp_x__y', count: 3, status: 'done' }])[0].label, /3 times/);
  ok('repeated host steps fold into one, with a count');
}

{
  const items = [{ id: 's1', type: 'server' }, { id: 'p1', type: 'person' }, { id: 'a1', type: 'assistant' }, { id: 'p2', type: 'person' }, { id: 'a2', type: 'assistant' }];
  const { list, meta, sections } = sectioned(items);
  assert.deepEqual(list.map(x => x.id), ['a1', 'a2', 'p1', 'p2', 's1'], 'assistants · people · servers, each in its own order');
  assert.equal(sections, 3);
  assert.deepEqual(meta.p2.slice(0, 2), [2, 3], 'a person moves only among people');
  assert.ok(meta.s1[2] > meta.p1[2], 'a divider before each later section');
  assert.equal(sectionOf({ type: 'server' }), 2);
  ok('arranging the entity bar keeps assistants, people and servers apart');
}

{
  assert.match(pushProblemText('InvalidCredentials'), /FCM/);
  assert.match(pushProblemText('Default FirebaseApp is not initialized'), /Firebase/);
  assert.match(pushProblemText('denied'), /Notifications are off/);
  assert.equal(pushProblemText(null), null);
  ok('a push problem says what to do about it');
}
