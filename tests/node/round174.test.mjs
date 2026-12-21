/**
 * Round 174 — "on desktop … skeletons on autonomy still not present": a host still CONNECTING (the app
 * had just started) was skipped like an offline one, and with nothing seen before, the page went straight
 * to "No goals yet". Now a connecting host is waited for (6 s at most, the skeletons showing meanwhile);
 * offline, stopped or signed out are not; and the page asks again when a host comes online.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

const A = await import('../../src/features/goals/autonomy.js');
// A host whose status the test sets, telling its listeners like the real one.
function fakeHost(first) {
  let status = first;
  const ears = new Set();
  return {
    status: () => ({ status }),
    onChange: (l) => { ears.add(l); return () => ears.delete(l); },
    set: (s) => { status = s; for (const l of [...ears]) l(); },
    listening: () => ears.size,
  };
}

{
  const h = fakeHost('online');
  assert.equal(await A.reachable('h', 1000, h), true, 'online: at once');
  for (const s of ['offline', 'stopped', 'signedOut']) assert.equal(await A.reachable('h', 1000, fakeHost(s)), false, `${s}: not waited for`);

  const c = fakeHost('connecting');
  const t0 = Date.now();
  const p = A.reachable('h', 2000, c);
  setTimeout(() => c.set('online'), 120);
  assert.equal(await p, true, 'connecting, then online: waited for');
  assert.ok(Date.now() - t0 < 1000, 'as soon as it is online, not after the whole wait');
  assert.equal(c.listening(), 0, 'and it stops listening');

  const d = fakeHost('idle');
  const p2 = A.reachable('h', 2000, d);
  setTimeout(() => d.set('offline'), 80);
  assert.equal(await p2, false, 'connecting, then offline: given up at once');

  const slow = fakeHost('connecting');
  const t1 = Date.now();
  assert.equal(await A.reachable('h', 150, slow), false, 'never online: false after the wait');
  assert.ok(Date.now() - t1 >= 140);
  assert.equal(slow.listening(), 0);
  ok('a connecting host is waited for (until online, offline, or the wait is over); an offline one is not');
}

{
  const g = src('src/features/goals/autonomy.js');
  assert.match(g, /const GONE = new Set\(\['offline', 'stopped', 'signedOut'\]\);/);
  assert.match(g, /const r = await reachable\(server\.instanceId\)\n\s+\? await connectionOf/);
  assert.match(g, /if \(!\(await reachable\(id\)\)\) throw new Error\('offline'\);/);
  const s = src('src/screens/AutonomyScreen.js');
  assert.match(s, /const onlineHosts = \(store\) => \(store\?\.getState\(\)\.instances\?\.list \|\| \[\]\)\.map\(h => h\.id\)\.filter\(id => statusOf\(id\)\?\.status === 'online'\)\.sort\(\)\.join\(','\);/);
  assert.match(s, /return onStatusChange\(\(\) => \{\n\s+const now = onlineHosts\(store\);\n\s+if \(now !== was\) \{ was = now; load\(\); \}/, 'asked again when a host comes online');
  ok('Autonomy waits for hosts still connecting, and asks again when one comes online');
}
