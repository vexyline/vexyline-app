/** Round 65: project address names and live connections from the app; the web build's files, transfers, microphone and notifications. */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const root = process.cwd();
const src = (p) => fs.readFileSync(`${root}/${p}`, 'utf8');

{
  const P = await import('../../src/services/server/projects.js');
  assert.equal(P.handleProblem('lobby'), null);
  assert.equal(P.handleProblem('my-shop-2'), null);
  assert.equal(P.handleProblem('ab'), 'length');
  assert.equal(P.handleProblem('a'.repeat(41)), 'length');
  for (const bad of ['-shop', 'shop-', 'my--shop', 'my shop', 'tienda_1']) assert.equal(P.handleProblem(bad), 'chars', bad);
  const sheet = src('src/components/projects/ProjectSheet.js');
  assert.match(sheet, /P\.setProject\(instanceId, p\.id, \{ websockets: on \}\)/, 'the live-connections switch');
  assert.match(sheet, /P\.setProject\(instanceId, p\.id, \{ slug:/, 'the address name');
  ok('projects: the address name follows the host\'s rules; the sheet changes it and turns live connections on and off');
}

{
  const caps = await import('../../src/platform/capabilities.js');
  const web = caps.capabilitiesOf('web');
  assert.equal(web.voiceNotes, true, 'voice messages on the web (the browser\'s microphone)');
  assert.equal(web.largeFiles, true, 'files of any size kept (IndexedDB)');
  assert.equal(web.pushNotifications, false);
  assert.match(src('src/screens/room/RoomScreen.js'), /can\('voiceNotes'\)/);
  const shims = JSON.parse(src('src/platform/web/shims.json'));
  assert.equal(shims['expo-notifications'], 'notifications.js');
  assert.ok(fs.existsSync(`${root}/public/vxfs-sw.js`), 'the service worker that serves files by URL');
  ok('the web: voice messages and large files on, push off; notifications shimmed; the file service worker ships');
}

{
  // Uploads and downloads with fetch, on the web file store.
  const L = await import('../../src/platform/web/file-system-legacy.js');
  const { File, Paths } = await import('../../src/platform/web/file-system.js');
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => {
    calls.push({ url, o });
    if (String(url).startsWith('data:')) return realFetch(url);
    if (o.method === 'POST') return new Response(JSON.stringify({ hash: 'h1', size: o.body.length }), { status: 201, headers: { 'content-type': 'application/json' } });
    return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { 'content-type': 'image/png' } });
  };
  try {
    const dest = new File(Paths.cache, 'blobs', 'x.png').uri;
    const d = await L.downloadAsync('https://host.test/v1/blobs/h1', dest, { headers: { Authorization: 'Bearer t' } });
    assert.equal(d.status, 200);
    assert.equal(d.mimeType, 'image/png');
    assert.deepEqual(Array.from(new File(dest).bytesSync()), [1, 2, 3, 4]);
    assert.equal(calls[0].o.headers.Authorization, 'Bearer t', 'the token goes with the request');
    const u = await L.uploadAsync('https://host.test/v1/blobs', dest, { httpMethod: 'POST', headers: { Authorization: 'Bearer t' } });
    assert.equal(u.status, 201);
    assert.equal(JSON.parse(u.body).size, 4);
    // A picture the browser's picker hands over as a data: URL uploads too.
    const picked = await L.bytesOf('data:application/octet-stream;base64,AAEC');
    assert.deepEqual(Array.from(picked), [0, 1, 2]);
    await assert.rejects(L.bytesOf('file:///document/none.bin'));
  } finally { globalThis.fetch = realFetch; }
  ok('web transfers: download to a file and upload a file with the token, picked data: URLs too');
}

{
  const { resample } = await import('../../src/platform/web/audio-api.js');
  assert.deepEqual(Array.from(resample(new Float32Array([0, 1, 2, 3, 4, 5]), 2)), [0, 2, 4]);
  assert.equal(resample(new Float32Array(48000), 3).length, 16000, '48 kHz → 16 kHz');
  assert.equal(resample(new Float32Array([0.5]), 1)[0], 0.5);
  ok('the browser microphone: samples resampled to the rate the voice note asks for');
}

{
  // Notifications in the browser: permission, one per room (the newest replaces), a click opens the room.
  const shown = [];
  class FakeNotification {
    static permission = 'granted';
    static async requestPermission() { return 'granted'; }
    constructor(title, o) { this.title = title; this.o = o; this.closed = false; shown.push(this); }
    close() { this.closed = true; }
  }
  globalThis.Notification = FakeNotification;
  globalThis.window = globalThis.window || { focus() {} };
  const N = await import('../../src/platform/web/notifications.js');
  assert.equal((await N.getPermissionsAsync()).granted, true);
  const opened = [];
  const sub = N.addNotificationResponseReceivedListener(r => opened.push(r.notification.request.content.data.roomId));
  await N.scheduleNotificationAsync({ identifier: 'room:r1', content: { title: 'Ana — #general', body: 'hola', data: { roomId: 'r1' } } });
  await N.scheduleNotificationAsync({ identifier: 'room:r1', content: { title: 'Ana — #general', body: 'otra vez', data: { roomId: 'r1' } } });
  assert.equal(shown.length, 2);
  assert.equal(shown[0].closed, true, 'the newest replaces the last of the room');
  assert.equal(shown[1].o.tag, 'room:r1');
  shown[1].onclick();
  assert.deepEqual(opened, ['r1']);
  sub.remove();
  await assert.rejects(N.getExpoPushTokenAsync());
  FakeNotification.permission = 'default';
  await assert.rejects(N.scheduleNotificationAsync({ content: { title: 'x' } }));
  delete globalThis.Notification;
  ok('web notifications: one per room, a click opens it, no push token');
}
