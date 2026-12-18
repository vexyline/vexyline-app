/**
 * Plain text, markdown, csv: bytes → string. Handles UTF-8 (with or without
 * BOM) and UTF-16 with a BOM. Anything that isn't valid UTF-8 falls back to
 * Latin-1, which never fails — a wrong accent beats a refused file.
 */
import { strFromU8 } from 'fflate';

function utf16(bytes, littleEndian) {
  let out = '';
  for (let i = 2; i + 1 < bytes.length; i += 2) {
    out += String.fromCharCode(littleEndian ? bytes[i] | (bytes[i + 1] << 8) : (bytes[i] << 8) | bytes[i + 1]);
  }
  return out;
}

export function latin1(bytes, start = 0, end = bytes.length) {
  let out = '';
  const CH = 0x8000;
  for (let i = start; i < end; i += CH) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, end)));
  }
  return out;
}

export function decodeText(bytes) {
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) return utf16(bytes, true);
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) return utf16(bytes, false);
  const body = bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF ? bytes.subarray(3) : bytes;
  try {
    const s = strFromU8(body);
    // fflate decodes invalid sequences leniently; many U+FFFD means it wasn't UTF-8.
    const bad = (s.match(/\uFFFD/g) || []).length;
    if (bad > 8 && bad > s.length / 200) return latin1(body);
    return s;
  } catch {
    return latin1(body);
  }
}

export function extractPlain(bytes) {
  const text = decodeText(bytes).replace(/\r\n?/g, '\n');
  return { text, pages: null, warnings: [] };
}
