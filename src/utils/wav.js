/**
 * Minimal WAV writer for on-device TTS output.
 *
 * Kokoro (and most neural vocoders) hand back Float32 PCM in [-1, 1] at
 * 24 kHz. `react-native-audio-api` can play that straight from memory, but a
 * file player needs a container — so we convert to 16-bit PCM and wrap it in a
 * 44-byte RIFF header.
 *
 * Everything here is pure JS on typed arrays: a 60-second clip is ~1.4 M
 * samples, which encodes in a few ms. The base64 step is the slow part, so it
 * chunks to avoid blowing the JS stack on `String.fromCharCode(...)`.
 */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Concatenate Float32Array chunks into one buffer. */
export function concatFloat32(chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}

/** Float32 [-1,1] → Int16 with clipping. */
function toInt16(float32) {
  const out = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = float32[i] < -1 ? -1 : float32[i] > 1 ? 1 : float32[i];
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** Build a RIFF/WAVE byte array from Float32 samples. */
export function encodeWav(float32, sampleRate = 24000, channels = 1) {
  const pcm = toInt16(float32);
  const dataBytes = pcm.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const str = (offset, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  str(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);            // PCM chunk size
  view.setUint16(20, 1, true);             // format = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true); // byte rate
  view.setUint16(32, channels * 2, true);  // block align
  view.setUint16(34, 16, true);            // bits per sample
  str(36, 'data');
  view.setUint32(40, dataBytes, true);

  new Int16Array(buffer, 44).set(pcm);
  return new Uint8Array(buffer);
}

/**
 * Uint8Array → base64.
 *
 * Only needed on SDK <54, where expo-file-system could only write strings. The
 * new File API takes bytes directly, so ttsFileService no longer calls this.
 * Kept for the legacy path and for anything that needs to upload a data URI.
 */
export function bytesToBase64(bytes) {
  // Character codes into a typed buffer, turned into a string 24 KB at a
  // time: concatenating four characters per 3 bytes made a zip or a Word file
  // of a few MB take seconds on Hermes.
  const len = bytes.length;
  const parts = [];
  const CH = 24576;                        // bytes per piece (a multiple of 3)
  const codes = new Uint16Array((CH / 3) * 4);
  for (let start = 0; start < len; start += CH) {
    const end = Math.min(len, start + CH);
    let o = 0;
    for (let i = start; i < end; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < end ? bytes[i + 1] : 0;
      const b2 = i + 2 < end ? bytes[i + 2] : 0;
      codes[o++] = B64C[b0 >> 2];
      codes[o++] = B64C[((b0 & 3) << 4) | (b1 >> 4)];
      codes[o++] = i + 1 < end ? B64C[((b1 & 15) << 2) | (b2 >> 6)] : 61;
      codes[o++] = i + 2 < end ? B64C[b2 & 63] : 61;
    }
    parts.push(String.fromCharCode.apply(null, codes.subarray(0, o)));
  }
  return parts.join('');
}
const B64C = Uint16Array.from(B64, c => c.charCodeAt(0));

export function durationMillis(sampleCount, sampleRate = 24000) {
  return Math.round((sampleCount / sampleRate) * 1000);
}
