/**
 * YOUR WALLETS (round 98; key sets round 99) — "those 12 words could open access to the wallets also".
 *
 * The wallet uses one key set (keyring.js — "Main" holds your recovery phrase; more can be made in
 * Encryption). Every wallet is derived from its words when needed, with the paths other wallets use:
 *   Solana   m/44'/501'/0'/0'     — the same address Phantom / Solflare / Backpack show
 *   Monero   m/44'/128'/0'/0/0    — the same wallet Cake Wallet makes from 12 words (BIP39 type)
 *   Wownero  m/44'/417'/0'/0/0    — the same rule; its 25-word seed restores it in any Wownero wallet
 *   Ethereum and BNB Smart Chain   m/44'/60'/0'/0/0 — the same address MetaMask shows
 *   Bitcoin  m/84'/0'/0'/0/0  ·  Litecoin  m/84'/2'/0'/0/0 (round 107) — BlueWallet, Sparrow, Electrum
 * Round 99 ("get to the wallet screen instantly … skeletons"): the PUBLIC part (addresses, public
 * keys) is kept per key set in AsyncStorage, so the screen draws at once; the words and private keys
 * are read only to sign or to show them.
 * A room can have its own Monero / Wownero subaddress: numbered 1, 2, 3… in order, so any wallet
 * restoring the words finds them (wallets look ahead about 50–200 subaddresses).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { seedFromWords, bip32Key, PATHS } from './hd';
import { keysFromSpend, primaryAddress, subaddress, legacyWords, hex } from './cryptonote';
import { solanaAccount } from './solana';
import { evmAccount } from './evm';
import { utxoAccount, utxoExtended, utxoAccountNode } from './utxo';
import * as K from './keyring';

const ROOMS_KEY = 'vx.wallet.rooms';
const pubKey = (id) => `vx.wallet.pub.${id}`;

let cache = null;        // { setId, words, sol, xmr, wow, evm }
const subs = new Set();
const emit = () => subs.forEach(f => { try { f(); } catch { /* one listener */ } });
export const onWallet = (f) => { subs.add(f); const off = K.onKeys(() => { cache = null; f(); }); return () => { subs.delete(f); off(); }; };

/** Round 98's API, now on the key ring: the recovery phrase made or typed here becomes "Main". */
export async function keepWords(w) { try { await K.ensureMain(w); emit(); return true; } catch { return false; } }
export async function loadWords() { const s = await K.activeSet(); return s ? K.wordsOf(s.id) : null; }
export const hasWallet = () => K.keySetsNow().length > 0;
export async function forgetWords() {
  const s = await K.activeSet(); if (s) await K.removeKeySet(s.id); cache = null;
  // Round 122: its last known balances go with it.
  // eslint-disable-next-line global-require
  await require('./balances').forgetBalances().catch(() => {});
  emit();
}

/** The public part of the wallet, at once (no words read): { setId, name, sol, xmr, wow, evm } | null. */
export async function walletPublic() {
  const s = await K.activeSet();
  if (!s) return null;
  try {
    const p = JSON.parse((await AsyncStorage.getItem(pubKey(s.id))) || 'null');
    // Round 115: one saved before the Bitcoin/Litecoin account keys were shown is made again once.
    if (p?.sol && p?.evm && p?.btc?.xpub && p?.ltc?.xpub) return { ...p, setId: s.id, name: s.name };
  } catch { /* derive below */ }
  const all = await wallets();
  return all && publicOf(all, s);
}
function publicOf(all, s) {
  return {
    setId: s.id, name: s.name,
    sol: { address: all.sol.address },
    xmr: { address: all.xmr.address, pubSpend: hex(all.xmr.keys.pubSpend), pubView: hex(all.xmr.keys.pubView) },
    wow: { address: all.wow.address, pubSpend: hex(all.wow.keys.pubSpend), pubView: hex(all.wow.keys.pubView) },
    evm: { address: all.evm.address },
    btc: { address: all.btc.address, ...all.btc.ext },
    ltc: { address: all.ltc.address, ...all.ltc.ext },
  };
}

/** Every wallet with its private keys (the seed takes a moment: PBKDF2). */
export async function wallets() {
  const s = await K.activeSet();
  if (!s) return null;
  const w = await K.wordsOf(s.id);
  if (!w) return null;
  if (cache?.setId === s.id && cache.words === w) return cache;
  const seed = await seedFromWords(w);
  const xmrKeys = keysFromSpend(bip32Key(seed, PATHS.xmr()));
  const wowKeys = keysFromSpend(bip32Key(seed, PATHS.wow()));
  cache = {
    setId: s.id,
    words: w,
    sol: solanaAccount(seed),
    xmr: { keys: xmrKeys, address: primaryAddress(xmrKeys, 'xmr') },
    wow: { keys: wowKeys, address: primaryAddress(wowKeys, 'wow') },
    evm: evmAccount(seed),
    btc: { ...utxoAccount(seed, 'btc'), ext: utxoExtended(seed, 'btc'), node: utxoAccountNode(seed, 'btc') },
    ltc: { ...utxoAccount(seed, 'ltc'), ext: utxoExtended(seed, 'ltc'), node: utxoAccountNode(seed, 'ltc') },
  };
  AsyncStorage.setItem(pubKey(s.id), JSON.stringify(publicOf(cache, s))).catch(() => {});
  return cache;
}

/** The 25-word seed of the Monero / Wownero wallet (to open it in Cake, Feather or Wownero's wallet). */
export async function legacySeedOf(net) {
  const all = await wallets();
  return all ? legacyWords(all[net].keys.spend) : null;
}
/** The private view key (a view-only wallet elsewhere can then see what comes in, not spend it). */
export async function viewKeyOf(net) {
  const all = await wallets();
  return all ? hex(all[net].keys.view) : null;
}

// ── a subaddress per room ────────────────────────────────────────────────
let rooms = null;
async function roomMap() {
  if (rooms) return rooms;
  try { rooms = JSON.parse((await AsyncStorage.getItem(ROOMS_KEY)) || '{}'); } catch { rooms = {}; }
  if (!rooms.next) rooms.next = 1;
  if (!rooms.of) rooms.of = {};
  return rooms;
}
/** The room's own subaddress (made the first time it is asked for; the same every time after). */
export async function roomAddress(net, roomId) {
  const all = await wallets();
  if (!all || !roomId) return null;
  const m = await roomMap();
  const r = nextIndex(m, roomId);
  rooms = r.map;
  await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(rooms)).catch(() => {});
  return { index: r.index, address: subaddress(all[net].keys, 0, r.index, net) };
}
/**
 * Round 100: "generate an address not only for a room but just anything": a NEW subaddress, never
 * given before (the next number — restores still find it), kept so it is not handed out twice.
 */
export async function freshAddress(net) {
  const all = await wallets();
  if (!all) return null;
  const m = await roomMap();
  const r = nextIndex(m, `free:${m.next}`);
  rooms = r.map;
  await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(rooms)).catch(() => {});
  return { index: r.index, address: subaddress(all[net].keys, 0, r.index, net) };
}
/** Pure — tested: the next index for a room, given the map. */
export function nextIndex(map, roomId) {
  const m = { next: map?.next || 1, of: { ...(map?.of || {}) } };
  if (!m.of[roomId]) { m.of[roomId] = m.next; m.next += 1; }
  return { index: m.of[roomId], map: m };
}
