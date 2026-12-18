/**
 * Round 89 — written as SPECIFICATIONS:
 * - "make sure that files don't disappear all of the sudden from library … yesterday some artifacts were
 *   just disappearing": entries are deleted on the host only when the person deleted them; many leaving
 *   at once by themselves are kept and brought back; what was deleted can be restored (Recently deleted).
 * - "the bevy app still doesn't want to open on web" (game.js — not found): the page cannot read the
 *   project's files from its sandbox, so the app hands it game.js and the .wasm.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');

{
  // SPEC: what reaches the host when entries leave this device.
  const { removals } = await import('../../src/services/server/notebookSync.js');
  const ids = (n, p = 'e') => Array.from({ length: n }, (_, i) => `${p}${i}`);
  // Deleted on purpose — however many — are deleted on the host.
  assert.deepEqual(removals(ids(40), new Set(ids(40)), () => true, 100), { send: ids(40), hold: [] });
  // One or two leaving by themselves (a cancelled draft, a preview) go too.
  assert.deepEqual(removals(['a', 'b'], new Set(), () => true, 50), { send: ['a', 'b'], hold: [] });
  // More at once that nobody deleted: held — kept on the host, brought back.
  const r = removals(ids(5), new Set(['e0']), () => true, 50);
  assert.deepEqual(r.send, ['e0']);
  assert.deepEqual(r.hold, ['e1', 'e2', 'e3', 'e4']);
  // The whole Library emptied at once by itself: held, even when small.
  assert.deepEqual(removals(['x', 'y', 'z'], new Set(), () => true, 3), { send: [], hold: ['x', 'y', 'z'] });
  // …but deleting everything on purpose is the person's call.
  assert.deepEqual(removals(['x', 'y', 'z'], new Set(['x', 'y', 'z']), () => true, 3).hold, []);
  // Entries the host never had are nobody's business there.
  assert.deepEqual(removals(ids(9), new Set(), () => false, 9), { send: [], hold: [] });
  ok('only entries the person deleted leave the host in numbers; the rest are held and come back');
}

{
  // SPEC: deleting in the Library marks the entries as meant BEFORE they leave the store.
  const d = src('src/features/notebook/deleteArtifacts.js');
  assert.ok(d.indexOf('meantToRemove(ids)') > 0 && d.indexOf('meantToRemove(ids)') < d.indexOf('dispatch(removeArtifacts(ids))'));
  const s = src('src/services/server/notebookSync.js');
  assert.match(s, /followEntries\(0\)/, 'held entries are read again from the host');
  ok('the Library marks what the person deletes; held entries are pulled back from the host');
}

{
  // Round 96 (the person's change): "remove Recently deleted … make delete complete, forever, from
  // everywhere" — no Recently deleted on a host's sheet.
  const s = src('src/screens/settings/ServersScreen.js');
  assert.doesNotMatch(s, /function DeletedSheet|servers\.deleted\.title/);
  ok('no Recently deleted: deleting is forever');
}

{
  // SPEC: a Bevy game on the web asks the app for its files and starts from them; a missing file says
  // to build first (the page never fetches the project's addresses from its sandbox).
  const { bevyShell } = await import('../../src/services/apps/bevy.js');
  const web = bevyShell({ fromParent: true });
  assert.match(web, /"parent":true/);
  assert.match(web, /vexyBevyWant/);
  assert.match(web, /vexyBevyFiles/);
  assert.match(bevyShell({}), /"parent":false/, 'phones still read ../game/ next to the page');
  const page = src('src/services/apps/appPage.js');
  assert.match(page, /fromParent: true/);
  assert.match(page, /gameFiles/);
  const view = src('src/components/notebook/AppView.js');
  assert.match(view, /vexyBevyWant/);
  assert.match(view, /postMessage\?\.\(\{ vexyBevyFiles: f \}\)/);
  ok('the web hands a Bevy game its game.js and .wasm');
}

{
  // SPEC: the two files come from the project (bytes → text / ArrayBuffer); a missing one is named.
  const { bevyFilesOf } = await import('../../src/services/apps/appPage.js');
  const store = { 'game/game.js': new TextEncoder().encode('export default 1'), 'game/game_bg.wasm': new Uint8Array([0, 97, 115, 109]) };
  class F { constructor(dir, p) { this.p = p; } async bytes() { if (!store[this.p]) throw new Error('nope'); return store[this.p]; } }
  const got = await bevyFilesOf('dir', { game: 'game/game.js', wasm: 'game/game_bg.wasm' }, F);
  assert.equal(got.game, 'export default 1');
  assert.ok(got.wasm instanceof ArrayBuffer);
  assert.equal(got.wasm.byteLength, 4);
  delete store['game/game_bg.wasm'];
  assert.deepEqual(await bevyFilesOf('dir', { game: 'game/game.js', wasm: 'game/game_bg.wasm' }, F), { missing: 'game/game_bg.wasm' });
  ok('game.js and the .wasm read from the project, or which one is missing');
}

{
  // SPEC: entries this host keeps that are missing on this device (another tab or an older copy of the
  // app saved over the Library) are found — and read again from the host when it says hello.
  const { absentHere } = await import('../../src/services/server/notebookSync.js');
  const book = { 'h1|a': { v: 1 }, 'h1|b': { v: 2 }, 'h1|folder:f': { v: 1 }, 'h1|ws:w': { v: 1 }, 'h2|c': { v: 1 } };
  assert.deepEqual(absentHere('h1', book, [{ id: 'a' }]), ['b']);
  assert.deepEqual(absentHere('h1', book, [{ id: 'a' }, { id: 'b' }]), []);
  assert.deepEqual(absentHere('h2', book, []), ['c']);
  const s = src('src/services/server/notebookSync.js');
  assert.match(s, /absentHere\(inst\)\.length\) replay = true/);
  // A delete made offline is remembered and sent when the host is back; a replay does not revive it.
  assert.match(s, /book\.del = \{ \.\.\.\(book\.del \|\| \{\}\), \[k\]: 1 \}/);
  assert.match(s, /sendPendingDeletes\(inst\)/);
  assert.match(s, /if \(book\.del\?\.\[key\(inst, e\.d\.entry\.id\)\] && !e\.d\.entry\.deletedAt\) return;/);
  ok('missing entries come back from the host; offline deletes wait for it instead of being lost');
}
