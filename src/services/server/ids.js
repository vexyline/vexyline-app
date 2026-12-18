/**
 * Ids in the server's layout (server/crates/vexyline-protocol/src/ids.rs):
 * `<prefix>_<26 chars>` — 48 bits of milliseconds, then 80 random bits, in
 * Crockford base 32. Time-sortable; made offline on the phone, accepted by
 * the server as they are.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function randomBytes(n) {
  const out = new Uint8Array(n);
  try { if (globalThis.crypto?.getRandomValues) { globalThis.crypto.getRandomValues(out); return out; } } catch { /* fall back */ }
  for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

/** 26 chars for (ms, 10 random bytes) — the same as the Rust encode(). */
export function encodeId(ms, rnd) {
  let out = '';
  let t = BigInt(Math.max(0, Math.floor(ms)));
  const time = [];
  for (let i = 0; i < 10; i++) { time.push(ALPHABET[Number(t & 31n)]); t >>= 5n; }
  out += time.reverse().join('');
  let bits = 0n;
  for (const b of rnd) bits = (bits << 8n) | BigInt(b);
  const r = [];
  for (let i = 0; i < 16; i++) { r.push(ALPHABET[Number(bits & 31n)]); bits >>= 5n; }
  return out + r.reverse().join('');
}

export function newId(prefix, now = Date.now()) {
  return `${prefix}_${encodeId(now, randomBytes(10))}`;
}

export function timeOf(id) {
  const body = String(id || '').split('_').pop();
  if (body.length !== 26) return null;
  let ms = 0;
  for (const c of body.slice(0, 10).toUpperCase()) {
    const v = ALPHABET.indexOf(c);
    if (v < 0) return null;
    ms = ms * 32 + v;
  }
  return ms;
}

export const isId = (id, prefix) => new RegExp(`^${prefix}_[${ALPHABET}]{26}$`).test(String(id || ''));
