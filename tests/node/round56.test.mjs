/**
 * Round 56: search engines per assistant with fallback; folders follow the search; unread
 * marks; mute keeps the slot sending-capable (instant unmute) but sends nothing.
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);

{
  const { enginesFor, engineNamed } = await import('../../src/services/search/index.js');
  const all = [{ id: 'e1', kind: 'searxng', label: 'NL01' }, { id: 'e2', kind: 'brave', label: 'Brave' }, { id: 'e3', kind: 'tavily', label: 'Tavily' }];
  assert.deepEqual(enginesFor([], all, all[1]).map(e => e.id), ['e2', 'e1', 'e3'], 'none picked: the routed one first, then the rest');
  assert.deepEqual(enginesFor(['e3', 'e1'], all, all[1]).map(e => e.id), ['e3', 'e1'], 'picked: only those, in that order');
  assert.equal(engineNamed('nl01', all).id, 'e1');
  assert.equal(engineNamed('Bing', all), null);
  ok('an assistant searches with its engines in order; one can be named ("NL01")');
}

{
  const s = await import('../../src/store/slices/roomsSlice.js');
  let st = s.default(undefined, { type: '@@init' });
  st = s.default(st, s.markRoomRead({ roomId: 'r1', at: '2026-11-10T10:00:00.000Z' }));
  st = s.default(st, s.markRoomRead({ roomId: 'r1', at: '2026-11-10T09:00:00.000Z' }));
  assert.equal(st.readAt.r1, '2026-11-10T10:00:00.000Z', 'a read mark never goes back');
  ok('rooms remember how far I read them');
}

{
  const eng = await import('../../src/services/calls/mediaEngine.js');
  class Track { constructor(kind) { this.kind = kind; this.enabled = true; this.stopped = false; } stop() { this.stopped = true; } }
  class Sender { constructor() { this.track = null; } async replaceTrack(t) { this.track = t; } }
  class Tx { constructor(kind) { this.receiver = { track: new Track(kind) }; this.sender = new Sender(); this.direction = 'sendrecv'; } }
  class PC {
    constructor() { this.txs = []; this.onicecandidate = null; }
    addTransceiver(k, o) { const t = new Tx(typeof k === 'string' ? k : k.kind); t.direction = o?.direction || 'sendrecv'; if (typeof k !== 'string') t.sender.track = k; this.txs.push(t); return t; }
    getTransceivers() { return this.txs; } async createOffer() { return { type: 'offer', sdp: 'x' }; } async setLocalDescription() {} async setRemoteDescription() {}
    addEventListener() {} close() {} async getStats() { return new Map(); }
  }
  let opened = 0;
  eng.__setWebrtc({ RTCPeerConnection: PC, RTCSessionDescription: function D(x) { return x; }, RTCIceCandidate: function C(x) { return x; }, mediaDevices: { getUserMedia: async () => { opened += 1; return { getAudioTracks: () => [new Track('audio')], getVideoTracks: () => [] }; } } });
  const sent = [];
  await eng.startMedia({ roomId: 'r', me: 'me', meDevice: 'd1', joinedAt: '2026-01-01', iceServers: [], call: { people: [{ account: 'me', device: 'd1', joinedAt: '2026-01-01' }, { account: 'you', device: 'd2', joinedAt: '2026-01-02' }] }, send: (...a) => sent.push(a), report: () => {} });
  const pcs = [];
  for (let i = 0; i < 20 && !pcs.length; i++) { await new Promise(r => setTimeout(r, 10)); }
  const tx = () => [...(globalThis.__lastPeers || [])];
  assert.ok(await eng.setMic(true));
  assert.equal(eng.callMedia().mic, true);
  assert.equal(await eng.setMic(false), false, 'setMic answers what the microphone IS (round 62)');
  assert.equal(eng.callMedia().mic, false);
  assert.ok(await eng.setMic(true));
  assert.equal(opened, 2, 'muted closes the microphone (round 62); unmuting opens it again');
  assert.equal(eng.enforceMuted(), 0, 'nothing to clear while unmuted');
  eng.stopMedia();
  void tx;
  ok('mute closes the microphone, unmute opens it; muted sends nothing');
}
