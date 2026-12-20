/**
 * CALLS IN THE LINUX APP (round 134). WebKitGTK as the distributions build it has no WebRTC, so the
 * desktop app's Rust side does it (desktop/src-tauri/src/calls) and this is the browser API in front
 * of it — just the part the call engine uses (services/calls/mediaEngine.js, unchanged): peer
 * connections with transceivers, senders, perfect negotiation, ICE; the microphone; the others'
 * voices (played by the app itself, muted per person through track.enabled).
 *
 * Round 135: video too — the camera (getUserMedia({ video })) and the screen (getDisplayMedia, the
 * desktop's own picker), sent as VP8; the others' pictures arrive as small JPEGs on one raw channel
 * and RTCView draws them on a canvas (stream URLs "vxnative:<picture id>").
 */
import { invoke, listen, channel, isDesktop, desktopInfo } from '../desktop';

/** The Linux desktop app (where the webview has no WebRTC of its own). */
export const nativeCallsAvailable = () => isDesktop() && desktopInfo()?.os === 'linux';

/**
 * Round 139: the microphone and speakers chosen in Settings → Calls (cpal ids; none = the system's).
 * Told to the engine before it opens either — it only moves streams over when the choice changed.
 */
let chosen = { mic: null, speakers: null };
export function setAudioChoice(mic, speakers) {
  chosen = { mic: mic || null, speakers: speakers || null };
  return invoke('rtc_audio_choose', { input: chosen.mic, output: chosen.speakers }).catch(() => {});
}
/** The computer's microphones and speakers: { inputs: [{ id, name }], outputs: [...], input, output }. */
export const audioDevices = () => invoke('rtc_audio_devices').catch(() => ({ inputs: [], outputs: [] }));
const applyChoice = () => invoke('rtc_audio_choose', { input: chosen.mic, output: chosen.speakers }).catch(() => {});

const pcs = new Map();
let unlisten = null;
function ensureListening() {
  if (unlisten) return;
  unlisten = listen('vx-rtc', (e) => {
    if (!e) return;
    if (e.type === 'deviceerror') { console.warn('[call] sound device', e.error); return; }
    if (e.type === 'localended') { const t = localVideo.get(e.track); if (t && t.readyState !== 'ended') { t.readyState = 'ended'; localVideo.delete(e.track); t._dispatch('ended'); for (const pc of pcs.values()) pc._syncSenders(); } return; }
    pcs.get(e.pc)?._event(e);
  });
}

class Events {
  constructor() { this._l = new Map(); }
  addEventListener(type, fn) { if (!this._l.has(type)) this._l.set(type, new Set()); this._l.get(type).add(fn); }
  removeEventListener(type, fn) { this._l.get(type)?.delete(fn); }
  _dispatch(type, ev = {}) {
    const e = { type, target: this, ...ev };
    try { this[`on${type}`]?.(e); } catch (err) { console.warn('[call]', type, err?.message); }
    for (const fn of [...(this._l.get(type) || [])]) { try { fn(e); } catch (err) { console.warn('[call]', type, err?.message); } }
  }
}

let trackN = 0;
/** A track: the microphone (local) or someone's voice (remote: enabled = heard here). */
export class NativeTrack extends Events {
  constructor(kind, id, { remote = false } = {}) {
    super();
    this.kind = kind; this.id = id || `vx-track-${trackN += 1}`; this.remote = remote; this.__native = true;
    this.readyState = 'live'; this.muted = false; this._enabled = true;
  }
  get enabled() { return this._enabled; }
  set enabled(v) {
    const on = !!v;
    if (on === this._enabled) return;
    this._enabled = on;
    if (this.remote) invoke('rtc_remote_enabled', { track: this.id, on }).catch(() => {});
    else for (const pc of pcs.values()) pc._syncSenders();   // a silenced microphone sends nothing
  }
  stop() {
    if (this.readyState === 'ended') return;
    this.readyState = 'ended';
    if (!this.remote && this.kind === 'audio') micTrackStopped(this);
    if (!this.remote && this.kind === 'video') { localVideo.delete(this.id); invoke('rtc_video_close', { id: this.id }).catch(() => {}); }
    for (const pc of pcs.values()) pc._syncSenders();
  }
  release() { this.stop(); }
  getSettings() { return {}; }
}

let streamN = 0;
export class NativeStream {
  constructor(tracks = []) { this.id = `vx-stream-${streamN += 1}`; this._t = [...tracks]; this.active = true; }
  getTracks() { return [...this._t]; }
  getAudioTracks() { return this._t.filter(t => t.kind === 'audio'); }
  getVideoTracks() { return this._t.filter(t => t.kind === 'video'); }
  addTrack(t) { if (!this._t.includes(t)) this._t.push(t); }
  removeTrack(t) { this._t = this._t.filter(x => x !== t); }
  /** A picture to show → "vxnative:<its id>" for RTCView; none → null. */
  toURL() {
    const v = this._t.find(t => t.kind === 'video' && t.readyState !== 'ended');
    return v ? `vxnative:${v.id}` : null;
  }
  release() { this._t.forEach(t => t.stop()); }
}

class NativeSender {
  constructor(pc, tx, track) { this._pc = pc; this._tx = tx; this.track = track || null; this._active = true; }
  async replaceTrack(track) {
    this.track = track || null;
    await this._pc._syncSender(this);
  }
  getParameters() { return { encodings: [{ active: this._active }] }; }
  async setParameters(p) {
    const on = p?.encodings?.[0]?.active;
    if (typeof on === 'boolean') this._active = on;
    await this._pc._syncSender(this);
  }
  /** Does this slot carry the live, switched-on microphone? */
  _mic() { const t = this.track; return !!(t && t.kind === 'audio' && !t.remote && t.readyState === 'live' && t.enabled); }
  /** The picture this (video) slot carries: its id, or '' for none. */
  _source() { const t = this.track; return t && t.kind === 'video' && !t.remote && t.readyState === 'live' && t.enabled ? t.id : ''; }
  /** What the Rust side needs for this slot. */
  _args() { return this._tx.kind === 'video' ? { active: this._active, source: this._source() } : { mic: this._mic(), active: this._active }; }
}

class NativeTransceiver {
  constructor(pc, kind, direction, track) {
    this._pc = pc; this.kind = kind; this.index = null; this.mid = null; this._direction = direction || 'sendrecv';
    this.sender = new NativeSender(pc, this, track);
    this.receiver = { track: new NativeTrack(kind, null, { remote: true }), _placeholder: true };
  }
  get direction() { return this._direction; }
  set direction(d) {
    if (d === this._direction) return;
    this._direction = d;
    this._pc._run(async () => { if (this.index != null) this._pc._apply(await invoke('rtc_direction', { id: this._pc._id, index: this.index, direction: d })); });
  }
  get currentDirection() { return this._direction; }
  stop() {}
}

let pcN = 0;
export class NativePeerConnection extends Events {
  constructor(config = {}) {
    super();
    ensureListening();
    this._id = `pc${Date.now().toString(36)}${(pcN += 1)}`;
    this._tx = [];
    this.signalingState = 'stable'; this.connectionState = 'new'; this.iceConnectionState = 'new';
    this.localDescription = null; this.remoteDescription = null;
    this._firstMid = null; this._closed = false;
    pcs.set(this._id, this);
    const iceServers = (config.iceServers || []).map(s => ({ urls: s.urls, username: s.username, credential: s.credential }));
    this._q = applyChoice().then(() => invoke('rtc_new', { id: this._id, iceServers }));
  }

  /** Operations run one after another, like a browser's operations chain. */
  _run(fn) {
    const next = this._q.catch(() => {}).then(() => { if (this._closed) throw Object.assign(new Error('closed'), { name: 'InvalidStateError' }); return fn(); });
    this._q = next.catch(() => {});
    return next;
  }

  /** The transceivers as the Rust side lists them: new ones (an offer's) appear here. */
  _apply(list) {
    for (const x of list || []) {
      let tx = this._tx.find(t => t.index === x.index);
      if (!tx) {
        tx = this._tx.find(t => t.index == null && t.kind === x.kind);
        if (!tx) { tx = new NativeTransceiver(this, x.kind, x.direction, null); this._tx.push(tx); }
        tx.index = x.index;
      }
      tx.mid = x.mid ?? tx.mid;
      tx._direction = x.direction || tx._direction;
    }
  }

  _setSignaling(s) {
    if (!s || s === this.signalingState) return;
    this.signalingState = s;
    this._dispatch('signalingstatechange');
  }

  addTransceiver(trackOrKind, init = {}) {
    const track = typeof trackOrKind === 'string' ? null : trackOrKind;
    const kind = track ? track.kind : trackOrKind;
    const tx = new NativeTransceiver(this, kind, init.direction || 'sendrecv', track);
    this._tx.push(tx);
    this._run(async () => {
      const list = await invoke('rtc_add_transceiver', { id: this._id, kind, direction: tx._direction, mic: tx.sender._mic(), active: tx.sender._active });
      const last = list[list.length - 1];
      if (last) tx.index = last.index;
      this._apply(list);
      if (kind === 'video' && tx.sender._source()) await invoke('rtc_sender', { id: this._id, index: tx.index, ...tx.sender._args() });
    });
    return tx;
  }

  addTrack(track) { return this.addTransceiver(track, { direction: 'sendrecv' }).sender; }

  getTransceivers() { return [...this._tx]; }
  getSenders() { return this._tx.map(t => t.sender); }
  getReceivers() { return this._tx.map(t => t.receiver); }

  async _syncSender(sender) {
    if (this._closed) return;
    await this._run(async () => {
      const tx = sender._tx;
      if (tx.index == null) return;
      await invoke('rtc_sender', { id: this._id, index: tx.index, ...sender._args() });
    }).catch(() => {});
  }
  _syncSenders() { for (const t of this._tx) this._syncSender(t.sender); }

  async createOffer() { throw Object.assign(new Error('use setLocalDescription()'), { name: 'NotSupportedError' }); }

  /** setLocalDescription() with no argument (what mediaEngine does): an answer to an offer, else an offer. */
  setLocalDescription() {
    return this._run(async () => {
      const d = await invoke('rtc_set_local', { id: this._id });
      this.localDescription = { type: d.type, sdp: d.sdp };
      this._firstMid = (/^a=mid:(\S+)/m.exec(d.sdp) || [])[1] ?? this._firstMid;
      this._apply(d.transceivers);
      this._setSignaling(d.signaling);
      // Each slot's microphone and encoding, now that the slots have their indexes.
      for (const t of this._tx) if (t.index != null) await invoke('rtc_sender', { id: this._id, index: t.index, ...t.sender._args() }).catch(() => {});
    });
  }

  setRemoteDescription(desc) {
    return this._run(async () => {
      if (!desc?.type || desc.type === 'rollback') { this._setSignaling('stable'); return; }
      const d = await invoke('rtc_set_remote', { id: this._id, kind: desc.type, sdp: desc.sdp });
      this.remoteDescription = { type: desc.type, sdp: desc.sdp };
      this._apply(d.transceivers);
      this._setSignaling(d.signaling);
    });
  }

  addIceCandidate(c) {
    if (!c?.candidate) return Promise.resolve();
    return this._run(() => invoke('rtc_add_ice', { id: this._id, candidate: c.candidate, sdpMid: c.sdpMid ?? null, sdpMlineIndex: c.sdpMLineIndex ?? null }));
  }

  restartIce() { this._run(() => invoke('rtc_restart_ice', { id: this._id })).catch(() => {}); }

  /** The microphone's level (for "speaking"): media-source audioLevel, as a browser reports it. */
  async getStats() {
    const level = await invoke('rtc_mic_level').catch(() => 0);
    return new Map([['mic', { id: 'mic', type: 'media-source', kind: 'audio', audioLevel: level }]]);
  }

  close() {
    if (this._closed) return;
    this._closed = true;
    this.connectionState = 'closed'; this.signalingState = 'closed';
    pcs.delete(this._id);
    for (const t of this._tx) if (!t.receiver._placeholder) t.receiver.track.readyState = 'ended';
    invoke('rtc_close', { id: this._id }).catch(() => {});
  }

  _event(e) {
    switch (e.type) {
      case 'negotiationneeded':
        // As a browser: only once the operations in hand are done, and only while stable.
        this._q.then(() => { if (!this._closed && this.signalingState === 'stable') this._dispatch('negotiationneeded'); });
        break;
      case 'icecandidate':
        this._dispatch('icecandidate', { candidate: { candidate: e.candidate, sdpMid: this._firstMid ?? '0', sdpMLineIndex: e.sdpMLineIndex ?? 0 } });
        break;
      case 'connectionstate':
        this.connectionState = e.state; this.iceConnectionState = e.state;
        this._dispatch('connectionstatechange'); this._dispatch('iceconnectionstatechange');
        break;
      case 'signalingstate':
        if (!this._closed) this._setSignaling(e.state);
        break;
      case 'track': {
        const track = new NativeTrack(e.kind || 'audio', e.track, { remote: true });
        // Round 139: the slot it came in on (a camera and a screen are two video slots); an engine that
        // doesn't say: the first free one of its kind, as before.
        const tx = (e.index != null && this._tx.find(t => t.index === e.index && t.kind === track.kind))
          || this._tx.find(t => t.kind === track.kind && t.receiver._placeholder) || null;
        if (tx) tx.receiver = { track };
        const stream = new NativeStream([track]);
        this._dispatch('track', { track, streams: [stream], receiver: tx?.receiver || { track }, transceiver: tx });
        break;
      }
      case 'trackended':
        for (const t of this._tx) {
          const tr = t.receiver.track;
          if (tr.id === e.track && tr.readyState !== 'ended') { tr.readyState = 'ended'; tr._dispatch('ended'); }
        }
        break;
      default:
    }
  }
}

// ── the microphone ──────────────────────────────────────────────────────
const micTracks = new Set();
function micTrackStopped(t) {
  micTracks.delete(t);
  if (!micTracks.size) invoke('rtc_mic_close').catch(() => {});
}

// ── cameras and screens (round 135) ──
const localVideo = new Map();
const failed = (e, name) => Object.assign(new Error(String(e?.message || e)), { name });

export const mediaDevices = {
  async getUserMedia(c = {}) {
    if (!c.audio && !c.video) throw Object.assign(new Error('nothing asked for'), { name: 'TypeError' });
    const tracks = [];
    if (c.audio) {
      await applyChoice();
      try { await invoke('rtc_mic_open'); } catch (e) { throw failed(e, 'NotFoundError'); }
      const t = new NativeTrack('audio', null);
      micTracks.add(t);
      tracks.push(t);
    }
    if (c.video) {
      const device = typeof c.video === 'object' && typeof c.video.deviceId === 'string' ? c.video.deviceId : null;
      let id;
      try { id = await invoke('rtc_cam_open', { device }); } catch (e) { tracks.forEach(t => t.stop()); throw failed(e, 'NotFoundError'); }
      const t = new NativeTrack('video', id);
      localVideo.set(id, t);
      tracks.push(t);
    }
    return new NativeStream(tracks);
  },
  /** The desktop's own picker (the ScreenCast portal) asks what to share. */
  async getDisplayMedia() {
    let id;
    try { id = await invoke('rtc_screen_open'); } catch (e) { throw failed(e, /cancel/i.test(String(e)) ? 'NotAllowedError' : 'NotSupportedError'); }
    const t = new NativeTrack('video', id);
    localVideo.set(id, t);
    return new NativeStream([t]);
  },
  async enumerateDevices() {
    const cams = await invoke('rtc_cameras').catch(() => []);
    return [
      { kind: 'audioinput', deviceId: 'default', label: '', groupId: '' },
      { kind: 'audiooutput', deviceId: 'default', label: '', groupId: '' },
      ...(cams || []).map(c => ({ kind: 'videoinput', deviceId: c.id, label: c.label || '', groupId: '' })),
    ];
  },
  addEventListener() {}, removeEventListener() {},
};

// ── pictures for RTCView: one raw channel, [id length][id][JPEG] each ──
const frameSubs = new Map();
let sinkOn = false;
function ensureFrames() {
  if (sinkOn) return;
  sinkOn = true;
  const decoder = new TextDecoder();
  const ch = channel((buf) => {
    const u8 = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf?.buffer || buf || []);
    if (u8.length < 3) return;
    const n = u8[0];
    const id = decoder.decode(u8.subarray(1, 1 + n));
    const subs = frameSubs.get(id);
    if (!subs?.size) return;
    const jpeg = u8.subarray(1 + n);
    for (const cb of subs) { try { cb(jpeg); } catch { /* a view's own problem */ } }
  });
  invoke('rtc_video_sink', { onFrame: ch }).catch(() => { sinkOn = false; });
}

/** Pictures of `id` (a camera, a screen, someone's video) → cb(JPEG bytes). → unsubscribe. */
export function subscribeFrames(id, cb) {
  ensureFrames();
  if (!frameSubs.has(id)) frameSubs.set(id, new Set());
  frameSubs.get(id).add(cb);
  return () => { const s = frameSubs.get(id); s?.delete(cb); if (s && !s.size) frameSubs.delete(id); };
}

/**
 * How big each view of a picture is on screen, in device pixels (round 137 — "the quality of
 * screensharing … is horrible"): the engine makes each picture the size of its biggest view, so a
 * shared screen on the stage arrives at full resolution and a small tile costs little. Sizes are
 * rounded to 16 px steps and sent once they settle. → forget (when the view goes).
 */
const viewSizes = new Map();   // id → Map(token → [w, h])
const viewSent = new Map();    // id → "w×h" last sent
let viewTimer = null;
export function biggestView(sizes) {
  let w = 0; let h = 0;
  for (const [vw, vh] of sizes) { if (vw * vh > w * h) { w = vw; h = vh; } }
  return [Math.round(w / 16) * 16, Math.round(h / 16) * 16];
}
function flushViews() {
  viewTimer = null;
  const ids = new Set([...viewSizes.keys(), ...viewSent.keys()]);
  for (const id of ids) {
    const sizes = viewSizes.get(id);
    const [w, h] = sizes?.size ? biggestView(sizes.values()) : [0, 0];
    const key = `${w}x${h}`;
    if (viewSent.get(id) === key) continue;
    if (w && h) viewSent.set(id, key); else viewSent.delete(id);
    invoke('rtc_video_view', { id, w, h }).catch(() => {});
  }
}
export function setViewSize(id, token, w, h) {
  if (!viewSizes.has(id)) viewSizes.set(id, new Map());
  const m = viewSizes.get(id);
  if (w > 0 && h > 0) m.set(token, [Math.min(4096, Math.round(w)), Math.min(4096, Math.round(h))]); else m.delete(token);
  if (!m.size) viewSizes.delete(id);
  if (!viewTimer) viewTimer = setTimeout(flushViews, 150);
  return () => setViewSize(id, token, 0, 0);
}

/** For the tests: the connections alive, the microphone tracks open, cameras/screens open, views. */
export const __state = () => ({ pcs: pcs.size, mics: micTracks.size, video: localVideo.size, views: frameSubs.size, sized: viewSizes.size });
