/**
 * KEY SETS (round 99) — "we still cannot have various encrypted entities that we could use for a new
 * wallet or new secret rooms … it should be possible to create new ones in Encryption".
 *
 * A key set is 12 words (BIP-39) kept in this phone's keychain; everything else is derived from them
 * when needed (wallets — hd.js; later, keys for rooms). The FIRST one ("Main") holds your recovery
 * phrase: it is kept when encryption is set up or restored here. More can be made (new words) or
 * brought in (typed words) in Settings → Privacy and security → Encryption → Key sets.
 *   names and dates: AsyncStorage `vx.keys.index` (nothing secret)
 *   the words:       SecureStore `vx.keys.words.<id>` (this device only)
 * The wallet uses ONE key set at a time (`vx.wallet.active`).
 */
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { normalWords, wordsValid } from './hd';

const INDEX = 'vx.keys.index';
const ACTIVE = 'vx.wallet.active';
const LEGACY = 'vx.wallet.words';        // round 98: one set of words for the wallet
const wordsKey = (id) => `vx.keys.words.${id}`;
const OPTS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

let index = null;           // [{ id, name, createdAt, main? }]
let active = null;
const words = new Map();    // id → words (read once)
const subs = new Set();
const emit = () => subs.forEach(f => { try { f(); } catch { /* one listener */ } });
export const onKeys = (f) => { subs.add(f); return () => subs.delete(f); };

async function saveIndex() { await AsyncStorage.setItem(INDEX, JSON.stringify(index)).catch(() => {}); }

/** The key sets (names only). Moves round 98's single wallet into "Main" the first time. */
export async function keySets() {
  if (index) return index;
  try { index = JSON.parse((await AsyncStorage.getItem(INDEX)) || '[]'); } catch { index = []; }
  if (!Array.isArray(index)) index = [];
  try { active = (await AsyncStorage.getItem(ACTIVE)) || null; } catch { active = null; }
  if (!index.length) {
    let old = null;
    try { old = await SecureStore.getItemAsync(LEGACY); } catch { /* none */ }
    if (old && wordsValid(old)) {
      await SecureStore.setItemAsync(wordsKey('main'), normalWords(old), OPTS);
      index = [{ id: 'main', name: 'Main', createdAt: Date.now(), main: true }];
      await saveIndex();
      try { await SecureStore.deleteItemAsync(LEGACY); } catch { /* gone */ }
    }
  }
  return index;
}
export const keySetsNow = () => index || [];

export async function wordsOf(id) {
  if (!id) return null;
  if (words.has(id)) return words.get(id);
  let w = null;
  try { w = await SecureStore.getItemAsync(wordsKey(id)); } catch { w = null; }
  words.set(id, w || null);
  return w || null;
}

/** Pure — tested: a new set's id and default name, given the ones there. */
export function nextSet(list, now = Date.now()) {
  const n = (list || []).length + 1;
  return { id: `ks${now.toString(36)}`, name: n === 1 ? 'Main' : `Key set ${n}` };
}

async function add(w, { name, main = false, fresh = false } = {}) {
  await keySets();
  const n = normalWords(w);
  if (!wordsValid(n)) throw Object.assign(new Error('bad_words'), { code: 'bad_words' });
  const same = [];
  for (const k of index) if ((await wordsOf(k.id)) === n) same.push(k);
  if (same.length) return same[0];
  const base = nextSet(index);
  const set = { id: main && !index.some(k => k.id === 'main') ? 'main' : base.id, name: name || (main ? 'Main' : base.name), createdAt: Date.now(), ...(main ? { main: true } : {}), ...(fresh ? { fresh: true } : {}) };
  await SecureStore.setItemAsync(wordsKey(set.id), n, OPTS);
  words.set(set.id, n);
  index = [...index, set];
  await saveIndex();
  if (!active) await setActiveSet(set.id);
  emit();
  return set;
}

/** Round 96–98 flows: the recovery phrase made or typed here → "Main" (never replacing one). */
export async function ensureMain(w) {
  await keySets();
  if (index.some(k => k.main)) return index.find(k => k.main);
  return add(w, { main: true });
}
/** A new key set: new words (shown once by the screen). */
export async function createKeySet(name) {
  const w = generateMnemonic(wordlist, 128);
  const set = await add(w, { name, fresh: true });   // round 101: new words — the Monero scan starts at its birth
  return { set, words: w };
}
/** Words someone typed (another wallet's 12 words, say). */
export const importKeySet = (w, name) => add(w, { name });

export async function renameKeySet(id, name) {
  await keySets();
  index = index.map(k => (k.id === id ? { ...k, name: String(name || '').trim().slice(0, 40) || k.name } : k));
  await saveIndex();
  emit();
}
export async function removeKeySet(id) {
  await keySets();
  try { await SecureStore.deleteItemAsync(wordsKey(id)); } catch { /* gone */ }
  words.delete(id);
  index = index.filter(k => k.id !== id);
  await saveIndex();
  if (active === id) await setActiveSet(index[0]?.id || null);
  emit();
}

/**
 * Round 108 — "key sets unified … both related to ROOMS AND WALLETS at the same time": the set whose
 * words open your encrypted rooms is the MAIN one; moving rooms to another set makes it main.
 * Pure — tested.
 */
export function withMain(list, id) {
  if (!(list || []).some(k => k.id === id)) return list || [];
  return list.map(k => { const { main, ...rest } = k; return k.id === id ? { ...rest, main: true } : rest; });
}
/** What a key set opens — rooms (it is Main), wallets (the wallet uses it), both, or none. Pure — tested. */
export function purposeOf(k, active) {
  if (k.main && k.id === active) return 'both';
  if (k.main) return 'rooms';
  if (k.id === active) return 'wallets';
  return 'none';
}
export async function setMainSet(id) {
  await keySets();
  index = withMain(index, id);
  await saveIndex();
  emit();
}

export async function activeSet() {
  await keySets();
  if (active && index.some(k => k.id === active)) return index.find(k => k.id === active);
  return index[0] || null;
}
export async function setActiveSet(id) {
  active = id;
  if (id) await AsyncStorage.setItem(ACTIVE, id).catch(() => {}); else await AsyncStorage.removeItem(ACTIVE).catch(() => {});
  emit();
}
