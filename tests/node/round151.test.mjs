/**
 * Round 151 — the long run goes on (18 Dec): a call between two browsers on a real host (Chrome's fake
 * camera and microphone). Ivo calls #general, Mia sees "In call · 1" and joins: both peer connections
 * connected; unmuted, audio flows both ways; Ivo's camera reaches Mia; his screen too, beside the
 * camera, as its own tile (round 139's two slots — checked for real on the web). What it showed:
 *  - his camera tile ALSO carried the screen's mark (both tiles said "screen");
 *  - "Switch camera" on a computer with one camera, doing nothing.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const c = src('src/screens/room/CallScreen.js');
  assert.match(c, /return tilePeople\.some\(x => isScreenKey\(x\.key\) && ownerOf\(x\.key\) === key\) \? \{ \.\.\.p, screen: false \} : p;/, 'the camera tile of someone whose screen has its own tile');
  assert.match(c, /if \(media\.cam\) listCameras\(\)\.then\(\(cams\) => \{ if \(live\) setCamCount\(cams\.length\); \}\)/);
  assert.match(c, /\{media\.cam && camCount !== 0 && camCount !== 1 && <CtlBtn icon="refresh-cw"/, 'switch camera only with another camera (unknown: shown, as before)');
  const { splitScreens, isScreenKey, ownerOf } = await import('../../src/services/calls/callLayout.js');
  const tiles = splitScreens([{ key: 'a:d', cam: true, screen: true }], new Set(['a:d']));
  assert.deepEqual(tiles.map(x => [x.key, x.cam, x.screen]), [['a:d', true, false], ['a:d#screen', false, true]]);
  assert.ok(tiles.some(x => isScreenKey(x.key) && ownerOf(x.key) === 'a:d'));
  ok('a camera and a screen: the camera tile is just the person, the screen tile says screen; no "Switch camera" with one camera');
}
