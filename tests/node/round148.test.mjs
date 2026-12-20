/**
 * Round 148 — the long run goes on (18 Dec): two people on a real host in two browsers (Ivo makes a
 * server, invites Mia by link, they talk in #general — it works both ways). What the run showed: on a
 * computer every people room opened with the microphone, and typing needed a tap on "T" first. A
 * keyboard and a mouse now open rooms ready to type; phones (and a phone's browser) stay voice first.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const { typesFirst } = await import('../../src/features/room/useRoomComposer.js');
  const win = (fine) => ({ matchMedia: (q) => ({ matches: fine && q === '(pointer: fine) and (hover: hover)' }) });
  assert.equal(typesFirst('web', win(true)), true, 'a computer (the web app, the desktop app)');
  assert.equal(typesFirst('web', win(false)), false, 'a phone\'s browser: voice first');
  assert.equal(typesFirst('android', win(true)), false, 'phones: voice first');
  assert.equal(typesFirst('ios', null), false);
  assert.equal(typesFirst('web', { matchMedia: () => { throw new Error('x'); } }), false);
  assert.equal(typesFirst('web', {}), false);
  assert.match(src('src/features/room/useRoomComposer.js'), /useState\(\(\) => \(isAssistantRoom \|\| typesFirst\(\) \? 'text' : 'voice'\)\)/);
  ok('rooms open ready to type on a computer; voice first on phones');
}
