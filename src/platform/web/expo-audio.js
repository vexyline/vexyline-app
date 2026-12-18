/**
 * expo-audio on the web, with the Linux app's own player (round 137 — "listening to audio doesn't
 * work in desktop version on linux … the audio doesn't start"). WebKitGTK plays sound through
 * GStreamer; without its plugins (gst-plugins-good is optional on Arch) every player stays silent.
 * In the Linux app a player is the app's: the file's bytes go to desktop/src-tauri/src/calls/player.rs,
 * which decodes (WAV, MP3, AAC/M4A, Vorbis, FLAC) and plays them itself. Everywhere else — and for
 * what the app can't read — expo-audio's own web player, unchanged.
 */
import * as real from 'expo-audio/build/index';
import { invoke } from '../desktop';
import { nativeCallsAvailable } from '../desktop/nativeRtc';

export * from 'expo-audio/build/index';

const g = globalThis;

/** The address of a player's source: { uri }, a string, or a bundled asset (require()). */
export function sourceUri(source) {
  if (!source) return null;
  if (typeof source === 'string') return source;
  if (typeof source === 'object' && typeof source.uri === 'string') return source.uri;
  if (typeof source === 'number') {
    try {
      // eslint-disable-next-line global-require
      const { Asset } = require('expo-asset');
      return Asset.fromModule(source).uri || null;
    } catch { return null; }
  }
  return null;
}

/**
 * A file's bytes (round 138 — "the audio is still not starting … from the artifact screen", "the play
 * button [of the docked player] doesn't do a thing"): the app's own files are read from its storage
 * first — a blob: address from an earlier run is dead, the file it named is not; then the network.
 */
export async function bytesFor(uri) {
  if (/^(file:|blob:)/.test(uri)) {
    try {
      // eslint-disable-next-line global-require
      const { File } = require('expo-file-system');
      const f = new File(uri);
      if (typeof f.loaded === 'function') await f.loaded();
      if (typeof f.bytesSync === 'function') { try { const b = f.bytesSync(); if (b?.length) return b; } catch { /* not kept here */ } }
    } catch { /* not one of ours */ }
  }
  const r = await g.fetch(uri);
  if (!r.ok) throw new Error(`http ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

const live = new Map();   // native id → player (for the shared poll)
let pollTimer = null;
function poll() {
  pollTimer = null;
  const ids = [...live.keys()];
  if (!ids.length) return;
  invoke('audio_state', { ids }).then((list) => {
    for (const st of list || []) live.get(st.id)?._state(st);
  }).catch(() => {}).finally(() => {
    if ([...live.values()].some(p => p.playing || p._wantPlay)) pollTimer = setTimeout(poll, 250);
  });
}
const kick = () => { if (!pollTimer) pollTimer = setTimeout(poll, 60); };

/**
 * The expo-audio player's surface the app uses: play / pause / seekTo / remove, currentTime,
 * duration, playing, isLoaded, volume, loop, addListener('playbackStatusUpdate'), and the lock-screen
 * call (a no-op here). Falls back to expo-audio's own player when the app can't read the file.
 */
export class NativeAudioPlayer {
  constructor(source, options = {}, fallback) {
    this.currentTime = 0; this.duration = 0; this.playing = false; this.isLoaded = false;
    this._vol = 1; this._loop = false; this._wantPlay = false; this._seek = null;
    this._subs = new Set(); this._id = null; this._gone = false; this._inner = null;
    this._fallback = fallback; this._interval = options.updateInterval || 250;
    this._load(source);
  }
  async _load(source) {
    try {
      const uri = sourceUri(source);
      if (!uri) throw new Error('no source');
      const bytes = await bytesFor(uri);
      const { id, duration } = await invoke('audio_load', bytes);
      if (this._gone) { invoke('audio_ctl', { id, op: 'close' }).catch(() => {}); return; }
      this._id = id; this.duration = duration; this.isLoaded = true;
      live.set(id, this);
      if (this._vol !== 1) this._ctl('volume', this._vol);
      if (this._loop) this._ctl('loop', 1);
      if (this._seek != null) { this._ctl('seek', this._seek); this.currentTime = this._seek; this._seek = null; }
      this._emit();
      if (this._wantPlay) this.play();
    } catch (e) {
      // Not one the app reads (or too long): the webview's own player.
      try { g.console?.warn?.('[audio] the app\'s player could not take it:', String(e?.message || e)); } catch { /* */ }
      if (this._gone) return;
      try {
        this._inner = this._fallback?.() || null;
        if (this._inner) {
          this._inner.volume = this._vol; this._inner.loop = this._loop;
          this._innerSub = this._inner.addListener?.('playbackStatusUpdate', (st) => {
            this.currentTime = st.currentTime ?? this._inner.currentTime ?? 0; this.duration = st.duration ?? this._inner.duration ?? 0;
            this.playing = !!st.playing; this.isLoaded = !!st.isLoaded;
            this._subs.forEach(f => { try { f(st); } catch { /* the listener's */ } });
          });
          if (this._wantPlay) this._inner.play();
          return;
        }
      } catch { /* none either */ }
      this._emit({ isLoaded: false, error: String(e?.message || e) });
    }
  }
  _ctl(op, value) { if (this._id != null) return invoke('audio_ctl', { id: this._id, op, value: value ?? null }).catch(() => {}); return Promise.resolve(); }
  _state(st) {
    const was = this.playing;
    this.currentTime = st.position; this.duration = st.duration; this.playing = st.playing;
    const finished = st.ended && was;
    if (st.playing) this._wantPlay = false;
    this._emit({ didJustFinish: finished });
  }
  _emit(extra = {}) {
    const st = { id: this._id, isLoaded: this.isLoaded, playing: this.playing, currentTime: this.currentTime, duration: this.duration, isBuffering: !this.isLoaded && this._wantPlay, didJustFinish: false, loop: this._loop, ...extra };
    this._subs.forEach(f => { try { f(st); } catch { /* the listener's */ } });
  }
  play() {
    if (this._inner) return this._inner.play();
    this._wantPlay = true;
    if (this._id == null) return undefined;
    this.playing = true;
    this._ctl('play'); kick();
    this._emit();
    return undefined;
  }
  pause() {
    if (this._inner) return this._inner.pause();
    this._wantPlay = false; this.playing = false;
    this._ctl('pause');
    this._emit();
    return undefined;
  }
  async seekTo(sec) {
    if (this._inner) return this._inner.seekTo(sec);
    const s = Math.max(0, Number(sec) || 0);
    if (this._id == null) { this._seek = s; return; }
    this.currentTime = s;
    await this._ctl('seek', s);
    this._emit();
  }
  get volume() { return this._vol; }
  set volume(v) { this._vol = Math.max(0, Math.min(1, Number(v) || 0)); if (this._inner) this._inner.volume = this._vol; else this._ctl('volume', this._vol); }
  get loop() { return this._loop; }
  set loop(on) { this._loop = !!on; if (this._inner) this._inner.loop = this._loop; else this._ctl('loop', this._loop ? 1 : 0); }
  addListener(event, fn) {
    if (event !== 'playbackStatusUpdate') return { remove() {} };
    this._subs.add(fn);
    return { remove: () => this._subs.delete(fn) };
  }
  setActiveForLockScreen() {}
  updateLockScreenMetadata() {}
  clearLockScreenControls() {}
  setPlaybackRate(rate) { this._inner?.setPlaybackRate?.(rate); }
  replace(source) { this.remove(); this._gone = false; this.isLoaded = false; this._id = null; this._load(source); }
  remove() {
    this._gone = true;
    this._innerSub?.remove?.();
    try { this._inner?.remove?.(); } catch { /* gone */ }
    this._inner = null;
    if (this._id != null) { live.delete(this._id); this._ctl('close'); this._id = null; }
    this._subs.clear();
  }
  release() { this.remove(); }
}

/** expo-audio's createAudioPlayer — the app's own player in the Linux app. */
export function createAudioPlayer(source, options) {
  if (!nativeCallsAvailable()) return real.createAudioPlayer(source, options);
  return new NativeAudioPlayer(source, options, () => real.createAudioPlayer(source, options));
}

export default real.default;
