/**
 * Round 49: the microphone is not opened while muted (entering a call with
 * the mic off sends nothing); pasted / scanned links are found inside the
 * text around them; a join sheet takes a bare server handle; a room's people
 * are kept apart from its messages (paged, cached, without this phone's
 * guest beside its host account).
 */
import assert from 'node:assert/strict';

const ok = (m) => console.log('  ✓', m);

{
  // ── a muted entry sends no microphone ──
  let opened = 0;
  class Track { constructor(kind) { this.kind = kind; this.enabled = true; this.readyState = 'live'; } stop() { this.readyState = 'ended'; } addEventListener() {} }
  class Sender { constructor() { this.track = null; } async replaceTrack(t) { this.track = t; } }
  class Tx { constructor(kind) { this.receiver = { track: new Track(kind) }; this.sender = new Sender(); this.direction = 'sendrecv'; } }
  class PC {
    constructor() { this.l = {}; this.txs = []; this.signalingState = 'stable'; this.remoteDescription = null; this.connectionState = 'new'; }
    addEventListener(n, f) { this.l[n] = f; }
    addTransceiver(k) { const t = new Tx(typeof k === 'string' ? k : k.kind); this.txs.push(t); return t; }
    getTransceivers() { return this.txs; }
    async setRemoteDescription(d) { this.remoteDescription = d; if (d.type === 'offer') this.txs.push(new Tx('audio'), new Tx('video')); }
    async setLocalDescription() { this.localDescription = { type: 'answer', sdp: 'x' }; }
    async addIceCandidate() {}
    getStats() { return new Map(); }
    close() {}
  }
  const webrtc = { RTCPeerConnection: PC, MediaStream: class { constructor() { this.t = []; } addTrack(t) { this.t.push(t); } getTracks() { return this.t; } getVideoTracks() { return []; } toURL() { return 'u'; } },
    mediaDevices: { getUserMedia: async () => { opened += 1; return { getAudioTracks: () => [new Track('audio')], getVideoTracks: () => [] }; }, enumerateDevices: async () => [] } };
  const eng = await import('../../src/services/calls/mediaEngine.js');
  eng.__setWebrtc?.(webrtc);
  await eng.startMedia({ roomId: 'r49', me: 'a', meDevice: 'd1', joinedAt: '2026-11-02T10:00:00Z', iceServers: [], call: { people: [{ account: 'a', device: 'd1', joinedAt: '2026-11-02T10:00:00Z' }] },
    send: () => {}, report: () => {} });
  assert.equal(opened, 0, 'joining muted opens no microphone');
  await eng.setMic(true);
  assert.equal(opened, 1, 'unmuting opens it');
  await eng.setMic(false);
  await eng.setMic(true);
  // Round 62: muted means the microphone is CLOSED; unmuting opens it again.
  assert.equal(opened, 2, 'muting closes it; unmuting again opens a new one');
  await eng.setMic(false);
  eng.stopMedia?.();
  ok('the microphone is open only while unmuted');
}

{
  const { extractLink, parseInviteLink, parseJoinLink, isInviteLink } = await import('../../src/services/server/pairLink.js');
  const link = 'vexyline://invite?url=http%3A%2F%2F10.0.0.2%3A7480&code=abc&server=Club';
  assert.equal(extractLink(`Join us: ${link}\n— Ivo`), link);
  assert.equal(extractLink(`"${link}"`), link);
  assert.equal(extractLink(`​${link}.`), link);
  assert.ok(isInviteLink(`Come: ${link}`));
  assert.equal(parseInviteLink(`Here ${link} thanks`).code, 'abc');
  assert.equal(extractLink('  10.0.0.2:7480 '), '10.0.0.2:7480', 'no link: the text as it is');
  ok('a link is found inside what was pasted or scanned');
  assert.deepEqual(parseJoinLink('#nightclub'), { url: null, handle: 'nightclub' });
  assert.equal(parseJoinLink('nightclub'), null, 'a bare word is not a handle by default');
  assert.deepEqual(parseJoinLink('NightClub', { bare: true }), { url: null, handle: 'nightclub' });
  assert.equal(parseJoinLink('night club', { bare: true }), null);
  ok('the join sheet takes a bare server handle');
  const { readScanned } = await import('../../src/services/server/qr.js');
  assert.equal(readScanned(`scan me ${link}`)?.kind, 'invite');
  ok('a scanned code with text around the link still reads');
}

{
  const ps = await import('../../src/features/rooms/participantsStore.js');
  assert.deepEqual(ps.mergePeople([{ id: 'a' }, { id: 'b' }], [{ id: 'b', x: 1 }, { id: 'c' }]).map(p => p.id), ['a', 'b', 'c']);
  const people = [{ id: 'acc1' }, { id: 'guest-9' }, { id: 'amor' }];
  assert.deepEqual(ps.withoutLocalSelf(people, { hostAccountId: 'acc1', localIds: ['guest-9', null] }).map(p => p.id), ['acc1', 'amor'], 'the guest goes when the host account is there');
  assert.equal(ps.withoutLocalSelf(people, { hostAccountId: null, localIds: ['guest-9'] }).length, 3, 'no account on the host: nothing hidden');
  // Paged by 20, kept on the phone.
  const all = Array.from({ length: 45 }, (_, i) => ({ id: `p${i}`, displayName: `P${i}` }));
  const fetchPage = async (offset, limit) => ({ people: all.slice(offset, offset + limit), more: offset + limit < all.length });
  let e = await ps.loadPeople('room49', fetchPage, 0);
  assert.equal(e.people.length, 20); assert.equal(e.more, true);
  e = await ps.loadPeople('room49', fetchPage, e.people.length);
  assert.equal(e.people.length, 40);
  e = await ps.loadPeople('room49', fetchPage, e.people.length);
  assert.equal(e.people.length, 45); assert.equal(e.more, false);
  const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
  const kept = JSON.parse(await AsyncStorage.getItem('vx.roomPeople.room49'));
  assert.equal(kept.people.length, 45);
  assert.equal(ps.peopleOf('room49').people[0].displayName, 'P0');
  ps.dropPeople('room49');
  assert.equal(ps.peopleOf('room49'), null);
  assert.equal(await AsyncStorage.getItem('vx.roomPeople.room49'), null);
  ok('a room\'s people: paged by 20, kept on the phone, never the local guest beside the account');
}

{
  const { footTrail } = await import('../../src/components/room/bubble/BubbleFoot.js');
  assert.ok(typeof footTrail === 'function');
  ok('bubble foot still builds its trail');
}
