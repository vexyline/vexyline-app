/**
 * MONERO and WOWNERO keys and addresses (round 98) — the CryptoNote rules, written from the Monero
 * source and checked against published vectors (tests/node/round98.test.mjs):
 *   private spend key  s = sc_reduce32(k)          (k = the BIP-32 key at m/44'/128'/0'/0/0 — hd.js)
 *   private view key   v = sc_reduce32(keccak256(s))
 *   public keys        S = s·G, V = v·G
 *   address            base58(varint(prefix) ‖ S ‖ V ‖ keccak256(…)[0..4])   (Monero's block base58)
 *   subaddress (i, j)  m = sc_reduce32(keccak256("SubAddr\0" ‖ v ‖ i ‖ j)), D = S + m·G, C = v·D
 *   25-word seed       the spend key in the Monero word list (what Cake, Feather, Monero GUI restore)
 * Prefixes: Monero mainnet 18 (subaddress 42); Wownero 4146 (subaddress 12208) — cryptonote_config.h.
 * Viewing a balance or sending needs the blockchain scanned with the view key: not here yet.
 */
import { ed25519 } from '@noble/curves/ed25519';
import { keccak_256 } from '@noble/hashes/sha3';
import { MONERO_WORDS, MONERO_PREFIX } from './moneroWords';

export const NETS = {
  xmr: { prefix: 18, sub: 42 },
  wow: { prefix: 4146, sub: 12208 },
};

const L = ed25519.CURVE.n;   // 2^252 + 27742317777372353535851937790883648493
const G = ed25519.ExtendedPoint.BASE;

const leToBig = (b) => { let x = 0n; for (let i = b.length - 1; i >= 0; i--) x = (x << 8n) + BigInt(b[i]); return x; };
const bigToLe = (x, n = 32) => { const out = new Uint8Array(n); for (let i = 0; i < n; i++) { out[i] = Number(x & 255n); x >>= 8n; } return out; };
export const hex = (b) => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export const unhex = (h) => new Uint8Array(String(h).match(/../g).map(x => parseInt(x, 16)));

/** 32 bytes read little-endian, mod l → 32 bytes. */
export const scReduce32 = (b) => bigToLe(leToBig(b) % L);
const scalar = (b) => leToBig(b) % L;
const pub = (s) => G.multiply(scalar(s)).toRawBytes();

/** The spend key → all the account's keys. */
export function keysFromSpend(spend) {
  const s = scReduce32(spend);
  const v = scReduce32(keccak_256(s));
  return { spend: s, view: v, pubSpend: pub(s), pubView: pub(v) };
}

const varint = (n) => { const out = []; let x = n; while (x >= 0x80) { out.push((x & 0x7f) | 0x80); x >>>= 7; } out.push(x); return out; };

// Monero's base58: 8-byte blocks → 11 characters; the last block's length decides its size.
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ENC_SIZES = [0, 2, 3, 5, 6, 7, 9, 10, 11];
export function base58(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 8) {
    const block = bytes.slice(i, i + 8);
    let x = 0n;
    for (const b of block) x = (x << 8n) + BigInt(b);
    let s = '';
    const size = ENC_SIZES[block.length];
    for (let k = 0; k < size; k++) { s = ALPHABET[Number(x % 58n)] + s; x /= 58n; }
    out += s;
  }
  return out;
}
export function unbase58(str) {
  const out = [];
  for (let i = 0; i < str.length; i += 11) {
    const chunk = str.slice(i, i + 11);
    const n = ENC_SIZES.indexOf(chunk.length);
    if (n < 0) throw new Error('bad_base58');
    let x = 0n;
    for (const ch of chunk) { const d = ALPHABET.indexOf(ch); if (d < 0) throw new Error('bad_base58'); x = x * 58n + BigInt(d); }
    const block = new Array(n);
    for (let k = n - 1; k >= 0; k--) { block[k] = Number(x & 255n); x >>= 8n; }
    out.push(...block);
  }
  return new Uint8Array(out);
}

function encodeAddress(prefix, a, b) {
  const body = new Uint8Array([...varint(prefix), ...a, ...b]);
  const check = keccak_256(body).slice(0, 4);
  return base58(new Uint8Array([...body, ...check]));
}

/** The primary address. */
export const primaryAddress = (keys, net = 'xmr') => encodeAddress(NETS[net].prefix, keys.pubSpend, keys.pubView);

/** Subaddress (major, minor) — (0, 0) is the primary address itself. */
export function subaddress(keys, major, minor, net = 'xmr') {
  if (!major && !minor) return primaryAddress(keys, net);
  const data = new Uint8Array([...new TextEncoder().encode('SubAddr\0'), ...keys.view, ...u32le(major), ...u32le(minor)]);
  const m = scalar(scReduce32(keccak_256(data)));
  const D = ed25519.ExtendedPoint.fromHex(keys.pubSpend).add(G.multiply(m));
  const C = D.multiply(scalar(keys.view));
  return encodeAddress(NETS[net].sub, D.toRawBytes(), C.toRawBytes());
}
const u32le = (n) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);

/** An address → { net, kind } when its checksum and prefix are right (else null). */
export function checkAddress(addr) {
  try {
    const b = unbase58(String(addr || '').trim());
    if (b.length < 69) return null;
    const body = b.slice(0, b.length - 4);
    const sum = keccak_256(body).slice(0, 4);
    if (hex(sum) !== hex(b.slice(b.length - 4))) return null;
    let prefix = 0; let shift = 0; let i = 0;
    for (; i < 4; i++) { prefix |= (b[i] & 0x7f) << shift; if (!(b[i] & 0x80)) break; shift += 7; }
    for (const [net, p] of Object.entries(NETS)) {
      if (prefix === p.prefix) return { net, kind: 'primary' };
      if (prefix === p.sub) return { net, kind: 'subaddress' };
    }
    return null;
  } catch { return null; }
}

// ── the 25-word seed ──────────────────────────────────────────────────────
const N = MONERO_WORDS.length;   // 1626
function crc32(str) {
  let c; let crc = 0xffffffff;
  for (let i = 0; i < str.length; i++) {
    c = (crc ^ str.charCodeAt(i)) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
/** The spend key → its 25 words (24 + a checksum word). */
export function legacyWords(spend) {
  const s = scReduce32(spend);
  const out = [];
  for (let i = 0; i < 32; i += 4) {
    const x = (s[i] | (s[i + 1] << 8) | (s[i + 2] << 16) | (s[i + 3] << 24)) >>> 0;
    const w1 = x % N;
    const w2 = (Math.floor(x / N) + w1) % N;
    const w3 = (Math.floor(Math.floor(x / N) / N) + w2) % N;
    out.push(MONERO_WORDS[w1], MONERO_WORDS[w2], MONERO_WORDS[w3]);
  }
  const check = crc32(out.map(w => w.slice(0, MONERO_PREFIX)).join(''));
  out.push(out[check % 24]);
  return out.join(' ');
}
/** 25 words → the spend key (null when a word or the checksum is wrong). */
export function spendFromLegacy(words) {
  const w = String(words || '').toLowerCase().trim().split(/\s+/);
  if (w.length !== 25) return null;
  const idx = w.map(x => MONERO_WORDS.findIndex(y => y.slice(0, MONERO_PREFIX) === x.slice(0, MONERO_PREFIX)));
  if (idx.some(i => i < 0)) return null;
  const check = crc32(w.slice(0, 24).map(x => x.slice(0, MONERO_PREFIX)).join(''));
  if (w[check % 24].slice(0, MONERO_PREFIX) !== w[24].slice(0, MONERO_PREFIX)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    const [w1, w2, w3] = idx.slice(i * 3, i * 3 + 3);
    const x = w1 + N * ((N - w1 + w2) % N) + N * N * ((N - w2 + w3) % N);
    out.set(u32le(x >>> 0), i * 4);
  }
  return out;
}
