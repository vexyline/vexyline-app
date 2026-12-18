/**
 * Round 48: signals handled in order with early ICE candidates kept (a
 * rejoined call is not silent), and muting takes the microphone off every
 * connection.
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);

{
  // A fake react-native-webrtc, just enough for the engine.
  const log = [];
  class Track { constructor(kind) { this.kind = kind; this.enabled = true; this.readyState = 'live'; } stop() {} addEventListener() {} }
  class Sender { constructor() { this.track = null; } async replaceTrack(t) { this.track = t; log.push(['replace', t ? t.kind : null]); } }
  class Tx { constructor(kind, track) { this.receiver = { track: new Track(kind) }; this.sender = new Sender(); this.sender.track = typeof track === 'object' ? track : null; this.direction = 'sendrecv'; } }
  class PC {
    constructor() { this.l = {}; this.txs = []; this.signalingState = 'stable'; this.remoteDescription = null; this.connectionState = 'new'; this.localDescription = null; }
    addEventListener(n, f) { this.l[n] = f; }
    addTransceiver(k, o) { const t = new Tx(typeof k === 'string' ? k : k.kind, k); this.txs.push(t); return t; }
    getTransceivers() { return this.txs; }
    async setRemoteDescription(d) { await new Promise(r => setTimeout(r, 20)); this.remoteDescription = d; if (d.type === 'offer') { this.txs.push(new Tx('audio'), new Tx('video')); } log.push(['remote', d.type]); }
    async setLocalDescription() { this.localDescription = { type: this.remoteDescription?.type === 'offer' ? 'answer' : 'offer', sdp: 'x' }; }
    async addIceCandidate(c) { if (!this.remoteDescription) throw new Error('no remote description'); log.push(['ice', c.candidate]); }
    getStats() { return new Map(); }
    close() {}
  }
  const mic = new Track('audio');
  globalThis.__webrtc = { RTCPeerConnection: PC, MediaStream: class { constructor() { this.t = []; } addTrack(t) { this.t.push(t); } getTracks() { return this.t; } getVideoTracks() { return []; } toURL() { return 'u'; } },
    mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [mic], getVideoTracks: () => [] }), enumerateDevices: async () => [] } };
  const eng = await import('../../src/services/calls/mediaEngine.js');
  eng.__setWebrtc?.(globalThis.__webrtc);
  const sent = [];
  await eng.startMedia({ roomId: 'r', me: 'a', meDevice: 'd1', joinedAt: '2026-11-01T10:00:00Z', iceServers: [], call: { people: [{ account: 'a', device: 'd1', joinedAt: '2026-11-01T10:00:00Z' }] },
    send: (to, dev, data) => sent.push(data), report: () => {} });
  const { onCallSignal } = await import('../../src/services/calls/callSignals.js');
  // The offer, then a candidate at once: the candidate waits for the offer to be applied.
  onCallSignal('r', { from: 'b', fromDevice: 'd2', data: { description: { type: 'offer', sdp: 'o' } } });
  onCallSignal('r', { from: 'b', fromDevice: 'd2', data: { candidate: { candidate: 'c1' } } });
  await new Promise(r => setTimeout(r, 120));
  const order = log.filter(x => x[0] === 'remote' || x[0] === 'ice').map(x => x.join(':'));
  assert.deepEqual(order, ['remote:offer', 'ice:c1'], 'the candidate after its offer, not lost');
  assert.ok(sent.some(d => d.description?.type === 'answer'), 'answered');
  // Muted: the microphone leaves every connection; unmuted: back.
  log.length = 0;
  await eng.setMic(true);
  await eng.setMic(false);
  assert.deepEqual(log.filter(x => x[0] === 'replace').map(x => x[1]), ['audio', null], 'on: the track goes out; off: nothing goes out');
  eng.stopMedia();
  ok('a rejoined call hears and is heard: signals in order, early candidates kept; mute sends nothing');
}
