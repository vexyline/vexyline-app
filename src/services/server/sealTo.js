/**
 * SEALED TO THE HOST (round 39 S6) — a secret leaves this phone encrypted to
 * the host's own key, so only that host can open it: not a proxy, not a
 * TLS-terminating load balancer, not a log. The host then keeps it sealed at
 * rest (secrets.rs) and never sends it back.
 *
 *   X25519 (an ephemeral key per message) → HKDF-SHA256 → XChaCha20-Poly1305
 *   salt = ephemeral public key ‖ host public key, info = "vexyline-seal-v1"
 *   aad  = "vexyline-seal-v1:" + ctx   (ctx names what it is for, e.g.
 *          "secret:srv_x:OPENAI_KEY" — a sealed value cannot be replayed as
 *          another secret)
 *
 * The host's public key comes in `hello` (sealKey); its fingerprint can be
 * compared with the one the host prints at start (`fingerprintOf`).
 * Pure JS (@noble, audited); the same as server/src/seal.rs.
 */
import { x25519 } from '@noble/curves/ed25519';
import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';

const INFO = 'vexyline-seal-v1';
const enc = (s) => new TextEncoder().encode(String(s));

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toB64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return out;
}
export function fromB64(s) {
  const clean = String(s || '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2]) & 63) << 6) | (B64.indexOf(clean[i + 3]) & 63);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

function random(n) {
  const out = new Uint8Array(n);
  if (globalThis.crypto?.getRandomValues) { globalThis.crypto.getRandomValues(out); return out; }
  // eslint-disable-next-line global-require
  try { const ExpoCrypto = require('expo-crypto'); const b = ExpoCrypto.getRandomBytes(n); out.set(b); return out; } catch { /* below */ }
  throw new Error('no secure random source');
}

/** A short, readable fingerprint of a host's sealing key ("3f2a-9c10-…"). */
export function fingerprintOf(pkB64) {
  const h = sha256(fromB64(pkB64));
  return Array.from(h.slice(0, 8)).map(b => b.toString(16).padStart(2, '0')).join('').match(/.{4}/g).join('-');
}

/**
 * Seal `plain` to the host's public key → { v, epk, nonce, ct } (base64).
 * `ephemeral` / `nonce` are for tests only.
 */
export function sealTo(hostPkB64, plain, ctx, { ephemeral = null, nonce = null } = {}) {
  const pk = fromB64(hostPkB64);
  if (pk.length !== 32) throw new Error('the host has no sealing key (update the host)');
  const esk = ephemeral || random(32);
  const epk = x25519.getPublicKey(esk);
  const shared = x25519.getSharedSecret(esk, pk);
  const salt = new Uint8Array(64); salt.set(epk, 0); salt.set(pk, 32);
  const key = hkdf(sha256, shared, salt, enc(INFO), 32);
  const n = nonce || random(24);
  const ct = xchacha20poly1305(key, n, enc(`${INFO}:${ctx}`)).encrypt(enc(plain));
  return { v: 1, epk: toB64(epk), nonce: toB64(n), ct: toB64(ct) };
}

/** The other way round (tests, and to check a host's key): open with the host's secret key. */
export function openSealed(hostSkBytes, box, ctx) {
  const epk = fromB64(box.epk);
  const pk = x25519.getPublicKey(hostSkBytes);
  const shared = x25519.getSharedSecret(hostSkBytes, epk);
  const salt = new Uint8Array(64); salt.set(epk, 0); salt.set(pk, 32);
  const key = hkdf(sha256, shared, salt, enc(INFO), 32);
  const plain = xchacha20poly1305(key, fromB64(box.nonce), enc(`${INFO}:${ctx}`)).decrypt(fromB64(box.ct));
  return new TextDecoder().decode(plain);
}
