/**
 * THE CALL'S MEDIA (round 46 K1): microphone, camera and screen through
 * WebRTC (react-native-webrtc), one peer connection per other device in the
 * call (a mesh — calls hold up to 8). Signalling goes through the host
 * (`call.signal`), relayed to one device; TURN credentials come with
 * `call.join`.
 *
 * Negotiation is the standard "perfect negotiation": either side may offer
 * at any time (a camera turned on, a screen shared); on a clash the POLITE
 * side (the smaller device id) rolls back and answers. Every connection
 * carries one audio and TWO video transceivers from the start (camera, screen — round 139),
 * so turning the camera or the screen on is a `replaceTrack` — no renegotiation, instant.
 * Camera and screen go out at the same time; a connection to an older app (one video slot)
 * gets the screen in place of the camera while it is shared, as before.
 *
 * Speaking: the microphone's level (getStats) → `call.state { speaking }`
 * on change; the others' rings light up from the host's call state.
 *
 * The UI reads `useCallMedia()`: { local (stream URL), mic, cam, screen,
 * localScreen, remotes: { "account:device": { url, video, screenUrl, screenVideo } } }.
 */
import { setLocalSpeaking } from './callStore';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { setCallEngine } from './callSignals';

let W = null;   // react-native-webrtc, loaded on first use (a build without it: no media)
function webrtc() {
  if (W !== null) return W || null;
  try {
    // eslint-disable-next-line global-require
    W = require('react-native-webrtc');
    if (!W?.RTCPeerConnection) W = false;
  } catch { W = false; }
  return W || null;
}
export const mediaAvailable = () => !!webrtc();
/** Tests hand in a stand-in for react-native-webrtc. */
export function __setWebrtc(k) { W = k || false; }
/** The video view component (null without WebRTC in this build). */
export const rtcView = () => webrtc()?.RTCView || null;

// ── state the UI reads ──────────────────────────────────────────────────
const subs = new Set();
let state = { roomId: null, local: null, localScreen: null, mic: false, cam: false, screen: false, front: true, remotes: {}, error: null };
const set = (patch) => { state = { ...state, ...patch }; subs.forEach((l) => { try { l(); } catch { /* */ } }); };
export function useCallMedia() {
  return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => state);
}
export const callMedia = () => state;

/** Why the last camera / screen / microphone attempt failed (round 135): a cancelled picker is
 * not an error to show. { kind: 'cam' | 'screen' | 'mic', name } or null. */
let lastError = null;
export const lastMediaError = () => lastError;
const failedWith = (kind, e) => { lastError = { kind, name: e?.name || 'Error' }; };

// ── the microphone's level for the call screen's halo (round 134): its own store, so a level
// changing five times a second re-renders the halo only, not the call ──
const levelSubs = new Set();
let micLevel = 0;
function setMicLevel(v) {
  const x = Math.max(0, Math.min(1, Number(v) || 0));
  if (Math.abs(x - micLevel) < 0.01) return;
  micLevel = x;
  levelSubs.forEach((l) => { try { l(); } catch { /* */ } });
}
export function useMicLevel() {
  return useSyncExternalStore((l) => { levelSubs.add(l); return () => levelSubs.delete(l); }, () => micLevel);
}
export const __micLevel = () => micLevel;

// ── the session ─────────────────────────────────────────────────────────
let S = null;
/*
 * S = { roomId, me, meDevice, iceServers, send(to, toDevice, data), report(patch),
 *       audio: MediaStreamTrack|null, video: MediaStreamTrack|null (the camera), screen: …|null,
 *       peers: Map<key, Peer>, levelTimer, speaking }
 * Peer = { key, account, device, pc, polite, makingOffer, ignoreOffer, audioTx, videoTx, screenTx, stream, screenStream }
 */
const keyOf = (account, device) => `${account}:${device}`;

function publishLocal() {
  const cam = S?.video && S.localStream ? S.localStream.toURL() : null;
  const scr = S?.screen && S.screenStream ? S.screenStream.toURL() : null;
  // `local` is what your own tile shows: the camera, or the screen when the camera is off (as before).
  set({ local: cam || scr, localScreen: scr });
}

/**
 * A connection to one device. The device that OFFERS (the later joiner)
 * makes the audio and video slots; the answering side takes the slots its
 * offer brought (round 47 K3) — adding its own made a second, unnegotiated
 * pair, and a camera on before you joined went into the wrong one.
 */
function makePeer(account, device, offerer = false) {
  const k = webrtc();
  const pc = new k.RTCPeerConnection({ iceServers: S.iceServers?.length ? S.iceServers : [{ urls: 'stun:stun.l.google.com:19302' }] });
  const p = { key: keyOf(account, device), account, device, pc, polite: String(S.meDevice) < String(device), makingOffer: false, ignoreOffer: false, stream: null, screenStream: null, audioTx: null, videoTx: null, screenTx: null, pending: [], joinedAt: S.joinedOf?.get(keyOf(account, device)) || null };
  if (offerer) {
    // Muted: the audio slot only RECEIVES (round 52). With no track it was still a sending slot, and
    // phones were heard "muted" — a receive-only slot has no sending stream at all.
    p.audioTx = pc.addTransceiver((state.mic && S.wantMic && S.audio) || 'audio', { direction: audioDirection() });
    if (!state.mic) setSending(p.audioTx.sender, false);
    p.videoTx = pc.addTransceiver(S.video || 'video', { direction: 'sendrecv' });
    // Round 139: the screen's own slot — camera and screen at the same time.
    p.screenTx = pc.addTransceiver(S.screen || 'video', { direction: 'sendrecv' });
  }

  pc.addEventListener('negotiationneeded', async () => {
    try {
      p.makingOffer = true;
      await pc.setLocalDescription();
      S?.send(account, device, { description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
    } catch (e) { console.warn('[call] offer', e?.message); } finally { p.makingOffer = false; }
  });
  pc.addEventListener('icecandidate', ({ candidate }) => {
    if (candidate) S?.send(account, device, { candidate: { candidate: candidate.candidate, sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex } });
  });
  pc.addEventListener('track', (ev) => {
    // The screen's slot (the second video one) is shown on its own: never mixed into the camera's stream.
    if (isScreenTrack(p, ev.track)) {
      p.screenStream = new k.MediaStream([ev.track]);
      try { if (p.stream?.getTracks?.().includes(ev.track)) p.stream.removeTrack(ev.track); } catch { /* */ }
      remoteChanged(p);
      ev.track.addEventListener?.('unmute', () => remoteChanged(p));
      ev.track.addEventListener?.('ended', () => remoteChanged(p));
      return;
    }
    const stream = ev.streams?.[0] || p.stream || new k.MediaStream();
    if (!ev.streams?.[0] && !stream.getTracks().includes(ev.track)) stream.addTrack(ev.track);
    p.stream = stream;
    applyRemoteMutes(null);   // a track that arrives from someone shown muted starts switched off
    remoteChanged(p);
    ev.track.addEventListener?.('unmute', () => remoteChanged(p));
    ev.track.addEventListener?.('ended', () => remoteChanged(p));
  });
  pc.addEventListener('connectionstatechange', () => {
    if (pc.connectionState === 'failed') { try { pc.restartIce(); } catch { /* */ } }
  });
  S.peers.set(p.key, p);
  return p;
}

/** A connection's video slots in order: [camera, screen] (an older app's offer has the camera's only). */
const videoSlots = (pc) => (pc.getTransceivers?.() || []).filter(t => (t.receiver?.track?.kind || t.sender?.track?.kind) === 'video');

/** Is this incoming track the screen's slot (the second video one)? */
function isScreenTrack(p, track) {
  if (track?.kind !== 'video') return false;
  if (p.screenTx) return p.screenTx.receiver?.track === track || p.screenTx.receiver?.track?.id === track.id;
  const v = videoSlots(p.pc);
  return v.length > 1 && (v[1].receiver?.track === track || v[1].receiver?.track?.id === track.id);
}

/**
 * What each video slot sends (round 139): the camera on the camera's slot, the screen on its own. A
 * connection with one video slot (an older app) sends the screen in place of the camera while it is
 * shared — what that app knows how to show.
 */
function videoFor(p) {
  if (p.screenTx) return [[p.videoTx, S.video || null], [p.screenTx, S.screen || null]];
  return [[p.videoTx, S.screen || S.video || null]];
}

/** The answering side: the offer's audio and video slots become ours to send on too. */
async function bindSlots(p) {
  const ts = p.pc.getTransceivers();
  if (!p.audioTx) p.audioTx = ts.find(t => t.receiver?.track?.kind === 'audio') || null;
  const vids = videoSlots(p.pc);
  if (!p.videoTx) p.videoTx = vids[0] || null;
  if (!p.screenTx && vids[1]) p.screenTx = vids[1];
  const pairs = [[p.audioTx, state.mic && S.wantMic ? S.audio : null, audioDirection()], ...videoFor(p).map(([tx, tr]) => [tx, tr, 'sendrecv'])];
  for (const [tx, track, dir] of pairs) {
    if (!tx) continue;
    try { if (tx.direction !== dir) tx.direction = dir; } catch { /* */ }
    if (track && tx.sender.track !== track) await tx.sender.replaceTrack(track).catch(() => {});
  }
  if (p.audioTx) await setSending(p.audioTx.sender, !!(state.mic && S.wantMic));
}

/**
 * The audio slot's direction (round 56): ALWAYS sendrecv. Muted, its sender holds NO track — nothing
 * is sent — and unmuting only puts the track back: no renegotiation, so the first word after the
 * tap is heard (round 52 switched the direction, and every unmute waited for an offer and an answer).
 */
function audioDirection() { return 'sendrecv'; }

function remoteChanged(p) {
  // Whether they show video is their call state (camera / screen on); here: is there a video track.
  const live = (st) => !!st?.getVideoTracks?.().some(t => t.readyState !== 'ended');
  set({ remotes: { ...state.remotes, [p.key]: {
    url: p.stream ? p.stream.toURL() : null, video: live(p.stream),
    screenUrl: p.screenStream ? p.screenStream.toURL() : null, screenVideo: live(p.screenStream),
  } } });
}

function closePeer(key) {
  const p = S?.peers.get(key);
  if (!p) return;
  try { p.pc.close(); } catch { /* */ }
  S.peers.delete(key);
  S.queues?.delete(key);
  const { [key]: _gone, ...rest } = state.remotes;
  set({ remotes: rest });
}

/**
 * Signals from one device are handled ONE AT A TIME, in order (round 48 C1):
 * handled side by side, an ICE candidate could arrive while its offer was
 * still being applied — refused, lost, and a rejoined call stayed silent.
 * Candidates that come before their description wait for it.
 */
function onSignal(roomId, d) {
  if (!S || S.roomId !== roomId || !d?.data) return;
  const key = keyOf(d.from, d.fromDevice);
  const prev = S.queues.get(key) || Promise.resolve();
  const next = prev.then(() => handleSignal(roomId, d)).catch(() => {});
  S.queues.set(key, next);
}

async function handleSignal(roomId, { from, fromDevice, data }) {
  if (!S || S.roomId !== roomId) return;
  const key = keyOf(from, fromDevice);
  // A fresh offer to a connection that is gone or failed (they left and came back): a new one.
  const old = S.peers.get(key);
  if (old && data.description?.type === 'offer' && ['closed', 'failed'].includes(old.pc.connectionState)) closePeer(key);
  const p = S.peers.get(key) || makePeer(from, fromDevice);
  const { pc } = p;
  try {
    if (data.description) {
      const offer = data.description.type === 'offer';
      const collision = offer && (p.makingOffer || pc.signalingState !== 'stable');
      p.ignoreOffer = !p.polite && collision;
      if (p.ignoreOffer) return;
      await pc.setRemoteDescription(data.description);
      if (offer) {
        await bindSlots(p);
        await pc.setLocalDescription();
        S.send(from, fromDevice, { description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
      }
      // Candidates that came early.
      const waiting = p.pending || [];
      p.pending = [];
      for (const cnd of waiting) { try { await pc.addIceCandidate(cnd); } catch { /* */ } }
    } else if (data.candidate) {
      if (!pc.remoteDescription) { (p.pending = p.pending || []).push(data.candidate); return; }
      try { await pc.addIceCandidate(data.candidate); } catch (e) { if (!p.ignoreOffer) console.warn('[call] ice', e?.message); }
    }
  } catch (e) { console.warn('[call] signal', e?.message); }
}

/** The people in the call changed: connect to the new ones (we offer), drop those who left. */
function onCall(roomId, call) {
  if (!S || S.roomId !== roomId) return;
  // Round 57: what everyone SEES is the truth — my mic shown off in the call means no sound from
  // this phone, whatever the engine thought (a stray "on" after switching calls was heard).
  const mine = (call?.people || []).find(x => x.account === S.me && x.device === S.meDevice);
  if (mine && mine.mic === false && (state.mic || S.wantMic) && !S.unmuting && !S.paused) { setMic(false).catch(() => {}); }
  // …and the other way: the call shows my microphone ON while this phone is muted — the call is corrected.
  if (mine && mine.mic === true && !state.mic && !S.wantMic && !S.paused) { try { S.report?.({ mic: false }); } catch { /* */ } }
  if (!state.mic) enforceMuted();
  S.lastPeople = call?.people || [];
  const now = new Set((call?.people || []).filter(x => !(x.account === S.me && x.device === S.meDevice)).map(x => keyOf(x.account, x.device)));
  for (const key of [...S.peers.keys()]) if (!now.has(key)) closePeer(key);
  for (const x of call?.people || []) {
    const key = keyOf(x.account, x.device);
    if (!now.has(key)) continue;
    // They left and joined again (a new join time): the old connection goes, a new one is made.
    const had = S.peers.get(key);
    if (had && x.joinedAt && had.joinedAt && had.joinedAt !== x.joinedAt) closePeer(key);
    if (S.peers.has(key)) { const pp = S.peers.get(key); if (!pp.joinedAt) pp.joinedAt = x.joinedAt; continue; }
    S.joinedOf = S.joinedOf || new Map();
    S.joinedOf.set(key, x.joinedAt);
    // The one who joined later offers; the other waits for it (and answers).
    if (String(x.joinedAt || '') <= String(S.joinedAt || '')) makePeer(x.account, x.device, true);
  }
  applyRemoteMutes(call);
}

// ── speaking ────────────────────────────────────────────────────────────
/**
 * Muted: no audio track on any connection, no microphone open. The watchdog — it finds nothing
 * to do when the worker did its job. → how many senders it had to clear (tests).
 */
export function enforceMuted() {
  if (!S || state.mic || S.wantMic || micWork) return 0;
  let cleared = 0;
  for (const sender of audioSenders()) {
    const tr = sender.track;
    if (!tr) continue;
    cleared += 1;
    try { tr.enabled = false; } catch { /* */ }
    sender.replaceTrack(null).catch(() => {});
    setSending(sender, false);
  }
  // A microphone still open with nobody about to unmute (no press in progress) is closed.
  if (S.audio && !S.paused && !opening && !S.warmTimer) { cleared += 1; closeMic(); }
  if (cleared) console.warn('[call] muted but', cleared, 'audio source(s) were alive — closed');
  return cleared;
}

/**
 * WHAT YOU SEE IS WHAT YOU HEAR (round 60): a person shown with the microphone off is not
 * played on this phone, whatever their phone sends — their incoming audio is switched off here
 * and comes back the moment the call says their microphone is on. Muting no longer depends on
 * the sender alone (people were heard while shown muted, on both sides of a direct call).
 */
function applyRemoteMutes(call) {
  if (!S) return;
  const list = call?.people || S.lastPeople || [];
  S.lastPeople = list;
  for (const x of list) {
    const p = S.peers.get(keyOf(x.account, x.device));
    if (!p?.stream) continue;
    const on = x.mic === true;
    for (const tr of p.stream.getAudioTracks?.() || []) {
      try { if (tr.enabled !== on) tr.enabled = on; } catch { /* */ }
    }
  }
}

/** My tile glows at once (round 56) — the host's echo follows. */
function localSpeaking(on) {
  try { if (S?.me) setLocalSpeaking(S.localRoomId || S.roomId, `${S.me}:${S.meDevice}`, on); } catch { /* */ }
}

function watchLevel() {
  clearInterval(S.levelTimer);
  S.levelTimer = setInterval(async () => {
    // Muted means NOTHING goes out (round 50 — someone was heard "muted" after calling from a
    // profile): any audio sender that holds a track while muted loses it, and a stray track stops.
    if (S && !state.mic) enforceMuted();   // the watchdog — muted stays silent, every 200 ms
    if (!S?.audio || !state.mic) { setMicLevel(0); if (S?.speaking) { S.speaking = false; localSpeaking(false); S.report({ speaking: false }); } return; }
    const p = S.peers.values().next().value;
    if (!p) return;
    try {
      const stats = await p.pc.getStats();
      let level = 0;
      stats.forEach((r) => { if (r.type === 'media-source' && r.kind === 'audio' && typeof r.audioLevel === 'number') level = Math.max(level, r.audioLevel); });
      setMicLevel(level);
      // On at once, off only after a moment of quiet (round 51): every pause between words was a
      // message to the host and a new call to everyone in the room — in a long call, a flood.
      const now = Date.now();
      if (level > 0.04) S.lastVoice = now;
      const speaking = level > 0.04 || (S.speaking && now - (S.lastVoice || 0) < 1300);
      if (speaking !== S.speaking) { S.speaking = speaking; localSpeaking(speaking); S.report({ speaking }); }
    } catch { /* */ }
  }, 200);   // 200 ms (round 56): my glow follows my voice, not 0.6 s behind
}

// ── public ──────────────────────────────────────────────────────────────
/**
 * Start the media for a call this phone just joined.
 * o: { roomId, me, meDevice, joinedAt, iceServers, call, send(to, toDevice, data), report(patch) }
 */
export async function startMedia(o) {
  const k = webrtc();
  if (!k) { set({ error: 'no_webrtc' }); return false; }
  if (S && S.roomId !== o.roomId) stopMedia();
  if (S?.roomId === o.roomId) { onCall(o.roomId, o.call); return true; }
  S = { ...o, peers: new Map(), queues: new Map(), joinedOf: new Map(), audio: null, video: null, screen: null, localStream: null, screenStream: null, speaking: false, wantMic: false, paused: false };
  set({ roomId: o.roomId, mic: false, cam: false, screen: false, remotes: {}, local: null, localScreen: null, error: null });
  // The microphone is NOT opened until you unmute (round 49): muted, nothing
  // records and nothing can be sent — whatever state anything else is in
  // (people heard someone "muted" who had just joined).
  onCall(o.roomId, o.call);
  watchLevel();
  return true;
}

export function stopMedia() {
  opening = null;
  if (!S) return;
  clearInterval(S.levelTimer);
  clearTimeout(S.unmutingTimer);
  setMicLevel(0);
  for (const key of [...S.peers.keys()]) closePeer(key);
  closeMic();
  try { S.video?.stop(); } catch { /* */ }
  try { S.screen?.stop(); } catch { /* */ }
  S = null;
  set({ roomId: null, local: null, localScreen: null, mic: false, cam: false, screen: false, remotes: {} });
}

/**
 * A voice message while in a call (round 47 K7): the call's microphone steps
 * aside (only one recorder gets the microphone) and comes back after.
 */
export async function pauseMicForRecording() {
  if (!S) return false;
  S.micBefore = !!S.wantMic;
  S.paused = true;
  await applyMic();          // the worker takes it off every connection and closes it
  return true;
}
export async function resumeMicAfterRecording() {
  if (!S?.paused) return;
  S.paused = false;
  S.wantMic = !!S.micBefore;
  await applyMic();
  S?.report?.({ mic: state.mic });
}

const MIC = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false };

/**
 * THE MICROPHONE (round 62) — one rule, kept in one place:
 *
 *   MUTED = THIS PHONE HAS NO MICROPHONE OPEN. Not "a silenced track", not "a track off the
 *   connection": the recording is stopped and released (the system's mic indicator goes out),
 *   no sender holds a track, and every audio sender's encoding is switched off.
 *
 * Before, mute and unmute were two functions that could run side by side: an unmute still
 * waiting for the microphone finished AFTER a mute and put the track back on every connection —
 * the phone showed (and told the host) "muted" and was heard. Now there is ONE intent
 * (`S.wantMic`) and ONE worker that makes the phone match it, one step at a time, re-reading the
 * intent after every wait. `state.mic` turns true only once the track really is on the
 * connections, and the host is told what the phone actually does.
 */
const WARM_MS = 2500;

/** Every audio sender of every connection (the slots' and any other). */
function audioSenders() {
  const out = new Set();
  for (const p of S?.peers.values() || []) {
    if (p.audioTx?.sender) out.add(p.audioTx.sender);
    for (const tx of p.pc?.getTransceivers?.() || []) {
      const kind = tx?.sender?.track?.kind || tx?.receiver?.track?.kind;
      if (kind === 'audio' && tx.sender) out.add(tx.sender);
    }
    for (const sn of p.pc?.getSenders?.() || []) if (sn?.track?.kind === 'audio') out.add(sn);
  }
  return [...out];
}

/** An audio sender's encoding on or off: off, nothing is encoded or sent whatever it holds. */
async function setSending(sender, on) {
  try {
    const params = sender.getParameters?.();
    if (!params?.encodings?.length) return;
    if (params.encodings.every(e => e.active === on)) return;
    params.encodings.forEach((e) => { e.active = on; });
    await sender.setParameters(params);
  } catch { /* a build without it: the track rule alone holds */ }
}

/** The recording stops and is let go. */
function closeMic() {
  if (S) { clearTimeout(S.warmTimer); S.warmTimer = null; }
  const tr = S?.audio;
  if (!tr) return;
  S.audio = null;
  try { tr.enabled = false; } catch { /* */ }
  try { tr.stop(); } catch { /* */ }
  try { tr.release?.(); } catch { /* */ }
}

/** Off every connection, encodings off, the microphone closed. */
async function silence() {
  const senders = audioSenders();
  await Promise.all(senders.map(async (sn) => {
    if (sn.track) { try { sn.track.enabled = false; } catch { /* */ } await sn.replaceTrack(null).catch(() => {}); }
    await setSending(sn, false);
  }));
  closeMic();
}

/** The one worker: the phone is made to match `S.wantMic`; a newer intent is picked up before it ends. */
let micWork = null;
function applyMic() {
  if (micWork) return micWork;
  const session = S;
  micWork = (async () => {
    try {
      for (let i = 0; i < 6 && S && S === session; i += 1) {
        const want = !!S.wantMic && !S.paused;
        if (!want) {
          if (state.mic) set({ mic: false });
          await silence();
          if (!S || S !== session) return;
          if (!S.wantMic || S.paused) break;
          continue;                               // unmuted while it was going quiet
        }
        const tr = S.audio || await openMic();
        if (!S || S !== session) return;
        if (!tr) { S.wantMic = false; set({ mic: false, error: 'no_microphone' }); await silence(); break; }
        if (!S.wantMic || S.paused) continue;     // muted while the microphone was opening: back to quiet
        clearTimeout(S.warmTimer); S.warmTimer = null;
        tr.enabled = true;
        await Promise.all([...S.peers.values()].filter(p => p.audioTx).map(async (p) => {
          await setSending(p.audioTx.sender, true);
          if (p.audioTx.sender.track !== tr) await p.audioTx.sender.replaceTrack(tr).catch(() => {});
        }));
        if (!S || S !== session) return;
        if (!S.wantMic || S.paused) continue;     // muted while it was being attached
        if (!state.mic) set({ mic: true });
        break;
      }
    } finally { micWork = null; }
    // An intent that changed in the last instant.
    if (S && S === session && (!!S.wantMic && !S.paused) !== state.mic) return applyMic();
    return undefined;
  })();
  return micWork;
}

/**
 * Unmute / mute. → whether the microphone is ON afterwards (what to tell the host).
 * While a voice message is recording the wish is kept and applied after it.
 */
export async function setMic(on) {
  if (!S) return false;
  S.wantMic = !!on;
  if (S.paused) { S.micBefore = !!on; return false; }
  if (on) {
    S.unmuting = true;
    clearTimeout(S.unmutingTimer);
    S.unmutingTimer = setTimeout(() => { if (S) S.unmuting = false; }, 4000);   // until the host shows it on
  } else {
    S.unmuting = false;
    if (state.mic) set({ mic: false });           // the button answers at once; the worker does the rest
  }
  await applyMic();
  return !!S && state.mic;
}

let opening = null;
async function openMic() {
  if (S?.audio) return S.audio;
  if (!opening) {
    const session = S;   // round 57: a microphone opened for one call never lands in the next
    opening = (async () => {
      try {
        const tr = (await webrtc().mediaDevices.getUserMedia(MIC)).getAudioTracks()[0] || null;
        if (tr) tr.enabled = false;               // silent until the worker attaches it
        if (S && S === session && tr) S.audio = tr; else { try { tr?.stop(); } catch { /* */ } return null; }
        return S.audio;
      } catch (e) { console.warn('[call] microphone', e?.message); return null; } finally { opening = null; }
    })();
  }
  return opening;
}

/**
 * The mic button is being pressed: the microphone starts opening NOW, so by the time the finger
 * lifts it is ready. Opened silenced, on no connection — and CLOSED again if the press did not
 * become an unmute within a moment (a finger that slid away must not leave a microphone open).
 */
export function prewarmMic() {
  if (!S || state.mic || S.wantMic || S.audio || S.paused) return;
  const session = S;
  openMic().then(() => {
    if (!S || S !== session) return;
    clearTimeout(S.warmTimer);
    S.warmTimer = setTimeout(() => { if (S && S === session && !S.wantMic && !micWork) closeMic(); }, WARM_MS);
  }).catch(() => {});
}

/** For tests and the call screen's own check: is anything of the microphone alive while muted? */
export function micLeaks() {
  if (!S || state.mic || S.wantMic) return 0;
  return audioSenders().filter(sn => sn.track).length + (S.audio && !S.warmTimer ? 1 : 0);
}

/** Every connection's video slots made to carry what they should now (videoFor). */
async function applyVideo() {
  await Promise.all([...S.peers.values()].flatMap(p => videoFor(p).filter(([tx]) => tx)
    .map(([tx, tr]) => (tx.sender.track === tr ? null : tx.sender.replaceTrack(tr).catch(() => {})))));
  await limitCamera();
  publishLocal();
}

/**
 * The camera, or the screen (round 139: each in its own place; turning one on leaves the other alone).
 * kind: 'cam' | 'screen'.
 */
async function putVideo(kind, track, stream) {
  const key = kind === 'screen' ? 'screen' : 'video';
  const sKey = kind === 'screen' ? 'screenStream' : 'localStream';
  try { if (S[key] && S[key] !== track) S[key].stop(); } catch { /* */ }
  S[key] = track;
  S[sKey] = stream;
  await applyVideo();
}

/**
 * Camera and screen together (round 139): the camera steps down (a face needs little) so the screen
 * — text that must stay readable — gets the bandwidth; back to normal when the screen stops.
 */
export const CAM_WITH_SCREEN_BPS = 300000;
async function limitCamera() {
  const both = !!(S?.video && S?.screen);
  await Promise.all([...(S?.peers.values() || [])].filter(p => p.videoTx && p.screenTx).map(async (p) => {
    try {
      const sn = p.videoTx.sender;
      const params = sn.getParameters?.();
      if (!params?.encodings?.length) return;
      const want = both ? CAM_WITH_SCREEN_BPS : undefined;
      if (params.encodings.every(e => e.maxBitrate === want)) return;
      params.encodings.forEach((e) => { if (want) e.maxBitrate = want; else delete e.maxBitrate; });
      await sn.setParameters(params);
    } catch { /* a build without it: both at full rate */ }
  }));
}

/** The cameras this phone has (round 48 C5): [{ id, label, facing }]. */
export async function listCameras() {
  const k = webrtc();
  if (!k) return [];
  try {
    const all = await k.mediaDevices.enumerateDevices();
    return (all || []).filter(d => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: d.label || '', facing: d.facing || (i === 0 ? 'front' : 'environment') }));
  } catch { return []; }
}

export async function setCam(on, deviceId = null) {
  const k = webrtc();
  if (!k || !S) return false;
  if (!on) { if (state.cam) await putVideo('cam', null, null); set({ cam: false }); return true; }
  try {
    const video = deviceId ? { deviceId, width: 640, height: 480, frameRate: 24 } : { facingMode: state.front ? 'user' : 'environment', width: 640, height: 480, frameRate: 24 };
    const s = await k.mediaDevices.getUserMedia({ audio: false, video });
    if (deviceId) S.cameraId = deviceId;
    await putVideo('cam', s.getVideoTracks()[0], s);
    set({ cam: true });
    return true;
  } catch (e) { console.warn('[call] camera', e?.message); failedWith('cam', e); return false; }
}

export function switchCamera() {
  if (!state.cam || !S?.video?._switchCamera) return;
  S.video._switchCamera();
  set({ front: !state.front });
}

/** Share the screen (Android asks first; WebRTC's own foreground service runs while it is shared). */
export async function setScreen(on) {
  const k = webrtc();
  if (!k || !S) return false;
  if (!on) { if (state.screen) await putVideo('screen', null, null); set({ screen: false }); return true; }
  try {
    const s = await k.mediaDevices.getDisplayMedia();
    const track = s.getVideoTracks()[0];
    track?.addEventListener?.('ended', () => { if (state.screen) { setScreen(false); S?.report({ screen: false }); } });
    await putVideo('screen', track, s);
    set({ screen: true });
    return true;
  } catch (e) { console.warn('[call] screen', e?.message); failedWith('screen', e); return false; }
}

export const platformScreenShare = Platform.OS === 'android';

setCallEngine({ onSignal, onCall, stop: () => stopMedia() });
export const __onCall = onCall;

/** This device's call microphone (round 86: live captions write it down on the web), or null. */
// The Linux app's microphone lives in its Rust side (round 134): no web audio graph can read it.
export const micTrack = () => (S && !S.paused && !S.audio?.__native ? S.audio : null);
