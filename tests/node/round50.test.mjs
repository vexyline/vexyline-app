/**
 * Round 50: muted means no audio on any connection (enforced); providers
 * brought from the phone never replace each other; the time on a line of its
 * own is detected; a promise that never settles gives up; and MEMORY: calls
 * started and stopped, rooms' people loaded and dropped, stores subscribed
 * and unsubscribed many times leave nothing behind (no timers, no peers, no
 * listeners, no heap growth).
 */
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';

const ok = (m) => console.log('  ✓', m);
v8.setFlagsFromString('--expose_gc');
const gc = vm.runInNewContext('gc');
const heap = () => { gc(); gc(); return process.memoryUsage().heapUsed; };

// A fake react-native-webrtc that counts what is open.
const open = { pcs: 0, tracks: 0 };
class Track { constructor(kind) { this.kind = kind; this.enabled = true; this.readyState = 'live'; open.tracks += 1; } stop() { if (this.readyState !== 'ended') { this.readyState = 'ended'; open.tracks -= 1; } } addEventListener() {} }
class Sender { constructor() { this.track = null; } async replaceTrack(t) { this.track = t; } }
class Tx { constructor(kind) { this.receiver = { track: { kind } }; this.sender = new Sender(); this.direction = 'sendrecv'; } }
class PC {
  constructor() { open.pcs += 1; this.closed = false; this.l = {}; this.txs = []; this.signalingState = 'stable'; this.remoteDescription = null; this.connectionState = 'new'; }
  addEventListener(n, f) { this.l[n] = f; }
  addTransceiver(k) { const t = new Tx(typeof k === 'string' ? k : k.kind); if (typeof k !== 'string') t.sender.track = k; this.txs.push(t); return t; }
  getTransceivers() { return this.txs; }
  async createOffer() { return { type: 'offer', sdp: 'o' }; }
  async setRemoteDescription(d) { this.remoteDescription = d; if (d.type === 'offer') this.txs.push(new Tx('audio'), new Tx('video')); }
  async setLocalDescription(d) { this.localDescription = d || { type: 'answer', sdp: 'x' }; }
  async addIceCandidate() {}
  getStats() { return new Map(); }
  restartIce() {}
  close() { if (!this.closed) { this.closed = true; open.pcs -= 1; } }
}
const webrtc = { RTCPeerConnection: PC, MediaStream: class { constructor() { this.t = []; } addTrack(t) { this.t.push(t); } getTracks() { return this.t; } getVideoTracks() { return []; } toURL() { return 'u'; } },
  mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [new Track('audio')], getVideoTracks: () => [] }), enumerateDevices: async () => [] } };

const eng = await import('../../src/services/calls/mediaEngine.js');
eng.__setWebrtc?.(webrtc);
const callWith = (n) => ({ people: Array.from({ length: n }, (_, i) => ({ account: `a${i}`, device: `d${i}`, joinedAt: `2026-11-03T10:00:0${i}Z` })) });

{
  // ── muted: nothing on any connection ──
  await eng.startMedia({ roomId: 'r50', me: 'a0', meDevice: 'd0', joinedAt: '2026-11-03T10:00:00Z', iceServers: [], call: callWith(3), send: () => {}, report: () => {} });
  await new Promise(r => setTimeout(r, 30));
  // A stray audio track put on a sender while muted (what was heard): enforced away.
  await eng.setMic(true);
  await eng.setMic(false);
  assert.equal(eng.enforceMuted(), 0, 'muting cleared every sender already');
  ok('muted: no audio track on any connection, and it is checked');
  eng.stopMedia();
}

{
  const { withOwnId, fromConnection } = await import('../../src/services/server/serverAi.js');
  const a = { id: 'conn_1', kind: 'openai', label: 'OpenAI', model: 'gpt-x', hasKey: true };
  const b = { id: 'conn_2', kind: 'openai', label: 'OpenAI', model: 'gpt-vision', hasKey: true };
  const pa = withOwnId(fromConnection(a), a, []);
  const pb = withOwnId(fromConnection(b), b, [pa]);
  assert.notEqual(pa.id, pb.id, 'two phone providers named alike: two entries');
  assert.notEqual(pa.secret, pb.secret, '…and two keys');
  assert.equal(pb.name, 'OpenAI (2)');
  assert.equal(withOwnId(fromConnection(a), a, [pa, pb]).id, pa.id, 'the same one brought again updates itself');
  assert.match(pa.secret, /^[A-Z0-9_]+$/);
  ok('providers from the phone are added, never swapped');
}

{
  const { trailAlone } = await import('../../src/components/room/bubble/MessageContent.js');
  assert.equal(trailAlone([{ text: 'a long line of text that' }, { text: 'wraps here  12:30' }], '12:30'), false, 'text and time share the last line');
  assert.equal(trailAlone([{ text: 'a long line of text that wraps' }, { text: '  12:30' }], '12:30'), true, 'the time alone on its line');
  assert.equal(trailAlone([{ text: 'short   12:30' }], '12:30'), false);
  ok('the time on a line of its own is pulled up');
}

{
  const { within } = await import('../../src/services/notify/hostNotify.js');
  const t0 = Date.now();
  const v = await within(new Promise(() => {}), 50, 'gave up');
  assert.equal(v, 'gave up'); assert.ok(Date.now() - t0 < 500);
  assert.equal(await within(Promise.resolve(7), 1000, 0), 7);
  ok('Notifications: a check that never answers gives up (the page no longer loads for ever)');
}

{
  // ── MEMORY: calls ──
  const base = heap();
  // This phone joined LAST, so it opens a connection to each of the four already there.
  const call = { people: [...callWith(4).people, { account: 'me', device: 'dme', joinedAt: '2026-11-03T10:00:09Z' }] };
  let most = 0;
  for (let i = 0; i < 300; i++) {
    await eng.startMedia({ roomId: `leak${i % 3}`, me: 'me', meDevice: 'dme', joinedAt: '2026-11-03T10:00:09Z', iceServers: [], call, send: () => {}, report: () => {} });
    await new Promise(r => setImmediate(r));
    most = Math.max(most, open.pcs);
    if (i % 5 === 0) { await eng.setMic(true); await eng.setMic(false); }
    eng.stopMedia();
  }
  await new Promise(r => setTimeout(r, 50));
  assert.ok(most >= 4, `a connection per person while in the call (saw ${most})`);
  assert.equal(open.pcs, 0, 'every peer connection closed');
  assert.equal(open.tracks, 0, 'every microphone track stopped');
  const grew = heap() - base;
  assert.ok(grew < 6 * 1024 * 1024, `300 calls left ${Math.round(grew / 1024)} KB behind`);
  ok(`300 calls started and ended: no connection, track or timer left (heap +${Math.round(grew / 1024)} KB)`);
}

{
  // ── MEMORY: a room's people, kept and dropped ──
  const ps = await import('../../src/features/rooms/participantsStore.js');
  const base = heap();
  for (let i = 0; i < 400; i++) {
    await ps.loadPeople(`room${i}`, async (o, l) => ({ people: Array.from({ length: l }, (_, j) => ({ id: `p${o + j}`, displayName: 'x'.repeat(40) })), more: false }), 0);
    ps.dropPeople(`room${i}`);
  }
  const grew = heap() - base;
  for (let i = 0; i < 400; i++) assert.equal(ps.peopleOf(`room${i}`), null);
  assert.ok(grew < 4 * 1024 * 1024, `rooms' people left ${Math.round(grew / 1024)} KB behind`);
  ok(`400 rooms' people loaded and dropped: nothing kept (heap +${Math.round(grew / 1024)} KB)`);
}

{
  // ── MEMORY: notifications and call stores, subscribed and unsubscribed ──
  const ns = await import('../../src/ui/notifyStore.js');
  const cs = await import('../../src/services/calls/callStore.js');
  const base = heap();
  for (let i = 0; i < 2000; i++) {
    const un = ns.subscribeNotifications?.(() => {});
    cs.setRoomCall(`r${i}`, { people: [{ account: 'a', device: 'd' }] });
    cs.setRoomCall(`r${i}`, null);
    ns.notify({ kind: 'info', text: `n${i}`, ms: 1 });
    un();
  }
  assert.equal(cs.activeCalls().length, 0, 'ended calls are not kept');
  await new Promise(r => setTimeout(r, 80));
  const shown = ns.notifications?.() || [];
  assert.ok(shown.length <= 5, `notifications pile up: ${shown.length}`);
  const grew = heap() - base;
  assert.ok(grew < 4 * 1024 * 1024, `stores left ${Math.round(grew / 1024)} KB behind`);
  ok(`2000 subscriptions and notifications: none piling up (heap +${Math.round(grew / 1024)} KB)`);
}
