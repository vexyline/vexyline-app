/**
 * ENCRYPTED ROOMS ON THIS DEVICE (round 96) — keys and the host, around services/e2e/crypto.
 *
 *   Your IDENTITY per host account: made here from a key set's 12 words (setupEncryption), or found
 *   among the key sets on this device (round 124). Kept in the device keychain only. Its public keys go to the host;
 *   its private keys go there only LOCKED with the phrase (the host cannot open them).
 *   A ROOM's keys: read from the host's envelopes and opened here; kept in memory. Any member's
 *   device wraps the current key for members still without it (someone who joined by code).
 *   A device without the identity does not take encrypted rooms at all (roomSync skips them) — after
 *   the phrase, they come.
 *
 *   Round 124 ("make it straightforward"): EVERY KEY SET on this device is a set of keys (made from its
 *   12 words, kept here once made). They open the rooms of this account on any host by themselves —
 *   nobody types words again: loadIdentity finds the host's keys among them (or opens the old locked
 *   bundle with one of them). A new encrypted room may use any key set (useKeySetIn); its keys are
 *   tried with all of them.
 *
 *   hasIdentity(instanceId)                 — sync (after loadIdentity)
 *   ensureEncryption(instanceId)            — ready to make an encrypted room: { ok } | { needWords }
 *   useKeySetIn(instanceId, room, setId)    — this room uses that key set's keys
 *   setupEncryption(instanceId)             — keys from Main for an account that has none
 *   keysState(instanceId)                   — what the Encryption page shows
 *   prepareRoom(instanceId, hostRoomId)     — its keys here (and granted to members without them)
 *   sealBody / openBody                     — sync, with the keys here
 */
import * as SecureStore from 'expo-secure-store';
import * as C from './crypto';
import { connectionOf } from '../server/instances';
import { appGetState } from '../appState';

const ids = new Map();          // instanceId → identity (loaded)
const roomKeys = new Map();     // `${instanceId}|${hostRoomId}` → { epoch, keys: Map(epoch → key) }
const roomIdentities = new Map();   // `${instanceId}|${hostRoomId}` → { account: its public keys } (round 116)
const subs = new Set();
const emit = () => subs.forEach(f => { try { f(); } catch { /* */ } });
export const onE2e = (f) => { subs.add(f); return () => subs.delete(f); };

// The keychain holds values up to ~2 KB comfortably: the identity goes in parts.
const slot = (instanceId, i) => `vexy_e2e_${String(instanceId).replace(/[^A-Za-z0-9._-]/g, '_')}_${i}`;
const OPTS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
async function saveIdentity(instanceId, id) {
  const s = C.identityToJson(id);
  const parts = s.match(/.{1,1800}/g) || [];
  await SecureStore.setItemAsync(slot(instanceId, 'n'), String(parts.length), OPTS);
  for (let i = 0; i < parts.length; i++) await SecureStore.setItemAsync(slot(instanceId, i), parts[i], OPTS);
}
async function readIdentity(instanceId) {
  try {
    const n = Number(await SecureStore.getItemAsync(slot(instanceId, 'n'))) || 0;
    if (!n) return null;
    let s = '';
    for (let i = 0; i < n; i++) s += (await SecureStore.getItemAsync(slot(instanceId, i))) || '';
    return C.identityFromJson(s);
  } catch { return null; }
}
async function forgetIdentity(instanceId) {
  const n = Number(await SecureStore.getItemAsync(slot(instanceId, 'n')).catch(() => 0)) || 0;
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(slot(instanceId, i)).catch(() => {});
  await SecureStore.deleteItemAsync(slot(instanceId, 'n')).catch(() => {});
}

export const hasIdentity = (instanceId) => ids.has(instanceId);
export async function loadIdentity(instanceId) {
  if (ids.has(instanceId)) return ids.get(instanceId);
  const id = await readIdentity(instanceId);
  if (id) { ids.set(instanceId, id); emit(); return id; }
  // Round 124: none kept for this host — the key sets on this device may be its keys.
  return adoptOnce(instanceId);
}

// ── key sets (round 124) ─────────────────────────────────────────────────
const setIds = new Map();      // key set id → its keys (made from its words once, kept in the keychain)
const keyring = () => require('../wallet/keyring');   // eslint-disable-line global-require
const hd = () => require('../wallet/hd');             // eslint-disable-line global-require
/** A key set's keys: made from its 12 words the first time (a second or so), then kept here. */
export async function identityOfSet(setId) {
  if (setIds.has(setId)) return setIds.get(setId);
  let id = await readIdentity(`set_${setId}`);
  if (!id) {
    const words = await keyring().wordsOf(setId);
    if (!words) return null;
    await frame();
    id = C.identityFromSeed(await hd().seedFromWords(words));
    await saveIdentity(`set_${setId}`, id).catch(() => {});
  }
  setIds.set(setId, id);
  return id;
}
/** Every key set on this device with its keys: [{ set, id }] (a removed set's keys are forgotten). */
export async function setIdentities() {
  const sets = await keyring().keySets();
  for (const k of [...setIds.keys()]) if (!sets.some(x => x.id === k)) { setIds.delete(k); forgetIdentity(`set_${k}`).catch(() => {}); }
  const out = [];
  for (const set of sets) { const id = await identityOfSet(set.id).catch(() => null); if (id) out.push({ set, id }); }
  return out;
}
/** All keys this device holds for a host: its own, then every key set's (no two the same). */
async function allMine(instanceId) {
  const list = [];
  const own = ids.get(instanceId) || await readIdentity(instanceId);
  if (own) list.push(own);
  for (const { id } of await setIdentities().catch(() => [])) if (!list.some(x => C.publicOf(x).x25519 === C.publicOf(id).x25519)) list.push(id);
  return list;
}
/** Which key set made these keys (null: none on this device). */
export async function setOfKeys(pub) {
  for (const { set, id } of await setIdentities().catch(() => [])) if (C.publicOf(id).x25519 === pub?.x25519) return set;
  return null;
}
/** Pure — tested: the first of mine whose public keys are among the host's (the default first). */
export function matchKeys(mine, hostKeys) {
  const host = [...(hostKeys || [])].sort((a, b) => (b.default ? 1 : 0) - (a.default ? 1 : 0));
  for (const h of host) { const m = mine.find(x => x.pub.x25519 === h.x25519 && x.pub.mlkem === h.mlkem); if (m) return m; }
  return null;
}

// Once per host while the app runs (again when the key sets change): find this account's keys among
// the key sets; else open the old locked bundle (keys made before round 100) with one of their words.
const adopting = new Map();
try { keyring().onKeys(() => adopting.clear()); } catch { /* no keyring in tests */ }
function adoptOnce(instanceId) {
  if (!adopting.has(instanceId)) adopting.set(instanceId, adopt(instanceId).catch(() => null));
  return adopting.get(instanceId);
}
async function adopt(instanceId) {
  if (!connectionOf(instanceId)) { adopting.delete(instanceId); return null; }
  const sets = await setIdentities();
  if (!sets.length) return null;
  const r = await req(instanceId, 'e2e.keys', {}).catch(() => null);
  let hostKeys = r?.keys;
  if (!hostKeys) {   // an older host: its one identity
    const me = accountOf(instanceId);
    const g = me ? await req(instanceId, 'e2e.identity.get', { accounts: [me] }).catch(() => null) : null;
    hostKeys = g?.identities?.[me] ? [{ ...g.identities[me], default: true }] : [];
  }
  const hit = matchKeys(sets.map(x => ({ ...x, pub: C.publicOf(x.id) })), hostKeys);
  let id = hit?.id || null;
  if (!id && hostKeys.length) {
    const b = await req(instanceId, 'e2e.backup.get', {}).catch(() => null);
    if (b?.blob) {
      for (const { set } of sets) {
        const words = await keyring().wordsOf(set.id);
        try { id = await C.unlockIdentity(b.blob, words); break; } catch { /* not these words */ }
      }
    }
  }
  if (!id) return null;
  await saveIdentity(instanceId, id);
  ids.set(instanceId, id);
  emit();
  return id;
}

/**
 * Ready to make an encrypted room on this host — never asks for words the device has:
 *   keys here (or found among the key sets) → { ok: true }
 *   the host has none for this account → made from Main (Main is made first when there is no key set;
 *     its words are then under Key sets) → { ok: true, made: true }
 *   the host has keys from words that are not on this device → { ok: false, needWords: true }
 */
export async function ensureEncryption(instanceId, { onStage } = {}) {
  if (await loadIdentity(instanceId)) return { ok: true };
  const r = await req(instanceId, 'e2e.keys', {}).catch(() => null);
  const me = accountOf(instanceId);
  const g = !r && me ? await req(instanceId, 'e2e.identity.get', { accounts: [me] }).catch(() => null) : null;
  if ((r?.keys || []).length || g?.identities?.[me]) return { ok: false, needWords: true };
  const K = keyring();
  if (!(await K.keySets()).some(k => k.main)) await K.ensureMain(C.newPhrase());
  await setupEncryption(instanceId, { onStage });
  return { ok: true, made: true };
}

/** Round 124: this room uses that key set's keys (added to the host when new there). */
export async function useKeySetIn(instanceId, room, setId) {
  const id = await identityOfSet(setId);
  if (!id) throw Object.assign(new Error('no_set'), { code: 'no_set' });
  const added = await req(instanceId, 'e2e.key.add', C.publicOf(id));
  const keyId = added?.keyId;
  if (!keyId) return null;
  await req(instanceId, 'room.e2e.key', { room, key: keyId });
  return keyId;
}
export function myPublic(instanceId) { const id = ids.get(instanceId); return id ? C.publicOf(id) : null; }
export function safetyCodeOf(instanceId) { const p = myPublic(instanceId); return p ? C.safetyCode(p) : null; }

const req = (instanceId, t, d) => {
  const c = connectionOf(instanceId);
  if (!c) throw Object.assign(new Error('not connected'), { code: 'network' });
  return c.request(t, d);
};

const accountOf = (instanceId) => (appGetState().instances?.list || []).find(x => x.id === instanceId)?.accountId || null;
/** A moment for the screen to draw before heavy work (making keys holds the JS thread). */
const frame = () => new Promise(r => setTimeout(r, 40));

/**
 * Round 124 — what the Encryption page says for a host: the account's keys there, and whether this
 * device opens them (with which key set). Keys kept here that the host no longer has (another device
 * started over) are dropped, and the key sets are looked at again.
 *   → { here, hostHas, setName, others: [names of the other key sets this account uses there] }
 */
export async function keysState(instanceId) {
  let own = await loadIdentity(instanceId);
  const r = await req(instanceId, 'e2e.keys', {}).catch(() => null);
  let hostKeys = r?.keys;
  if (!hostKeys) {
    const me = accountOf(instanceId);
    const g = me ? await req(instanceId, 'e2e.identity.get', { accounts: [me] }).catch(() => null) : null;
    hostKeys = g?.identities?.[me] ? [{ ...g.identities[me], default: true }] : [];
  }
  const has = (id) => !!id && hostKeys.some(k => k.x25519 === C.publicOf(id).x25519);
  if (own && hostKeys.length && !has(own)) {
    await forgetIdentity(instanceId); ids.delete(instanceId); adopting.delete(instanceId);
    own = await adoptOnce(instanceId);
  }
  const sets = await setIdentities().catch(() => []);
  const mineSet = own ? sets.find(x => C.publicOf(x.id).x25519 === C.publicOf(own).x25519)?.set : null;
  const others = sets.filter(x => x.set.id !== mineSet?.id && has(x.id)).map(x => x.set.name);
  return { here: !!own && (has(own) || !hostKeys.length), hostHas: hostKeys.length > 0, setName: mineSet?.name || null, others };
}

/**
 * New keys for this account: a new identity, its public keys on the host, and the recovery bundle
 * locked with a new phrase. → the phrase (shown once; the person keeps it). Also "Start over" (round
 * 97: the phrase was lost): the host drops the room keys wrapped to the old keys, and the devices of
 * the others in each room wrap them again for the new ones — a room only you were in stays locked.
 *   onStage('keys' | 'lock' | 'send' | 'done'), onProgress(0…1 while locking)
 */
export async function setupEncryption(instanceId, { onProgress, onStage } = {}) {
  onStage?.('keys');
  await frame();
  // Round 100: the room keys are MADE FROM the words — the words of "Main" when this phone already
  // has them (a wallet made first), else new ones. The same 12 words: rooms and wallets.
  const K = require('../wallet/keyring');
  const H = require('../wallet/hd');
  let main = (await K.keySets()).find(k => k.main) || null;
  // Round 124: no key set yet — Main is made first, so its words are always under Key sets.
  if (!main) main = await K.ensureMain(C.newPhrase());
  const phrase = (main && await K.wordsOf(main.id)) || C.newPhrase();
  const id = C.identityFromSeed(await H.seedFromWords(phrase));
  onStage?.('lock');
  await frame();
  const bundle = await C.lockIdentity(id, phrase, { onProgress });
  onStage?.('send');
  await req(instanceId, 'e2e.identity.set', C.publicOf(id));
  await req(instanceId, 'e2e.backup.set', { blob: bundle });
  await saveIdentity(instanceId, id);
  ids.set(instanceId, id);
  for (const k of [...roomKeys.keys()]) if (k.startsWith(`${instanceId}|`)) roomKeys.delete(k);
  await keepForWallet(instanceId, phrase);
  onStage?.('done');
  emit();
  return phrase;
}

/**
 * ROUND 102 — "we really need to be able to unlock the secret rooms and wallet with the same seed
 * phrase". Keys made before round 100 (or set up apart from the wallet) came from OTHER words.
 *   wordsMatch → 'same' | 'different' | 'noWallet' | 'noKeys'
 */
// Round 119 ("encryption settings page is not opened instantly"): the keys a key set's words make
// cost a PBKDF2 of 2048 rounds and an ML-KEM key in JavaScript — a second or more on a phone, every
// time Encryption opened, once per host. Only their PUBLIC half is kept, per key set (a set's words
// never change; a removed set's id is not used again).
const fromSet = new Map();
export async function wordsMatch(instanceId, setId = null) {
  const id = await loadIdentity(instanceId);
  if (!id) return 'noKeys';
  const K = require('../wallet/keyring');
  const H = require('../wallet/hd');
  const main = (await K.keySets()).find(k => (setId ? k.id === setId : k.main)) || null;
  if (!main) return 'noWallet';
  let fromWords = fromSet.get(main.id);
  if (!fromWords) {
    const words = await K.wordsOf(main.id);
    if (!words) return 'noWallet';
    fromWords = C.publicOf(C.identityFromSeed(await H.seedFromWords(words)));
    fromSet.set(main.id, fromWords);
  }
  const now = C.publicOf(id);
  return fromWords.x25519 === now.x25519 && fromWords.mlkem === now.mlkem ? 'same' : 'different';
}

/** Pure — tested: the envelopes this account needs again for its new keys, per (room, epoch). */
export function rewrapPlan(held, newPub, wrap = C.wrapKey) {
  const out = [];
  for (const [room, keys] of held) for (const [epoch, key] of keys) out.push({ room, epoch, envelope: wrap(key, newPub, room) });
  return out;
}

/**
 * The room keys move to keys made from the wallet's 12 words: every room key this device can open
 * (each encrypted room, every epoch) is read first, the new public keys go to the host (which drops
 * the old envelopes), then each key is wrapped again for the new keys and the recovery bundle is
 * locked with the wallet's words. From then on the wallet's words open both.
 *   onStage('read' | 'keys' | 'send' | 'done')
 */
export async function useWalletWords(instanceId, { onStage, onProgress, setId = null } = {}) {
  const old = await loadIdentity(instanceId);
  if (!old) throw Object.assign(new Error('no_identity'), { code: 'no_identity' });
  const K = require('../wallet/keyring');
  const H = require('../wallet/hd');
  // Round 108: any key set's words (default: Main's).
  const main = (await K.keySets()).find(k => (setId ? k.id === setId : k.main)) || null;
  const words = main && await K.wordsOf(main.id);
  if (!words) throw Object.assign(new Error('no_wallet'), { code: 'no_wallet' });
  onStage?.('read');
  const [mine, guest] = await Promise.all([
    req(instanceId, 'room.list', {}).catch(() => ({ rooms: [] })),
    req(instanceId, 'room.invitedTo', {}).catch(() => ({ rooms: [] })),
  ]);
  const rooms = [...(mine.rooms || []), ...(guest.rooms || [])].filter(r => r && r.kind === 'e2e').map(r => r.id);
  const held = new Map();
  for (const room of new Set(rooms)) {
    const r = await req(instanceId, 'room.keys', { room }).catch(() => null);
    const keys = new Map();
    for (const m of r?.mine || []) { try { keys.set(m.epoch, C.unwrapKey(m.envelope, old, room)); } catch { /* not ours */ } }
    if (keys.size) held.set(room, keys);
  }
  onStage?.('keys');
  await frame();
  const id = C.identityFromSeed(await H.seedFromWords(words));
  const bundle = await C.lockIdentity(id, words, { onProgress });
  onStage?.('send');
  await req(instanceId, 'e2e.identity.set', C.publicOf(id));
  for (const g of rewrapPlan(held, C.publicOf(id))) {
    const me = accountOf(instanceId);
    if (me) await req(instanceId, 'room.keys.put', { room: g.room, epoch: g.epoch, envelopes: { [me]: g.envelope } }).catch(() => {});
  }
  await req(instanceId, 'e2e.backup.set', { blob: bundle });
  await saveIdentity(instanceId, id);
  ids.set(instanceId, id);
  for (const k of [...roomKeys.keys()]) if (k.startsWith(`${instanceId}|`)) roomKeys.delete(k);
  onStage?.('done');
  emit();
  return { rooms: held.size };
}

// ── rooms ────────────────────────────────────────────────────────────────
const rk = (instanceId, room) => `${instanceId}|${room}`;
export const roomReady = (instanceId, room) => !!roomKeys.get(rk(instanceId, room))?.epoch;
/** This device holds that epoch's key for the room. */
export const hasEpoch = (instanceId, room, epoch) => !!roomKeys.get(rk(instanceId, room))?.keys.has(epoch);
const looked = new Map();
/** Throttle: read a room's keys again at most every 10 s (a locked message asks). */
export function lookAgain(instanceId, room, now = Date.now()) {
  const k = rk(instanceId, room);
  if (now - (looked.get(k) || 0) < 10000) return false;
  looked.set(k, now);
  return true;
}

/**
 * The room's keys here, from the host's envelopes. `create`: a new room — epoch 1 made here.
 * Members still without the current key get it from this device (wrapped to their public keys).
 */
export async function prepareRoom(instanceId, room, { create = false } = {}) {
  await loadIdentity(instanceId);
  // Round 124: every key this device holds for the host — its own and every key set's.
  const mine = await allMine(instanceId);
  if (!mine.length) return false;
  const aad = room;
  let r = await req(instanceId, 'room.keys', { room });
  if (r.identities) roomIdentities.set(rk(instanceId, room), r.identities);
  const have = roomKeys.get(rk(instanceId, room)) || { epoch: 0, keys: new Map() };
  for (const m of r.mine || []) {
    if (have.keys.has(m.epoch)) continue;
    for (const id of mine) { try { have.keys.set(m.epoch, C.unwrapKey(m.envelope, id, aad)); break; } catch { /* not for these keys */ } }
  }
  if (!r.epoch && create) {
    const key = C.newRoomKey();
    const envelopes = {};
    // Every member with keys gets it now (the owner at least: this account).
    for (const [acct, pub] of Object.entries(r.identities || {})) envelopes[acct] = C.wrapKey(key, pub, aad);
    const mineAcct = (r.members || []).find(a => mine.some(id => r.identities?.[a]?.x25519 === C.publicOf(id).x25519));
    if (!mineAcct) return false;
    await req(instanceId, 'room.keys.put', { room, epoch: 1, envelopes });
    have.keys.set(1, key);
    r = { ...r, epoch: 1, missing: (r.missing || []).filter(a => !envelopes[a]) };
  }
  have.epoch = Math.max(have.epoch, r.epoch || 0, ...have.keys.keys());
  roomKeys.set(rk(instanceId, room), have);
  // Round 97 — someone who had the key left: a NEW key (the next epoch) for those who remain, made
  // here; whoever left never gets it. Two devices at once: the host keeps the first, the other's
  // envelopes are refused and it reads the new one on the next look.
  if (r.rotate && have.keys.has(r.epoch)) {
    const next = (r.epoch || 0) + 1;
    const key = C.newRoomKey();
    const envelopes = {};
    for (const acct of r.members || []) { const pub = r.identities?.[acct]; if (pub) envelopes[acct] = C.wrapKey(key, pub, aad); }
    try {
      const put = await req(instanceId, 'room.keys.put', { room, epoch: next, envelopes });
      if (put?.added) { have.keys.set(next, key); have.epoch = next; r = { ...r, epoch: next, grants: [] }; }
    } catch { /* another device was first */ }
  }
  // Grants: every (member, epoch) still without a key that this device holds — a newcomer's current
  // key; every epoch since they came for someone whose keys were made again.
  const grants = (r.grants || (r.missing || []).map(a => ({ account: a, epoch: r.epoch })));
  const byEpoch = new Map();
  for (const g of grants) {
    const key = have.keys.get(g.epoch);
    const pub = r.identities?.[g.account];
    if (!key || !pub) continue;
    if (!byEpoch.has(g.epoch)) byEpoch.set(g.epoch, {});
    byEpoch.get(g.epoch)[g.account] = C.wrapKey(key, pub, aad);
  }
  for (const [epoch, envelopes] of byEpoch) await req(instanceId, 'room.keys.put', { room, epoch, envelopes }).catch(() => {});
  emit();
  return have.keys.has(have.epoch);
}

/**
 * Round 116 ("what is 'your safety code' about?"): the code of each member's keys AS THIS DEVICE USES
 * THEM to seal the room's key for them. Compared with the code that member sees on their own phone
 * (Encryption → Your safety code): the same means nobody — the host included — swapped their keys.
 * → [{ account, code }] (yours too), or [] before the room was opened here.
 */
export function memberCodes(instanceId, room) {
  const ids = roomIdentities.get(rk(instanceId, room)) || {};
  return memberCodesFrom(ids);
}
/** Pure — tested. */
export function memberCodesFrom(identities) {
  return Object.entries(identities || {}).filter(([, p]) => p?.x25519 && p?.mlkem).map(([account, p]) => ({ account, code: C.safetyCode(p) }));
}

/** Pure — what a device does with a room.keys answer (tested): which epochs it can grant to whom. */
export function grantPlan(r, heldEpochs) {
  const held = new Set(heldEpochs);
  const out = [];
  for (const g of r?.grants || []) if (held.has(g.epoch) && r.identities?.[g.account]) out.push(g);
  return out;
}

/** The host refused a message because the room's key moved on (round 97). Pure. */
export const needsNewKey = (e) => e?.key === 'server.e2e.stale' || e?.key === 'server.e2e.rekey';

/**
 * Round 98 — the same 12 words open your wallets: kept in this phone's keychain when they are made or
 * typed here, unless a wallet is kept already — a wallet's words are never replaced (its funds would
 * vanish from view; "Start over" makes new keys, not a new wallet).
 */
async function keepForWallet(instanceId, phrase) {
  try {
    // eslint-disable-next-line global-require
    const W = require('../wallet/walletStore');
    await W.loadWords();
    if (!W.hasWallet()) await W.keepWords(phrase);
  } catch { /* the wallet is optional */ }
}
/** A message body → what goes to the host. Null when this device has no key for the room yet. */
export function sealBody(instanceId, room, body) {
  const k = roomKeys.get(rk(instanceId, room));
  const key = k?.keys.get(k.epoch);
  if (!key) return null;
  const blobs = [];
  for (const a of body.attachments || []) {
    if (a?.blob?.hash) blobs.push({ hash: a.blob.hash });
    // Round 120: a Library entry's own file — named so the host keeps it and members may fetch it.
    if (a?.entry?.blob?.hash && a.entry.blob.hash !== a.blob?.hash) blobs.push({ hash: a.entry.blob.hash });
  }
  return { e2e: C.sealJson(key, k.epoch, body, room), role: body.role === 'assistant' ? 'assistant' : 'user', createdAt: body.createdAt || null, ...(blobs.length ? { blobs } : {}) };
}

/** What the host stored → the body. Null when the key is not here (yet), or it was tampered with. */
export function openBody(instanceId, room, stored) {
  if (!stored?.e2e) return stored;
  const k = roomKeys.get(rk(instanceId, room));
  const key = k?.keys.get(stored.e2e.ep);
  if (!key) return null;
  try { return C.openJson(key, stored.e2e, room); } catch { return null; }
}

/** An encrypted room's name: sealed for the host, opened here. */
export function sealMeta(instanceId, room, meta) {
  const k = roomKeys.get(rk(instanceId, room));
  const key = k?.keys.get(k.epoch);
  return key ? JSON.stringify(C.sealJson(key, k.epoch, meta, `${room}:meta`)) : null;
}
export function openMeta(instanceId, room, sealed) {
  if (!sealed) return null;
  try {
    const s = JSON.parse(sealed);
    const k = roomKeys.get(rk(instanceId, room));
    const key = k?.keys.get(s.ep);
    return key ? C.openJson(key, s, `${room}:meta`) : null;
  } catch { return null; }
}

/** A file for an encrypted room: its bytes sealed with their own key. */
export const sealFileBytes = (bytes) => C.sealBytes(bytes);
export const openFileBytes = (data, key, nonce) => C.openBytes(data, key, nonce);
