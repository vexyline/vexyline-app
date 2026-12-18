/**
 * THE WHOLE BITCOIN / LITECOIN ACCOUNT (round 116) — "I'd like to be able to use vexyline wallet xpub
 * keys for payments… isn't it possible to copy xpub keys of btc and LTC and use those?"
 *
 * The checkout (and any wallet with the same words) uses more addresses of the account than the one
 * this wallet shows: each invoice its own (…/0/1, …/0/2 …), change at …/1/i. Here the account's used
 * addresses are found from its PUBLIC account key (no words needed: utxo.discover) and remembered on
 * this device, so balance, activity and sending cover all of them.
 * A full walk (up to 20 unused addresses in a row) runs at most every few minutes; in between only the
 * addresses known to be used are asked.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HDKey } from '@scure/bip32';
import * as btc from '@scure/btc-signer';
import { UTXO, discover, accountBalance, mergeTxs, utxoItems, utxoActivity, esplora, balanceFrom } from './utxo';

const KEY = (net, xpub) => `vx.wallet.utxoAccount.${net}.${String(xpub).slice(-16)}`;
export const WALK_EVERY_MS = 3 * 60 * 1000;
const walking = new Set();   // walks running behind a balance (round 122)
const mem = new Map();   // key → { at, used: [{ chain, index, address }] }

const statsOf = (net) => async (address) => JSON.parse(await esplora(net, `/address/${address}`));

async function remembered(net, xpub) {
  const k = KEY(net, xpub);
  if (mem.has(k)) return mem.get(k);
  let v = null;
  try { v = JSON.parse((await AsyncStorage.getItem(k)) || 'null'); } catch { v = null; }
  const r = v && Array.isArray(v.used) ? v : { at: 0, used: [] };
  mem.set(k, r);
  return r;
}

/** Pure — tested: walk the whole account again, or only ask the known addresses? */
export const walkDue = (rec, now = Date.now(), force = false) => force || !rec?.at || !rec.used?.length || now - rec.at >= WALK_EVERY_MS;

/** The account's used addresses with their stats (the walk, or the known ones). */
export async function accountAddresses(net, pub, { force = false, now = Date.now() } = {}) {
  const xpub = pub?.xpub;
  if (!xpub) return [{ address: pub.address, chain: 0, index: 0, stats: await statsOf(net)(pub.address) }];
  const rec = await remembered(net, xpub);
  let entries;
  const walk = async () => {
    const found = await discover(net, xpub, { statsOf: statsOf(net), known: rec.used });
    const next = { at: now, used: found.map(({ chain, index, address }) => ({ chain, index, address })) };
    mem.set(KEY(net, xpub), next);
    AsyncStorage.setItem(KEY(net, xpub), JSON.stringify(next)).catch(() => {});
    return found;
  };
  // Round 122: with addresses already known, the balance comes from them at once and the walk for
  // new ones runs behind it (the next look has them) — it made every wallet open wait for it.
  if (walkDue(rec, now, force) && (force || !rec?.used?.length)) entries = await walk();
  else {
    if (walkDue(rec, now, force) && !walking.has(KEY(net, xpub))) {
      walking.add(KEY(net, xpub));
      walk().catch(() => {}).finally(() => walking.delete(KEY(net, xpub)));
    }
    entries = await Promise.all(rec.used.map(async (u) => ({ ...u, stats: await statsOf(net)(u.address) })));
  }
  return entries;
}

/** Balance of the whole account. */
export async function hdBalance(net, pub, o) {
  const entries = await accountAddresses(net, pub, o);
  return entries.length === 1 ? balanceFrom(entries[0].stats) : accountBalance(entries);
}

/** Activity of the whole account: each used address's latest 25, merged. One address: paged as before. */
export async function hdActivity(net, pub, older = null) {
  const entries = await accountAddresses(net, pub);
  if (entries.length <= 1) return utxoActivity(net, pub.address, older);
  if (older) return { items: [], more: null };
  const lists = await Promise.all(entries.filter(e => Number(e.stats?.chain_stats?.tx_count || 0) + Number(e.stats?.mempool_stats?.tx_count || 0) > 0)
    .map(e => esplora(net, `/address/${e.address}/txs`).then(JSON.parse).catch(() => [])));
  const me = new Set(entries.map(e => e.address));
  return { items: utxoItems(mergeTxs(lists), me, UTXO[net].decimals), more: null };
}

/**
 * What can be spent, and the key of each address it sits on. `account` = wallets()[net] (it holds the
 * account's private node, `node`, in memory only). → { utxos: [{ txid, vout, value, address }], signers }
 */
export async function hdSpendable(net, pub, account) {
  const entries = await accountAddresses(net, pub);
  const funded = entries.filter(e => balanceFrom(e.stats).amount > 0n);
  const utxos = (await Promise.all(funded.map(async (e) => JSON.parse(await esplora(net, `/address/${e.address}/utxo`)).map(u => ({ ...u, address: e.address }))))).flat();
  const signers = {};
  for (const e of funded) signers[e.address] = signerAt(net, account, e.chain, e.index);
  return { utxos, signers };
}
/** The key and script of …/chain/index from the account's private node. Pure — tested. */
export function signerAt(net, account, chain, index) {
  if (chain === 0 && index === 0) return { privateKey: account.privateKey, script: account.script };
  const node = account.node instanceof HDKey ? account.node.deriveChild(chain).deriveChild(index) : null;
  if (!node?.privateKey) throw Object.assign(new Error('no_key'), { code: 'no_key' });
  return { privateKey: node.privateKey, script: btc.p2wpkh(node.publicKey, UTXO[net].network).script };
}
