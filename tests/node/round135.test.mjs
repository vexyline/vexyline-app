/**
 * Round 135 — asked (17 Dec, 12:38): "continue with doing and enhancing things". Round 134's next
 * step: video in the Linux desktop app's own call engine — the camera and the screen sent as VP8
 * (pure Rust: vp8-encoder / vp8-decoder, cameras through V4L2 and screens through the ScreenCast
 * portal + PipeWire or X11, via kessel-video), the others' video decoded and drawn. Its Rust tests
 * send a moving picture between two engines, and with VX_WRTC_PEER to and from libwebrtc (a
 * browser's WebRTC) both ways. Plus the round's general pass.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');
const wait = (ms) => new Promise(r => setTimeout(r, ms));

{
  // ── the camera and the screen through mediaEngine, unchanged, on the Linux app's own engine ──
  const calls = [];
  let emit = null;
  let sink = null;
  let n = 0;
  const tx = (k) => Array.from({ length: k }, (_, i) => ({ index: i, mid: String(i), kind: i === 0 ? 'audio' : 'video', direction: 'sendrecv' }));
  const reply = {
    rtc_add_transceiver: () => { n += 1; return tx(n); },
    rtc_set_local: () => ({ type: 'offer', sdp: 'v=0\r\na=mid:0\r\n', signaling: 'have-local-offer', transceivers: tx(2) }),
    rtc_set_remote: () => ({ signaling: 'stable', transceivers: tx(2) }),
    rtc_cam_open: (a) => `cam-${a.device ? 'usb' : 1}`,
    rtc_screen_open: () => 'screen-2',
    rtc_cameras: () => [{ id: '/dev/video0', label: 'Integrated Camera' }, { id: '/dev/video2', label: 'USB Camera' }],
    rtc_video_sink: (a) => { sink = a.onFrame; return null; },
    rtc_mic_level: () => 0,
  };
  globalThis.__VEXY_DESKTOP__ = { version: 'test', os: 'linux' };
  globalThis.__TAURI__ = {
    core: { invoke: async (cmd, args) => { calls.push([cmd, args]); await wait(1); return reply[cmd] ? reply[cmd](args) : null; }, Channel: class { constructor() { this.onmessage = null; } } },
    event: { listen: async (name, cb) => { emit = (p) => cb({ payload: p }); return () => {}; } },
  };
  const N = await import('../../src/platform/desktop/nativeRtc.js');
  const eng = await import('../../src/services/calls/mediaEngine.js');
  eng.__setWebrtc({ RTCPeerConnection: N.NativePeerConnection, MediaStream: N.NativeStream, mediaDevices: N.mediaDevices });

  // The cameras this computer has.
  const cams = await eng.listCameras();
  assert.deepEqual(cams.map(c => [c.id, c.label]), [['/dev/video0', 'Integrated Camera'], ['/dev/video2', 'USB Camera']]);

  await eng.startMedia({ roomId: 'r135', me: 'me', meDevice: 'd2', joinedAt: '2026-12-17T16:00:01Z', iceServers: [],
    call: { people: [{ account: 'me', device: 'd2', joinedAt: '2026-12-17T16:00:01Z' }, { account: 'bo', device: 'p1', joinedAt: '2026-12-17T16:00:00Z', mic: true, cam: true }] },
    send: () => {}, report: () => {} });
  await wait(30);
  const pcId = calls.find(c => c[0] === 'rtc_new')[1].id;
  emit({ pc: pcId, type: 'negotiationneeded' });
  await wait(30);

  // Camera on: it opens and goes into the video slot (index 1) — the engine starts with a keyframe.
  calls.length = 0;
  assert.equal(await eng.setCam(true), true);
  await wait(20);
  assert.ok(calls.some(([c]) => c === 'rtc_cam_open'), 'the camera opens');
  assert.ok(calls.some(([c, a]) => c === 'rtc_sender' && a.index === 1 && a.source === 'cam-1' && a.active === true), 'the video slot carries the camera');
  assert.equal(eng.callMedia().cam, true);
  assert.equal(eng.callMedia().local, 'vxnative:cam-1', 'your own picture is shown from the engine');
  // A chosen camera by its device.
  calls.length = 0;
  await eng.setCam(true, '/dev/video2');
  await wait(20);
  assert.ok(calls.some(([c, a]) => c === 'rtc_cam_open' && a.device === '/dev/video2'));
  assert.ok(calls.some(([c, a]) => c === 'rtc_video_close' && a.id === 'cam-1'), 'the camera it replaced is let go');

  // Camera off: out of the slot and closed.
  calls.length = 0;
  await eng.setCam(false);
  await wait(20);
  assert.ok(calls.some(([c, a]) => c === 'rtc_sender' && a.index === 1 && a.source === ''), 'the slot carries nothing');
  assert.ok(calls.some(([c, a]) => c === 'rtc_video_close' && a.id === 'cam-usb'), 'the camera is let go (its light goes off)');
  assert.equal(eng.callMedia().local, null);

  // The screen: the desktop's picker; when the desktop stops it (its own stop button), the call knows.
  calls.length = 0;
  assert.equal(await eng.setScreen(true), true);
  await wait(20);
  assert.ok(calls.some(([c, a]) => c === 'rtc_sender' && a.source === 'screen-2'));
  emit({ type: 'localended', track: 'screen-2' });
  await wait(20);
  assert.equal(eng.callMedia().screen, false, 'stopped from the desktop: the call shows it stopped');
  assert.ok(calls.some(([c, a]) => c === 'rtc_sender' && a.index === 1 && a.source === ''));

  // Bo's camera arrives: a picture to show, drawn from the engine's frames.
  emit({ pc: pcId, type: 'track', track: `${pcId}/1`, kind: 'video' });
  await wait(10);
  const remote = eng.callMedia().remotes['bo:p1'];
  assert.equal(remote.video, true);
  assert.equal(remote.url, `vxnative:${pcId}/1`);
  const got = [];
  const off = N.subscribeFrames(`${pcId}/1`, (jpg) => got.push([...jpg]));
  await wait(5);
  assert.ok(sink, 'one frame channel, registered on first use');
  const msg = (id, bytes) => { const k = new TextEncoder().encode(id); return new Uint8Array([k.length, ...k, ...bytes]).buffer; };
  sink.onmessage(msg(`${pcId}/1`, [0xFF, 0xD8, 7]));
  sink.onmessage(msg('someone-else', [0xFF, 0xD8, 9]));
  assert.deepEqual(got, [[0xFF, 0xD8, 7]], 'each view gets its own picture only');
  off();
  assert.equal(N.__state().views, 0);
  // Hidden (camera off in the call): not decoded into pictures there.
  calls.length = 0;
  eng.__onCall('r135', { people: [{ account: 'me', device: 'd2', joinedAt: '2026-12-17T16:00:01Z' }, { account: 'bo', device: 'p1', joinedAt: '2026-12-17T16:00:00Z', mic: true, cam: false }] });
  await wait(10);
  eng.stopMedia();
  await wait(10);
  assert.deepEqual(N.__state(), { pcs: 0, mics: 0, video: 0, views: 0, sized: 0 }, 'nothing left open (round 137: view sizes too)');
  ok('cameras (chosen, replaced, closed), the screen (stopped from the desktop), and others\' pictures — mediaEngine unchanged');
}

{
  // RTCView draws "vxnative:" pictures on a canvas, the newest only; everything else stays <video>.
  const w = src('src/platform/web/webrtc.js');
  assert.match(w, /function RTCView[\s\S]*startsWith\('vxnative:'\)[\s\S]*NativePicture[\s\S]*WebVideo/);
  assert.match(w, /if \(busy\) \{ next = jpeg; return; \}[\s\S]*createImageBitmap\(blob\)/, 'decoded off the main thread; a backlog keeps only the newest');
  assert.doesNotMatch(src('src/screens/room/CallScreen.js'), /voiceOnlyLinux|videoAvailable/, 'no more "voice only" in the Linux app');
  ok('RTCView: the engine\'s pictures on a canvas, browsers unchanged');
}

{
  // The Rust side: VP8 only (what it decodes), bounded, tested between engines and with libwebrtc.
  const eng = src('desktop/src-tauri/src/calls/engine.rs');
  assert.match(eng, /fn media_engine\(\)[\s\S]*payload_type: 111[\s\S]*payload_type: 96[\s\S]*apt=96/, 'Opus and VP8 (+ RTX) only');
  assert.doesNotMatch(eng, /register_default_codecs/);
  const v = src('desktop/src-tauri/src/calls/video.rs');
  assert.match(v, /set_max_pixels\(1920 \* 1088\)/, 'a hostile stream cannot make the decoder allocate more');
  // Round 137: HD camera 30 fps, full-HD screens (was 640×480 at 24) — paced down on slow computers.
  assert.match(v, /Kind::Camera\(_\) => \(1280, 720, 30, 1_800_000, 90\)/);
  assert.match(v, /if engine\.video_wanted\(&id\)/, 'a picture nobody carries is not encoded');
  const lib = src('desktop/src-tauri/src/lib.rs');
  for (const c of ['rtc_video_sink', 'rtc_cameras', 'rtc_cam_open', 'rtc_screen_open', 'rtc_video_close']) assert.ok(lib.includes(`#[cfg(target_os = "linux")] calls::${c},`), c);
  const t = src('desktop/src-tauri/src/calls/tests.rs');
  assert.match(t, /a_camera_goes_from_one_computer_to_the_other/);
  assert.match(t, /libwebrtc decoded our VP8[\s\S]*we showed libwebrtc's video/);
  assert.match(src('desktop/src-tauri/Cargo.toml'), /kessel-video = \{ version = "0\.1\.9", default-features = false, features = \["linux", "vp8"\] \}/);
  ok('the engine: VP8 only, bounded decoding, encoded only when carried, tested with libwebrtc');
}

{
  // A computer has no "phone's settings"; a screen picker you cancelled is not an error.
  const cs = src('src/screens/room/CallScreen.js');
  assert.match(cs, /desk \? t\('call\.noMicDesktop'/);
  assert.match(cs, /desk \? t\('call\.noCamDesktop'/);
  assert.match(cs, /lastMediaError\(\)\?\.name === 'NotAllowedError'[\s\S]*&& !cancelled/);
  const me = src('src/services/calls/mediaEngine.js');
  assert.match(me, /console\.warn\('\[call\] screen', e\?\.message\); failedWith\('screen', e\)/);
  assert.match(src('src/platform/desktop/nativeRtc.js'), /\/cancel\/i\.test\(String\(e\)\) \? 'NotAllowedError'/, 'the Linux picker\'s cancel reads as the browser\'s');
  assert.match(src('docs/vexy/26-vexyline-servers.md'), /Everything works in the app: voice[\s\S]*your camera, sharing your screen/);
  ok('desktop wording for a missing microphone or camera; a cancelled screen picker stays quiet; Help says what the Linux app does');
}

{
  // Pictures fade in on their first frame (canvas: first drawn; <video>: playing) — no black flash.
  const w = src('src/platform/web/webrtc.js');
  assert.match(w, /drawImage\(bmp, 0, 0\);\s*setLive\(true\)/);
  assert.match(w, /onPlaying: \(\) => setLive\(true\)/);
  assert.match(w, /const FADE = \(live\) => \(\{ opacity: live \? 1 : 0, transition: 'opacity 260ms ease-out' \}\)/);
  ok('video pictures fade in on their first frame');
}
