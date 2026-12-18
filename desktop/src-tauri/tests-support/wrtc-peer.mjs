// A browser's WebRTC (libwebrtc, through @roamhq/wrtc) for the Linux call engine's interop test
// (round 134 — src/calls/tests.rs, run with VX_WRTC_PEER=<this file> and @roamhq/wrtc installed
// next to it or in NODE_PATH). One JSON object per line on stdin / stdout.
//
// It behaves like mediaEngine.js in a browser: as the offerer an audio and a video transceiver
// (sendrecv); as the answerer it takes the offered audio slot and puts its "microphone" in it.
// Its microphone plays a 440 Hz tone; it reports how loud what it hears is.
import { createRequire } from 'node:module';
import readline from 'node:readline';

const require = createRequire(import.meta.url);
const { RTCPeerConnection, nonstandard } = require('@roamhq/wrtc');

const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const pc = new RTCPeerConnection({ iceServers: [] });
const source = new nonstandard.RTCAudioSource();
const mic = source.createTrack();
// Round 135: a camera too (a moving gradient), and a count of the pictures that arrive.
const vsource = new nonstandard.RTCVideoSource();
const cam = vsource.createTrack();
let heard = 0;
let frames = 0;
let pictures = 0;
let pictureSize = '';

pc.onicecandidate = ({ candidate }) => { if (candidate) out({ type: 'candidate', candidate: candidate.candidate, sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex }); };
pc.onconnectionstatechange = () => out({ type: 'state', state: pc.connectionState });
pc.ontrack = ({ track }) => {
  if (track.kind === 'video') {
    const vs = new nonstandard.RTCVideoSink(track);
    vs.onframe = ({ frame }) => { pictures += 1; pictureSize = `${frame.width}x${frame.height}`; };
    return;
  }
  if (track.kind !== 'audio') return;
  const sink = new nonstandard.RTCAudioSink(track);
  sink.ondata = ({ samples }) => {
    let sum = 0;
    for (let i = 0; i < samples.length; i += 1) { const v = samples[i] / 32768; sum += v * v; }
    frames += 1;
    if (frames > 50) heard = Math.max(heard, sum / samples.length);   // after the first half second
  };
};

// 10 ms frames of a 440 Hz tone at 48 kHz, mono 16-bit, paced like a microphone.
let phase = 0;
setInterval(() => {
  const samples = new Int16Array(480);
  for (let i = 0; i < 480; i += 1) { samples[i] = Math.round(Math.sin(phase) * 12000); phase += (2 * Math.PI * 440) / 48000; }
  source.onData({ samples, sampleRate: 48000, bitsPerSample: 16, channelCount: 1, numberOfFrames: 480 });
}, 10);

let t = 0;
setInterval(() => {
  const w = 320; const h = 240;
  const data = new Uint8ClampedArray(w * h * 1.5).fill(128);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data[y * w + x] = (x * 2 + y + t * 6) % 256;
  t += 1;
  vsource.onFrame({ width: w, height: h, data });
}, 40);

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  const m = JSON.parse(line);
  try {
    if (m.cmd === 'makeOffer') {
      pc.addTransceiver(mic, { direction: 'sendrecv' });
      pc.addTransceiver(cam, { direction: 'sendrecv' });
      await pc.setLocalDescription(await pc.createOffer());
      out({ type: 'offer', sdp: pc.localDescription.sdp });
    } else if (m.cmd === 'offer') {
      await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      const audio = pc.getTransceivers().find(t => t.receiver.track.kind === 'audio');
      audio.direction = 'sendrecv';
      await audio.sender.replaceTrack(mic);
      const video = pc.getTransceivers().find(t => t.receiver.track.kind === 'video');
      if (video) { video.direction = 'sendrecv'; await video.sender.replaceTrack(cam); }
      await pc.setLocalDescription(await pc.createAnswer());
      out({ type: 'answer', sdp: pc.localDescription.sdp });
    } else if (m.cmd === 'answer') {
      await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
    } else if (m.cmd === 'candidate') {
      await pc.addIceCandidate({ candidate: m.candidate, sdpMid: m.sdpMid, sdpMLineIndex: m.sdpMLineIndex });
    } else if (m.cmd === 'report') {
      out({ type: 'report', heard, pictures, pictureSize });
    } else if (m.cmd === 'quit') {
      pc.close(); mic.stop(); cam.stop(); process.exit(0);
    }
  } catch (e) { out({ type: 'error', error: String(e?.message || e) }); }
});
