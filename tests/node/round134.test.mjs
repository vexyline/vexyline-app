/**
 * Round 134 — asked (17 Dec, 06:26–06:30): "how can calls have no fix inside the app — make them work
 * inside the app" (the Linux desktop app: WebKitGTK as distributions build it has no WebRTC). The
 * app now has its own call engine there (desktop/src-tauri/src/calls, Rust: webrtc-rs, ALSA, Opus,
 * WebRTC's echo cancelling / noise suppression / gain), and the web side's call engine drives it
 * through a stand-in for RTCPeerConnection (platform/desktop/nativeRtc.js). Its own Rust tests run
 * two engines over the network and, with VX_WRTC_PEER, against libwebrtc (a browser's WebRTC) both
 * ways. Plus the round's general pass.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');
const wait = (ms) => new Promise(r => setTimeout(r, ms));

{
  // ── the call engine, unchanged, on the Linux app's own WebRTC ──
  const calls = [];
  let emit = null;
  let n = 0;
  const reply = {
    rtc_new: () => null,
    rtc_add_transceiver: (a) => { n += 1; return Array.from({ length: n }, (_, i) => ({ index: i, mid: null, kind: i === 0 ? 'audio' : 'video', direction: i === 0 ? 'sendrecv' : 'recvonly' })); },
    rtc_set_local: () => ({ type: 'offer', sdp: 'v=0\r\nm=audio 9 x\r\na=mid:0\r\nm=video 9 x\r\na=mid:1\r\n', signaling: 'have-local-offer', transceivers: [{ index: 0, mid: '0', kind: 'audio', direction: 'sendrecv' }, { index: 1, mid: '1', kind: 'video', direction: 'recvonly' }] }),
    rtc_set_remote: (a) => ({ type: a.kind, sdp: '', signaling: 'stable', transceivers: [{ index: 0, mid: '0', kind: 'audio', direction: 'sendrecv' }, { index: 1, mid: '1', kind: 'video', direction: 'recvonly' }] }),
    rtc_mic_level: () => 0.3,
  };
  globalThis.__VEXY_DESKTOP__ = { version: 'test', os: 'linux' };
  globalThis.__TAURI__ = {
    core: { invoke: async (cmd, args) => { calls.push([cmd, args]); await wait(1); return reply[cmd] ? reply[cmd](args) : null; } },
    event: { listen: async (name, cb) => { assert.equal(name, 'vx-rtc'); emit = (p) => cb({ payload: p }); return () => {}; } },
  };
  const N = await import('../../src/platform/desktop/nativeRtc.js');
  assert.equal(N.nativeCallsAvailable(), true, 'the Linux app');
  const eng = await import('../../src/services/calls/mediaEngine.js');
  eng.__setWebrtc({ RTCPeerConnection: N.NativePeerConnection, MediaStream: N.NativeStream, mediaDevices: N.mediaDevices });
  assert.equal(eng.mediaAvailable(), true);
  // (round 135: video too — round135.test.mjs)

  const sent = [];
  // Someone was in the call before us: we offer (mediaEngine's rule).
  await eng.startMedia({ roomId: 'r134', me: 'me', meDevice: 'd2', joinedAt: '2026-12-17T10:00:01Z', iceServers: [{ urls: 'turn:t.example:3478', username: 'u', credential: 'c' }],
    call: { people: [{ account: 'me', device: 'd2', joinedAt: '2026-12-17T10:00:01Z' }, { account: 'ann', device: 'p1', joinedAt: '2026-12-17T10:00:00Z', mic: true }] },
    send: (to, dev, data) => sent.push({ to, dev, data }), report: () => {} });
  await wait(30);
  const cmds = () => calls.map(c => c[0]);
  // Round 139: the chosen microphone and speakers are told to the engine first.
  assert.deepEqual(cmds().slice(0, 2), ['rtc_audio_choose', 'rtc_new']);
  // Round 139: and a second video slot for a screen shared with the camera on.
  assert.deepEqual(calls.filter(c => c[0] === 'rtc_add_transceiver').map(c => c[1].kind), ['audio', 'video', 'video'], 'a connection with an audio slot, the camera\'s and the screen\'s');
  const newArgs = calls.find(c => c[0] === 'rtc_new')[1];
  assert.deepEqual(newArgs.iceServers[0], { urls: 'turn:t.example:3478', username: 'u', credential: 'c' }, 'the host\'s TURN goes to the engine');
  assert.equal(calls.find(c => c[0] === 'rtc_add_transceiver')[1].mic, false, 'joined muted: the slot holds no microphone');
  assert.ok(!cmds().includes('rtc_mic_open'), 'muted: no microphone opened');
  const pcId = newArgs.id;

  // The engine asks for negotiation → an offer goes to Ann through the host, with our candidates.
  emit({ pc: pcId, type: 'negotiationneeded' });
  await wait(40);
  assert.ok(cmds().includes('rtc_set_local'));
  const offer = sent.find(s => s.data.description);
  assert.equal(offer?.data.description.type, 'offer');
  assert.equal(offer.to, 'ann');
  emit({ pc: pcId, type: 'icecandidate', candidate: 'candidate:1 1 udp 2130706431 192.168.1.5 50000 typ host', sdpMLineIndex: 0 });
  await wait(5);
  const cand = sent.find(s => s.data.candidate);
  assert.equal(cand.data.candidate.sdpMid, '0', 'a candidate names the first m-line (browsers need a real mid)');

  // Her answer, then her candidate (the host relays them; callSignals hands them to mediaEngine).
  const { onCallSignal } = await import('../../src/services/calls/callSignals.js');
  const signal = async (data) => { onCallSignal('r134', { from: 'ann', fromDevice: 'p1', data }); await wait(15); };
  await signal({ description: { type: 'answer', sdp: 'v=0' } });
  await signal({ candidate: { candidate: 'candidate:2 1 udp 1 10.0.0.2 4000 typ host', sdpMid: '0', sdpMLineIndex: 0 } });
  await wait(30);

  // Her voice arrives: a track, heard while the call shows her microphone on.
  emit({ pc: pcId, type: 'track', track: `${pcId}/0`, kind: 'audio' });
  emit({ pc: pcId, type: 'connectionstate', state: 'connected' });
  await wait(10);
  assert.equal(eng.callMedia().remotes['ann:p1'].url, null, 'no picture: no video view for her');

  // Unmute: the microphone opens and goes into her slot; mute: out of it and closed.
  calls.length = 0;
  assert.equal(await eng.setMic(true), true);
  assert.ok(cmds().includes('rtc_mic_open'));
  assert.ok(calls.some(([c, a]) => c === 'rtc_sender' && a.index === 0 && a.mic === true && a.active === true), 'the slot holds the microphone');
  await wait(260);
  assert.ok(Math.abs(eng.__micLevel() - 0.3) < 0.01, 'the halo follows the microphone (getStats audioLevel)');
  calls.length = 0;
  await eng.setMic(false);
  await wait(20);
  assert.ok(calls.some(([c, a]) => c === 'rtc_sender' && a.mic === false), 'muted: out of the slot');
  assert.ok(cmds().includes('rtc_mic_close'), 'muted: the microphone is closed');
  assert.equal(eng.micLeaks(), 0);
  await wait(260);
  assert.equal(eng.__micLevel(), 0, 'muted: the halo is still');
  assert.equal(eng.micTrack(), null, 'live captions do not read a microphone no web audio can open');

  // Shown muted: her voice is switched off here (what you see is what you hear).
  calls.length = 0;
  eng.__onCall('r134', { people: [{ account: 'me', device: 'd2', joinedAt: '2026-12-17T10:00:01Z' }, { account: 'ann', device: 'p1', joinedAt: '2026-12-17T10:00:00Z', mic: false }] });
  await wait(10);
  assert.ok(calls.some(([c, a]) => c === 'rtc_remote_enabled' && a.track === `${pcId}/0` && a.on === false));

  // (Round 134 refused the camera here; round 135 opens it — round135.test.mjs.) Leaving closes the connection.
  calls.length = 0;
  eng.stopMedia();
  await wait(10);
  assert.ok(calls.some(([c, a]) => c === 'rtc_close' && a.id === pcId));
  assert.deepEqual(N.__state(), { pcs: 0, mics: 0, video: 0, views: 0, sized: 0 });   // (round 135: + cameras/screens, views; round 137: view sizes)
  assert.match(src('src/screens/room/CallScreen.js'), /halo=\{media\.mic\}[\s\S]*function MicHalo[\s\S]*useMicLevel\(\)[\s\S]*useNativeDriver: true/, 'the halo: its own store, native-driver animation');
  ok("mediaEngine runs unchanged on the Linux app's own engine: offer, candidates, mute = microphone closed, muted people not heard, leave; the mic halo breathes with the voice");
}

{
  // An offer that comes to us: the answer side binds the offered audio slot (bindSlots).
  const calls = [];
  let emit = null;
  globalThis.__TAURI__ = {
    core: { invoke: async (cmd, args) => { calls.push([cmd, args]); await wait(1);
      if (cmd === 'rtc_set_remote') return { signaling: 'have-remote-offer', transceivers: [{ index: 0, mid: '0', kind: 'audio', direction: 'recvonly' }, { index: 1, mid: '1', kind: 'video', direction: 'recvonly' }] };
      if (cmd === 'rtc_set_local') return { type: 'answer', sdp: 'v=0\r\na=mid:0\r\n', signaling: 'stable', transceivers: [{ index: 0, mid: '0', kind: 'audio', direction: 'sendrecv' }, { index: 1, mid: '1', kind: 'video', direction: 'recvonly' }] };
      if (cmd === 'rtc_direction') return [{ index: 0, mid: '0', kind: 'audio', direction: args.direction }, { index: 1, mid: '1', kind: 'video', direction: 'recvonly' }];
      return null; } },
    event: { listen: async (name, cb) => { emit = (p) => cb({ payload: p }); return () => {}; } },
  };
  void emit;
  const N = await import('../../src/platform/desktop/nativeRtc.js');
  const pc = new N.NativePeerConnection({ iceServers: [] });
  await pc.setRemoteDescription({ type: 'offer', sdp: 'v=0' });
  assert.equal(pc.signalingState, 'have-remote-offer');
  const audio = pc.getTransceivers().find(t => t.receiver?.track?.kind === 'audio');
  assert.ok(audio, 'the offered audio slot is there for bindSlots');
  audio.direction = 'sendrecv';
  const { mediaDevices } = N;
  const mic = (await mediaDevices.getUserMedia({ audio: true })).getAudioTracks()[0];
  await audio.sender.replaceTrack(mic);
  await pc.setLocalDescription();
  assert.equal(pc.localDescription.type, 'answer');
  assert.equal(pc.signalingState, 'stable');
  assert.ok(calls.some(([c, a]) => c === 'rtc_sender' && a.index === 0 && a.mic === true), 'the answer sends our microphone');
  mic.stop();
  pc.close();
  assert.ok(calls.some(([c]) => c === 'rtc_mic_close'));
  ok('answering an offer: the offered audio slot carries our microphone');
}

{
  // The Rust side: Linux only, every command registered, inputs bounded, tests present.
  const lib = src('desktop/src-tauri/src/lib.rs');
  for (const c of ['rtc_new', 'rtc_add_transceiver', 'rtc_set_local', 'rtc_set_remote', 'rtc_add_ice', 'rtc_sender', 'rtc_direction', 'rtc_restart_ice', 'rtc_close', 'rtc_remote_enabled', 'rtc_mic_open', 'rtc_mic_close', 'rtc_mic_level', 'rec_start', 'rec_stop']) {
    assert.ok(lib.includes(`#[cfg(target_os = "linux")] calls::${c},`), c);
  }
  const used = (src('src/platform/desktop/nativeRtc.js') + src('src/platform/web/audio-api.js')).match(/invoke\('((?:rtc|rec)_[a-z_]+)'/g).map(s => s.slice(8, -1));
  for (const c of new Set(used)) assert.ok(lib.includes(`calls::${c},`), `${c} is registered`);
  const cargo = src('desktop/src-tauri/Cargo.toml');
  assert.match(cargo, /\[target\.'cfg\(target_os = "linux"\)'\.dependencies\][\s\S]*webrtc = "0\.21"[\s\S]*sonora/, 'the engine is built for Linux only');
  const eng = src('desktop/src-tauri/src/calls/engine.rs');
  assert.match(eng, /\["stun:", "stuns:", "turn:", "turns:"\]/, 'ICE servers: STUN and TURN addresses only');
  assert.match(eng, /sdp\.len\(\) > 64 \* 1024/, 'descriptions are bounded');
  assert.match(eng, /peer_count\(\) >= 16/, 'connections are bounded');
  assert.match(src('desktop/src-tauri/src/calls/mod.rs'), /candidate\.len\(\) > 1024/);
  assert.match(src('desktop/src-tauri/src/calls/tests.rs'), /a_voice_goes_from_one_computer_to_the_other[\s\S]*a_browser_hears_us_and_we_hear_it_both_ways/);
  assert.match(src('.github/workflows/desktop.yml'), /libasound2-dev cmake/, 'CI builds the sound and Opus parts');
  assert.match(src('desktop/src-tauri/tauri.conf.json'), /libasound2t64 \| libasound2/);
  ok('the Linux engine: registered commands, bounded inputs, built and packaged for Linux only');
}

{
  // The call screen: round 134's "voice here, video in the browser" became, in round 135, video here
  // too — the browser button stays only for a desktop build with no engine at all.
  const cs = src('src/screens/room/CallScreen.js');
  assert.doesNotMatch(cs, /voiceOnlyLinux/);
  assert.match(cs, /!mediaAvailable\(\) && \(isDesktop\(\) \?[\s\S]*call\.inBrowser/);
  ok('the call screen: the browser only as the fallback of a desktop build with no engine');
}

{
  // Voice messages and dictation in the Linux app: its webview has no getUserMedia either — the
  // recorder takes the app's own (cleaned) microphone in chunks, the same callback as in a browser.
  const calls = [];
  let feed = null;
  globalThis.__VEXY_DESKTOP__ = { version: 'test', os: 'linux' };
  globalThis.__TAURI__ = {
    core: {
      invoke: async (cmd, args) => { calls.push([cmd, args]); if (cmd === 'rec_start') { feed = args.onData; return 41; } return null; },
      Channel: class { constructor() { this.onmessage = null; } },
    },
    event: { listen: async () => () => {} },
  };
  const A = await import('../../src/platform/web/audio-api.js');
  // 16-bit little-endian → floats.
  const b64 = Buffer.from(new Int16Array([0, 16384, -32768, 32767]).buffer).toString('base64');
  assert.deepEqual([...A.pcm16ToFloat(b64)].map(v => Math.round(v * 1000) / 1000), [0, 0.5, -1, 1]);
  assert.equal(await A.AudioManager.requestRecordingPermissions(), 'Granted', 'the system decides on Linux; no browser prompt to fail');
  const rec = new A.AudioRecorder();
  assert.equal(rec.available, true);
  const got = [];
  rec.onAudioReady({ sampleRate: 16000, bufferLength: 1600 }, ({ buffer, numFrames }) => got.push([buffer.sampleRate, numFrames, buffer.getChannelData()[1]]));
  assert.equal(await rec.start(), true);
  assert.deepEqual(calls[0][0], 'rec_start');
  assert.equal(calls[0][1].rate, 16000);
  assert.equal(calls[0][1].chunk, 1600);
  feed.onmessage(Buffer.from(new Int16Array(1600).fill(8192).buffer).toString('base64'));
  assert.deepEqual(got[0], [16000, 1600, 0.25]);
  rec.stop();
  assert.deepEqual(calls.at(-1), ['rec_stop', { id: 41 }]);
  const rust = src('desktop/src-tauri/src/calls/mod.rs');
  assert.match(rust, /u\.0 \|\| !u\.1\.is_empty\(\)/, 'a call and a recording share the microphone: open while either wants it');
  assert.match(src('desktop/src-tauri/src/calls/engine.rs'), /if engine\.peer_count\(\) > 0 \{ for p in packets/, 'a voice message alone sends nothing anywhere');
  assert.match(src('src/hooks/useMicPermission.js'), /nativeCallsAvailable\(\)\) \{ granted\.current = true/);
  ok('voice messages and dictation record in the Linux app (its own microphone, cleaned)');
}
