/**
 * END-TO-END ENCRYPTION — the primitives (round 96). Pure JS from the audited noble libraries; no
 * key ever leaves this module's callers unencrypted.
 *
 *   An ACCOUNT has an identity: an X25519 key pair and an ML-KEM-768 key pair (post-quantum).
 *   A ROOM has a key per epoch (32 random bytes). It reaches a member as an ENVELOPE:
 *       X25519(ephemeral, member) → s1;  ML-KEM-768 encapsulate(member) → s2, ct
 *       KEK = HKDF-SHA256(s1 ‖ s2, salt = eph ‖ member x25519 pk, info = "vexyline-e2e-wrap-v1")
 *       envelope = { v:1, e: eph pk, k: ct, n: nonce, w: XChaCha20-Poly1305(KEK, room key, aad) }
 *     Hybrid: reading it needs BOTH secrets — safe while either X25519 or ML-KEM holds.
 *   A MESSAGE: XChaCha20-Poly1305(room key, JSON, aad = "vexyline-e2e-msg-v1:" + room) → { v, ep, n, c }.
 *   A FILE: its own random key; the bytes sealed with it; the key travels inside the sealed message.
 *   RECOVERY: the identity's secret keys sealed with a key from the recovery phrase —
 *     scrypt(N = 2^15, r = 8, p = 1) — the host keeps only that bundle.
 *
 * Randomness is passed in (`rand(n)`), so this module runs the same in the app, the web and tests.
 */
import { x25519 } from '@noble/curves/ed25519';
import { ml_kem768 } from '@noble/post-quantum/ml-kem';
import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';
import { scrypt, scryptAsync } from '@noble/hashes/scrypt';
import { wordlist as englishWords } from '@scure/bip39/wordlists/english';

const enc = (s) => new TextEncoder().encode(String(s));
const dec = (b) => new TextDecoder().decode(b);

// base64url without padding (the host checks key lengths in this form).
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function b64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += A[(n >> 18) & 63] + A[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += A[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += A[n & 63];
  }
  return out;
}
export function unb64(s) {
  const clean = String(s || '').replace(/[^A-Za-z0-9\-_]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 6) / 8));
  let bits = 0; let val = 0; let o = 0;
  for (const ch of clean) {
    val = (val << 6) | A.indexOf(ch); bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (val >> bits) & 255; }
  }
  return out;
}
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0); const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

/** A secure random source: crypto.getRandomValues, else expo-crypto. Never Math.random. */
export function secureRandom(n) {
  const out = new Uint8Array(n);
  if (globalThis.crypto?.getRandomValues) { globalThis.crypto.getRandomValues(out); return out; }
  // eslint-disable-next-line global-require
  const ExpoCrypto = require('expo-crypto');
  out.set(ExpoCrypto.getRandomBytes(n));
  return out;
}

// ── identity ──────────────────────────────────────────────────────────────
/** A new identity. → { x: { sk, pk }, k: { sk, pk } } (Uint8Arrays) */
export function newIdentity(rand = secureRandom) {
  const xsk = rand(32);
  const k = ml_kem768.keygen(rand(64));
  return { x: { sk: xsk, pk: x25519.getPublicKey(xsk) }, k: { sk: k.secretKey, pk: k.publicKey } };
}
/**
 * Round 100 — "the same key for encrypting rooms should also work for the wallet, by design": the
 * room identity MADE FROM the 12 words, as the wallets are. From the BIP-39 seed (the same seed the
 * wallets come from), HKDF-SHA256 with their own labels — so the room keys and the coin keys are
 * independent (knowing one tells nothing about another) yet the same 12 words bring all of them
 * back on any device. Pure — tested (same seed → same keys; another seed → other keys).
 */
export function identityFromSeed(seed) {
  const salt = new TextEncoder().encode('vexyline-e2e-identity');
  const xsk = hkdf(sha256, seed, salt, new TextEncoder().encode('x25519/v1'), 32);
  const kseed = hkdf(sha256, seed, salt, new TextEncoder().encode('ml-kem-768/v1'), 64);
  const parts = [xsk, kseed];
  return newIdentity(() => parts.shift());
}
/** What the host keeps: the public keys, base64url. */
export const publicOf = (id) => ({ x25519: b64(id.x.pk), mlkem: b64(id.k.pk) });
/** A short code to compare by voice or in person: the same on both phones = the same keys. */
export function safetyCode(pub) {
  const h = sha256(cat(unb64(pub.x25519), unb64(pub.mlkem)));
  return Array.from(h.slice(0, 10)).map(b => String(b % 100).padStart(2, '0')).join('').match(/.{5}/g).join(' ');
}
export const identityToJson = (id) => JSON.stringify({ v: 1, xs: b64(id.x.sk), xp: b64(id.x.pk), ks: b64(id.k.sk), kp: b64(id.k.pk) });
export function identityFromJson(s) {
  const j = typeof s === 'string' ? JSON.parse(s) : s;
  if (!j || j.v !== 1) throw new Error('e2e_identity');
  return { x: { sk: unb64(j.xs), pk: unb64(j.xp) }, k: { sk: unb64(j.ks), pk: unb64(j.kp) } };
}

// ── room keys ─────────────────────────────────────────────────────────────
const WRAP_INFO = 'vexyline-e2e-wrap-v1';
export const newRoomKey = (rand = secureRandom) => rand(32);

/** A room key for one member (their public keys). */
export function wrapKey(roomKey, pub, aadText, rand = secureRandom) {
  const mx = unb64(pub.x25519);
  const eph = rand(32);
  const ephPk = x25519.getPublicKey(eph);
  const s1 = x25519.getSharedSecret(eph, mx);
  const { cipherText, sharedSecret: s2 } = ml_kem768.encapsulate(unb64(pub.mlkem), rand(32));
  const kek = hkdf(sha256, cat(s1, s2), cat(ephPk, mx), WRAP_INFO, 32);
  const n = rand(24);
  const w = xchacha20poly1305(kek, n, enc(`${WRAP_INFO}:${aadText}`)).encrypt(roomKey);
  return JSON.stringify({ v: 1, e: b64(ephPk), k: b64(cipherText), n: b64(n), w: b64(w) });
}

/** My room key from its envelope (my identity). Throws if it was not for me, or was changed. */
export function unwrapKey(envelope, id, aadText) {
  const j = typeof envelope === 'string' ? JSON.parse(envelope) : envelope;
  if (!j || j.v !== 1) throw new Error('e2e_envelope');
  const ephPk = unb64(j.e);
  const s1 = x25519.getSharedSecret(id.x.sk, ephPk);
  const s2 = ml_kem768.decapsulate(unb64(j.k), id.k.sk);
  const kek = hkdf(sha256, cat(s1, s2), cat(ephPk, id.x.pk), WRAP_INFO, 32);
  return xchacha20poly1305(kek, unb64(j.n), enc(`${WRAP_INFO}:${aadText}`)).decrypt(unb64(j.w));
}

// ── messages ──────────────────────────────────────────────────────────────
const MSG_INFO = 'vexyline-e2e-msg-v1';
/** A message body (any JSON) → what the host stores. `epoch` says which key opens it. */
export function sealJson(key, epoch, obj, aadText, rand = secureRandom) {
  const n = rand(24);
  const c = xchacha20poly1305(key, n, enc(`${MSG_INFO}:${aadText}:${epoch}`)).encrypt(enc(JSON.stringify(obj)));
  return { v: 1, ep: epoch, n: b64(n), c: b64(c) };
}
export function openJson(key, sealed, aadText) {
  const p = xchacha20poly1305(key, unb64(sealed.n), enc(`${MSG_INFO}:${aadText}:${sealed.ep}`)).decrypt(unb64(sealed.c));
  return JSON.parse(dec(p));
}

// ── files ─────────────────────────────────────────────────────────────────
/** Bytes → { key, nonce, data } (the key and nonce go inside the sealed message). */
export function sealBytes(bytes, rand = secureRandom) {
  const key = rand(32); const nonce = rand(24);
  return { key: b64(key), nonce: b64(nonce), data: xchacha20poly1305(key, nonce).encrypt(bytes) };
}
export const openBytes = (data, key, nonce) => xchacha20poly1305(unb64(key), unb64(nonce)).decrypt(data);

// ── recovery ──────────────────────────────────────────────────────────────
/*
 * Round 97 ("a phrase as a sentence of real English words"): 12 words from the BIP-39 English list
 * (2048 words, each told apart by its first four letters): 128 random bits + a 4-bit check, so a
 * mistyped word is caught before anything is tried. Phrases made in round 96 (6 groups of 5
 * characters) keep working.
 */
const LEGACY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const WORDS = englishWords;
const WORD_INDEX = new Map(WORDS.map((w, i) => [w, i]));
const checkBits = (entropy) => sha256(entropy)[0] >> 4;   // 4 bits for 128 bits of entropy

/** 16 random bytes → 12 words. */
export function wordsFromEntropy(entropy) {
  let bits = '';
  for (const b of entropy) bits += b.toString(2).padStart(8, '0');
  bits += checkBits(entropy).toString(2).padStart(4, '0');
  return bits.match(/.{11}/g).map(x => WORDS[parseInt(x, 2)]);
}
/** A recovery phrase: 12 English words. */
export function newPhrase(rand = secureRandom) {
  return wordsFromEntropy(rand(16)).join(' ');
}
/** The words someone typed, when they are all words of the list (else null). */
export function phraseWords(s) {
  const w = String(s || '').toLowerCase().match(/[a-z]+/g) || [];
  if (w.length < 12) return null;
  // Four letters are enough to know the word (the list is made that way): "abando" → "abandon".
  const full = w.map(x => WORD_INDEX.has(x) ? x : (x.length >= 4 ? WORDS.find(y => y.startsWith(x.slice(0, 4))) : null) || null);
  return full.every(Boolean) ? full : null;
}
/** 12 words whose check matches (a typo shows before trying). Pure — tested. */
export function phraseValid(s) {
  const w = phraseWords(s);
  if (!w || w.length !== 12) return false;
  const bits = w.map(x => WORD_INDEX.get(x).toString(2).padStart(11, '0')).join('');
  const entropy = new Uint8Array(16);
  for (let i = 0; i < 16; i++) entropy[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return parseInt(bits.slice(128), 2) === checkBits(entropy);
}
/** A word of the list (or its first four letters or more). */
export const isWord = (w) => { const x = String(w || '').toLowerCase(); return WORD_INDEX.has(x) || (x.length >= 4 && WORDS.some(y => y.startsWith(x.slice(0, 4)) && y.startsWith(x.slice(0, Math.min(x.length, y.length))))); };
/** Words of the list starting with what was typed (for suggestions). */
export const wordsLike = (prefix, n = 4) => {
  const p = String(prefix || '').toLowerCase();
  return p.length < 2 ? [] : WORDS.filter(w => w.startsWith(p)).slice(0, n);
};
/** A legacy phrase (round 96): 6 groups of 5 from LEGACY_ALPHABET. */
export const isLegacyPhrase = (s) => new RegExp(`^[${LEGACY_ALPHABET}]{30}$`).test(String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
/** What a person types → the phrase as made: words (any case, spaces, numbers before them) or a legacy code. */
export function cleanPhrase(s) {
  const w = phraseWords(s);
  if (w) return w.join(' ');
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export const SCRYPT = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 };

/** The identity locked with the phrase → the bundle the host keeps (opaque to it). */
export async function lockIdentity(id, phrase, { rand = secureRandom, params = SCRYPT, onProgress } = {}) {
  const salt = rand(16);
  const key = await scryptAsync(enc(cleanPhrase(phrase)), salt, { ...params, onProgress });
  const n = rand(24);
  const c = xchacha20poly1305(key, n, enc('vexyline-e2e-backup-v1')).encrypt(enc(identityToJson(id)));
  return JSON.stringify({ v: 1, kdf: 'scrypt', N: params.N, r: params.r, p: params.p, s: b64(salt), n: b64(n), c: b64(c) });
}
/** The bundle + the phrase → the identity. Throws on a wrong phrase. */
export async function unlockIdentity(bundle, phrase, { onProgress } = {}) {
  const j = typeof bundle === 'string' ? JSON.parse(bundle) : bundle;
  if (!j || j.v !== 1 || j.kdf !== 'scrypt') throw new Error('e2e_bundle');
  const key = await scryptAsync(enc(cleanPhrase(phrase)), unb64(j.s), { N: j.N, r: j.r, p: j.p, dkLen: 32, onProgress });
  const p = xchacha20poly1305(key, unb64(j.n), enc('vexyline-e2e-backup-v1')).decrypt(unb64(j.c));
  return identityFromJson(dec(p));
}
/** For tests: the same without the async loop. */
export const _scryptSync = (phrase, salt, params) => scrypt(enc(cleanPhrase(phrase)), salt, params);
