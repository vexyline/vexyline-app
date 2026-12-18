/**
 * Round 35 G1: Bevy games — the page that loads a game's .wasm from its
 * project, the static checks of the Rust project, and the template (whose
 * Rust was type-checked against Bevy 0.16.1 when it was written; round 36: Bevy 0.20, vexy.net).
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);
const { bevyShell, bevyPaths, checkBevy, scaffoldBevyFiles } = await import('../../src/services/apps/bevy.js');
const { buildAppHtml } = await import('../../src/services/apps/buildApp.js');
const { checkApp } = await import('../../src/services/apps/inspect.js');
const { templateFiles } = await import('../../src/services/apps/templates.js');

{
  const files = scaffoldBevyFiles('Cube Hop');
  const m = JSON.parse(files['app.json']);
  assert.equal(m.engine, 'bevy'); assert.equal(m.crate, 'cube_hop'); assert.equal(m.bevy, '0.20');
  assert.match(files['Cargo.toml'], /bevy = \{ version = "0\.20"/);
  assert.match(files['src/main.rs'], /canvas: Some\("#bevy"\.into\(\)\)/);
  assert.match(files['src/main.rs'], /mod vexy;/);
  assert(files['src/vexy.rs'].includes('pub fn net_join') && files['src/vexy.rs'].includes('#[derive(Message'));
  assert.match(files['Cargo.toml'], /edition = "2024"/); assert.match(files['Cargo.toml'], /"default_app"/);
  assert.match(files['src/scene.rs'], /shadow_maps_enabled/);
  // Modular from the first file (round 38 W5): main.rs only wires plugins.
  for (const f of ['src/constants.rs', 'src/scene.rs', 'src/player.rs', 'src/hud.rs']) assert(files[f], f);
  assert.match(files['src/main.rs'], /PlayerPlugin/);
  assert(files['src/main.rs'].split('\n').length < 40, 'main.rs stays small');
  assert.deepEqual(checkBevy(files, m), [], 'the template checks clean');
  assert.deepEqual(checkApp(files).problems, []);
  assert.equal(checkApp(files).outline.kind, 'bevy');
  assert.deepEqual(Object.keys(templateFiles('bevy', 'X')).sort(), Object.keys(files).sort());
  ok('the Bevy template: one pinned version (app.json = Cargo.toml), the "#bevy" canvas, the bridge module — checks clean');
}

{
  const bad = {
    'app.json': JSON.stringify({ engine: 'bevy', bevy: '0.15', crate: 'g' }),
    'Cargo.toml': '[package]\nname = "g"\n[dependencies]\nbevy = { version = "*", default-features = false, features = ["bevy_ui"] }\n',
    'src/main.rs': 'use bevy::prelude::*;\nfn main(){ App::new().add_plugins(DefaultPlugins).run(); std::thread::spawn(||{}); }',
  };
  const p = checkBevy(bad, JSON.parse(bad['app.json'])).join('\n');
  assert.match(p, /pin ONE version/); assert.match(p, /app\.json says bevy 0\.15/); assert.match(p, /webgl2/);
  assert.match(p, /"#bevy"/); assert.match(p, /std::fs \/ threads/);
  const old = checkBevy({ ...scaffoldBevyFiles('G'), 'src/main.rs': scaffoldBevyFiles('G')['src/main.rs'] + '\nfn x(mut w: EventWriter<E>) {}\n// shadows_enabled: true\ncommands.spawn(SceneRoot(h));' }, { bevy: '0.20' }).join('\n');
  assert.match(old, /MessageWriter/); assert.match(old, /shadow_maps_enabled/); assert.match(old, /WorldAssetRoot/);
  assert.match(checkBevy({ 'app.json': '{}' }, {}).join('\n'), /Cargo\.toml is missing[\s\S]*src\/main\.rs is missing/);
  ok('a broken Bevy project: unpinned / mismatched version, no webgl2, no canvas, threads — each named');
}

{
  const files = scaffoldBevyFiles('Cube Hop');
  const r = buildAppHtml(files);
  assert.equal(r.engine, 'bevy');
  assert.equal(r.screen, 'edge');
  assert.deepEqual(r.problems, [], 'no "missing entry module" for a Rust project');
  assert.match(r.html, /<canvas id="bevy"/);
  assert.match(r.html, /"game":"\.\.\/game\/game\.js"/);
  assert.match(r.html, /"wasm":"\.\.\/game\/game_bg\.wasm"/);
  assert.match(r.html, /module_or_path/);
  assert.match(r.html, /WebGL2/);
  assert.deepEqual(bevyPaths({ game: '../../etc/x.js', wasm: 'out/g.wasm' }), { game: 'game/game.js', wasm: 'out/g.wasm' }, 'never outside the project');
  assert(!bevyShell({ title: '<script>x' }).includes('<script>x'), 'the title is escaped');
  ok('the Bevy page: canvas #bevy, the game and .wasm read from the project (one folder up), a loading bar, WebGL2 checked');
}

{
  // vexy.net: playing together through a host room (round 36 G3).
  const { createAppNet, hostRooms, appSlug, eventScript } = await import('../../src/services/apps/appNet.js');
  const sent = []; const pushed = []; let listener = null;
  const conn = { request: async (t, d) => { sent.push([t, d]); if (t === 'app.join') return { key: `${d.room}|${d.app}|main`, me: { id: 'a1', device: 'd1', name: 'Ann' }, peers: [{ id: 'a2', device: 'd2', name: 'Bo' }] }; return {}; } };
  const rooms = [{ id: 'local', title: 'Mine' }, { id: 'sync_r1', title: 'Game night', serverId: 's1', sync: { instanceId: 'h1', roomId: 'r1' } }];
  let picked = null;
  const net = createAppNet({
    app: () => ({ id: 'x', title: 'Cube Hop!', roomId: 'local' }), rooms: () => rooms,
    connection: () => conn, account: () => ({ accountId: 'a1', handle: 'ann', displayName: 'Ann', url: 'https://host.example:8443' }),
    onEvent: (l) => { listener = l; return () => { listener = null; }; },
    emit: (s) => pushed.push(s), pickRoom: async (choices) => { picked = choices.map(c => c.id); return 'sync_r1'; }, remember: () => {},
  });
  assert.deepEqual(hostRooms(rooms).map(r => r.id), ['sync_r1'], 'only rooms on a host can be shared');
  assert.equal(appSlug('Cube Hop!'), 'cube-hop');
  const st = await net.join();
  assert.deepEqual(picked, ['sync_r1'], 'a local-only app asks which host room');
  assert.deepEqual(sent[0], ['app.join', { room: 'r1', app: 'cube-hop', channel: '' }]);
  assert.equal(st.peers.length, 1); assert.equal(st.room.title, 'Game night');
  listener('h1', { op: 'event', t: 'app.msg', d: { key: 'r1|cube-hop|main', from: { id: 'a2', device: 'd2' }, data: { x: 1 } } });
  listener('h1', { op: 'event', t: 'app.msg', d: { key: 'other', data: 1 } });
  listener('h1', { op: 'event', t: 'app.presence', d: { key: 'r1|cube-hop|main', peer: { id: 'a3', device: 'd3' }, joined: true } });
  assert.equal(pushed.length, 2, 'only this channel reaches the page');
  assert.match(pushed[0], /__vexyEvent\("net\.message"/); assert.equal(net.peers().length, 2);
  await net.send({ x: 2 }, 'a2');
  assert.deepEqual(sent.at(-1), ['app.send', { key: 'r1|cube-hop|main', data: { x: 2 }, to: 'a2' }]);
  await assert.rejects(net.send('x'.repeat(17000)), /KB/);
  assert.deepEqual(await net.user(), { id: 'a1', handle: 'ann', name: 'Ann', host: 'host.example:8443' });
  await net.leave();
  assert.equal(sent.at(-1)[0], 'app.leave'); assert.equal(listener, null);
  assert(!eventScript('net.message', { t: '</script>' }).includes('</script>'), 'event data is escaped');
  ok('vexy.net: a host room (picked once), only its channel reaches the page, send ≤ 16 KB, peers tracked, leave unsubscribes; vexy.user');
}

console.log('\nALL BEVY TESTS PASSED');
