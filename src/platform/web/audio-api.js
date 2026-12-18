/**
 * WEB stand-in for react-native-audio-api (round 64): it mirrors the Web Audio API, which the browser
 * has natively — hand over the browser's own classes.
 */
import { invoke, channel } from '../desktop';
import { nativeCallsAvailable } from '../desktop/nativeRtc';

const g = globalThis;
/**
 * Round 134: the Linux app's webview has no getUserMedia (WebKitGTK built without media capture) —
 * the app's own microphone (Rust, the same one calls use: echo cancelled, noise suppressed) records.
 */
const nativeMic = () => !g.navigator?.mediaDevices?.getUserMedia && nativeCallsAvailable();
export const AudioContext = g.AudioContext || g.webkitAudioContext;
export const OfflineAudioContext = g.OfflineAudioContext;
export const AudioBuffer = g.AudioBuffer;
export const GainNode = g.GainNode;
export const OscillatorNode = g.OscillatorNode;
export const AudioBufferSourceNode = g.AudioBufferSourceNode;
export const AnalyserNode = g.AnalyserNode;
/** Asks the browser for the microphone (the permission prompt), then lets it go. */
async function askMic() {
  if (nativeMic()) return 'Granted';   // the system's own sound settings decide on Linux
  try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); return 'Granted'; } catch { return 'Denied'; }
}
async function micState() {
  if (nativeMic()) return 'Granted';
  try { const p = await navigator.permissions.query({ name: 'microphone' }); return p.state === 'granted' ? 'Granted' : p.state === 'denied' ? 'Denied' : 'Undetermined'; } catch { return 'Undetermined'; }
}
export const AudioManager = { setAudioSessionOptions() {}, setLockScreenInfo() {}, resetLockScreenInfo() {}, enableRemoteCommand() {}, observeAudioInterruptions() {}, getDevicePreferredSampleRate: () => 48000, requestRecordingPermissions: askMic, checkRecordingPermissions: micState, addSystemEventListener: () => ({ remove() {} }) };

/** Samples at `ratio` times the wanted rate → the wanted rate (linear; fine for speech). Pure — tested. */
export function resample(input, ratio) {
  if (!ratio || Math.abs(ratio - 1) < 1e-6) return Float32Array.from(input);
  const n = Math.floor(input.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio; const a = Math.floor(x); const f = x - a;
    out[i] = (input[a] ?? 0) * (1 - f) + (input[Math.min(a + 1, input.length - 1)] ?? 0) * f;
  }
  return out;
}

/**
 * The phone's recorder (react-native-audio-api AudioRecorder) on the browser's microphone (round 65):
 * onAudioReady({ sampleRate, bufferLength, channelCount }, cb) then start() → cb({ buffer, numFrames })
 * every bufferLength samples, mono Float32 at the asked rate (the browser resamples). Voice messages
 * and dictation use it unchanged.
 */
export class AudioRecorder {
  constructor() { this.available = !!(globalThis.navigator?.mediaDevices?.getUserMedia && AudioContext) || nativeMic(); this.opts = null; this.cb = null; }
  onAudioReady(opts, cb) { this.opts = { sampleRate: 16000, bufferLength: 1600, ...opts }; this.cb = cb; }
  clearOnAudioReady() { this.cb = null; }
  async start() {
    const { sampleRate, bufferLength } = this.opts || { sampleRate: 16000, bufferLength: 1600 };
    if (nativeMic()) return this.startNative(sampleRate, bufferLength);
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    // Chrome resamples the microphone to the asked rate; Firefox refuses a microphone in a context of
    // another rate — then the context keeps the device's rate and the samples are resampled here.
    let src;
    try { this.ctx = new AudioContext({ sampleRate }); src = this.ctx.createMediaStreamSource(this.stream); }
    catch { try { this.ctx?.close(); } catch { /* gone */ } this.ctx = new AudioContext(); src = this.ctx.createMediaStreamSource(this.stream); }
    const ratio = this.ctx.sampleRate / sampleRate;
    const node = this.ctx.createScriptProcessor(4096, 1, 1);
    let pending = new Float32Array(0);
    node.onaudioprocess = (e) => {
      const input = resample(e.inputBuffer.getChannelData(0), ratio);
      const joined = new Float32Array(pending.length + input.length);
      joined.set(pending); joined.set(input, pending.length);
      let at = 0;
      while (joined.length - at >= bufferLength) {
        const chunk = joined.slice(at, at + bufferLength);
        at += bufferLength;
        try { this.cb?.({ buffer: { sampleRate, length: chunk.length, numberOfChannels: 1, getChannelData: () => chunk }, numFrames: chunk.length, when: this.ctx.currentTime }); } catch { /* the listener's own problem */ }
      }
      pending = joined.slice(at);
    };
    // A silent sink keeps the processor running without playing the microphone back.
    const mute = this.ctx.createGain(); mute.gain.value = 0;
    src.connect(node); node.connect(mute); mute.connect(this.ctx.destination);
    this.node = node;
    return true;
  }
  /** The Linux app: chunks of 16-bit PCM from the app's own microphone, same callback shape. */
  async startNative(sampleRate, bufferLength) {
    const t0 = Date.now();
    const ch = channel((b64) => {
      const chunk = pcm16ToFloat(b64);
      try { this.cb?.({ buffer: { sampleRate, length: chunk.length, numberOfChannels: 1, getChannelData: () => chunk }, numFrames: chunk.length, when: (Date.now() - t0) / 1000 }); } catch { /* the listener's own problem */ }
    });
    this.recId = await invoke('rec_start', { rate: sampleRate, chunk: bufferLength, onData: ch });
    return true;
  }
  stop() {
    if (this.recId != null) { const id = this.recId; this.recId = null; invoke('rec_stop', { id }).catch(() => {}); }
    try { this.node?.disconnect(); } catch { /* gone */ }
    try { this.stream?.getTracks().forEach(t => t.stop()); } catch { /* gone */ }
    try { this.ctx?.close(); } catch { /* gone */ }
    this.node = null; this.stream = null; this.ctx = null;
  }
}
/** base64 of 16-bit little-endian samples → Float32 in [-1, 1]. Pure — tested. */
export function pcm16ToFloat(b64) {
  const bin = g.atob ? g.atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const out = new Float32Array(bin.length >> 1);
  for (let i = 0; i < out.length; i += 1) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 0x8000) v -= 0x10000;
    out[i] = v / 32768;
  }
  return out;
}
export default { AudioContext, OfflineAudioContext, AudioManager, AudioRecorder };
