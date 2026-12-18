/**
 * Round 52: share links — which host publishes and how long, within the
 * host's plan; image references checked before anything is generated; the
 * bubble's time never splits across lines.
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);

{
  const { linkDurations, linkHostsOf, LINK_DAYS } = await import('../../src/services/server/directory.js');
  const free = linkDurations({ shareMaxDays: 7, shareForever: false });
  assert.deepEqual(free.filter(d => d.ok).map(d => d.days), [1, 7]);
  assert.equal(free.find(d => d.days === 0).ok, false, '"until turned off" is a premium here');
  assert.ok(linkDurations({ shareMaxDays: 0, shareForever: true }).every(d => d.ok), 'pro / your own host: everything');
  assert.equal(linkDurations(null).length, LINK_DAYS.length);
  assert.ok(linkDurations(null).every(d => d.ok), 'limits not known yet: the host decides');
  ok('link lengths follow the host plan (locked ones shown, not hidden)');

  const state = {
    instances: { list: [{ id: 'home', notebookSync: true }, { id: 'cloud', notebookSync: true, mode: 'hosted' }, { id: 'old', notebookSync: false }] },
    contacts: { servers: [{ id: 'sv1', instanceId: 'cloud' }] },
  };
  assert.deepEqual(linkHostsOf({ id: 'a' }, state, () => true), ['home', 'cloud', 'old'], 'yours: every host, the ones keeping your Library first');
  assert.deepEqual(linkHostsOf({ id: 'b', serverId: 'sv1' }, state), ['cloud'], "a server's: its host only");
  assert.deepEqual(linkHostsOf(null, state), []);
  ok('you pick the publishing host; on a server it is chosen for you');
}

{
  const { referenceProblems } = await import('../../src/services/context/injectors/images.js');
  const all = [{ id: 'f1', type: 'finding', title: 'Olivia notes' }];
  const bad = referenceProblems(['f1', 'nope'], { assistant: {} }, all);
  assert.match(bad[0], /f1 is a finding entry .*not a photo/);
  assert.match(bad[1], /nope was not found/);
  ok('a finding id is refused as a reference, by name, before generating');
}

{
  const { footTrail } = await import('../../src/components/room/bubble/BubbleFoot.js');
  const trail = footTrail({ createdAt: new Date().toISOString(), active: { original: true }, editedAt: '2026-01-01' });
  assert.ok(!trail.includes(' '), 'no ordinary space: the time and its marks stay on one line');
  ok("the bubble's time never splits across two lines");
}
