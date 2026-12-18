/**
 * WALLET KEYS FROM THE 12 WORDS (round 98) — "those 12 words could open access to the wallets also".
 *
 * Open standards only, so the same words open the same funds in other wallets:
 *   BIP-39   words → 64-byte seed (PBKDF2-HMAC-SHA512, 2048 rounds, salt "mnemonic" + passphrase)
 *   SLIP-10  ed25519 keys (all steps hardened) — Solana: m/44'/501'/0'/0' (Phantom, Solflare, Backpack)
 *   BIP-32   secp256k1 keys — Monero: m/44'/128'/0'/0/0 → spend key = sc_reduce32(k), as Cake Wallet,
 *            Spice and Unstoppable do for a 12-word Monero wallet (cryptonote.js);
 *            Wownero: the same rule on its own coin type, m/44'/417'/0'/0/0 (SLIP-44 417 = WOW);
 *            Ethereum later: m/44'/60'/0'/0/0 (MetaMask).
 * Every function here is pure (bytes in, bytes out) and tested against published vectors.
 */
import { mnemonicToSeed, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { HDKey } from '@scure/bip32';
import { hmac } from '@noble/hashes/hmac';
import { sha512 } from '@noble/hashes/sha512';

const enc = new TextEncoder();
const HARD = 0x80000000;

/** The words as written in a wallet (lowercase, single spaces). */
export const normalWords = (words) => String(words || '').toLowerCase().match(/[a-z]+/g)?.join(' ') || '';
export const wordsValid = (words) => validateMnemonic(normalWords(words), wordlist);

/** Words → the 64-byte BIP-39 seed. Async (PBKDF2 takes a moment on a phone). */
export const seedFromWords = (words, passphrase = '') => mnemonicToSeed(normalWords(words), passphrase);
export const seedFromWordsSync = (words, passphrase = '') => mnemonicToSeedSync(normalWords(words), passphrase);

/** "m/44'/501'/0'/0'" → [indices] (hardened ones with the high bit). */
export function parsePath(path) {
  const parts = String(path).split('/');
  if (parts[0] !== 'm') throw new Error('bad_path');
  return parts.slice(1).map((p) => {
    const hard = p.endsWith("'") || p.endsWith('h');
    const n = Number.parseInt(hard ? p.slice(0, -1) : p, 10);
    if (!Number.isInteger(n) || n < 0 || n >= HARD) throw new Error('bad_path');
    return hard ? n + HARD : n;
  });
}

const u32be = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

/** SLIP-10 for ed25519: seed + path (all hardened) → { key (32-byte private seed), chainCode }. */
export function slip10Ed25519(seed, path) {
  let I = hmac(sha512, enc.encode('ed25519 seed'), seed);
  let key = I.slice(0, 32);
  let chainCode = I.slice(32);
  for (const index of parsePath(path)) {
    if (index < HARD) throw new Error('ed25519_needs_hardened');
    const data = new Uint8Array(1 + 32 + 4);
    data.set(key, 1);
    data.set(u32be(index), 33);
    I = hmac(sha512, chainCode, data);
    key = I.slice(0, 32);
    chainCode = I.slice(32);
  }
  return { key, chainCode };
}

/** BIP-32 secp256k1: seed + path → the 32-byte private key at that node. */
export function bip32Key(seed, path) {
  const node = HDKey.fromMasterSeed(seed).derive(path);
  if (!node.privateKey) throw new Error('no_private_key');
  return node.privateKey;
}

export const PATHS = {
  sol: (account = 0) => `m/44'/501'/${account}'/0'`,
  xmr: (account = 0) => `m/44'/128'/${account}'/0/0`,
  wow: (account = 0) => `m/44'/417'/${account}'/0/0`,
  eth: (index = 0) => `m/44'/60'/0'/0/${index}`,
};
