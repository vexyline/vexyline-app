/**
 * ACTIVITY (round 100): "only SOL has an activity box — the others need it too", "I don't see
 * activity on USDT on BSC even though I received a transaction", "show some info that we could copy
 * on expanding the transaction".
 *
 * One list per coin or token, newest first: { id, at, ok, err?, dir: 'in'|'out'|'self'|null,
 *   amount: BigInt|null, decimals, fee: BigInt|null, feeDecimals, counterparty?, pending? }
 *   Solana coin       the address's signatures → each transaction's SOL change for you
 *   Solana token      the token account's signatures → each transaction's token change for you
 *   EVM token         Transfer events from / to you, read from the network in block windows and
 *                     KEPT on this device (only new blocks are asked again; "Older" asks further back)
 *   EVM coin          what you sent from here (a coin received leaves no event to read without an
 *                     indexer — the explorer link shows everything)
 *   Monero / Wownero  nothing here yet (needs the chain scanned with the view key)
 * What you send from this app is added at once (pending) and replaced when the network has it.
 */
import { chainHistory } from './xmr/wallet';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { solActivity, solTransaction, associatedTokenAccount } from './solana';
import { transferLogs, blockTime, evmHeight } from './evm';
import { nodesOf, loadNodes, loadExplorerApis, explorerApiOf } from './networks';
import { isEvmChain, loadEvmNets } from './evmNets';
import { base58 } from '@scure/base';
import { isUtxo, utxoStatus } from './utxo';
import { hdActivity } from './utxoHd';

const SENT = 'vx.wallet.sent';
const LOGS = (chain, token, addr) => `vx.wallet.logs.${chain}.${String(token).toLowerCase()}.${String(addr).toLowerCase()}`;
// How far back the first look goes, and how many blocks one request covers (public nodes limit it).
const WINDOW = { eth: 50000, bsc: 120000 };
const CHUNK = 5000;

// ── what this app sent ──
export async function rememberSent(entry) {
  let list = [];
  try { list = JSON.parse((await AsyncStorage.getItem(SENT)) || '[]'); } catch { list = []; }
  list = [{ ...entry, amount: String(entry.amount ?? ''), fee: entry.fee != null ? String(entry.fee) : null, at: Date.now(), pending: true }, ...list.filter(x => x.id !== entry.id)].slice(0, 200);
  await AsyncStorage.setItem(SENT, JSON.stringify(list)).catch(() => {});
}
async function sentFor(assetId) {
  try { return JSON.parse((await AsyncStorage.getItem(SENT)) || '[]').filter(x => x.assetId === assetId); } catch { return []; }
}
const fromSent = (x, decimals) => ({ id: x.id, at: x.at, ok: true, dir: 'out', amount: x.amount ? BigInt(x.amount) : null, decimals, fee: x.fee ? BigInt(x.fee) : null, counterparty: x.to, pending: true, local: true });

/** Merge what the network says with what was sent from here (by id). Pure — tested. */
export function mergeActivity(network, local) {
  const ids = new Set(network.map(x => x.id));
  return [...network, ...local.filter(x => !ids.has(x.id))].sort((a, b) => (b.at || Infinity) - (a.at || Infinity));
}

// ── Solana ──
/** One parsed Solana transaction → the change for `owner` (of SOL, or of a token's mint). Pure — tested. */
export function solChange(tx, owner, mint = null) {
  if (!tx?.meta) return null;
  const keys = (tx.transaction?.message?.accountKeys || []).map(k => (typeof k === 'string' ? k : k.pubkey));
  const fee = BigInt(tx.meta.fee || 0);
  const payer = keys[0];
  if (!mint) {
    const i = keys.indexOf(owner);
    if (i < 0) return null;
    let delta = BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i]);
    if (payer === owner) delta += fee;   // the fee is shown apart
    const other = keys.find((k, j) => j !== i && j !== 0 && tx.meta.postBalances[j] !== tx.meta.preBalances[j]) || (payer !== owner ? payer : null);
    return { delta, fee: payer === owner ? fee : null, counterparty: other || null };
  }
  const sum = (list) => (list || []).filter(b => b.owner === owner && b.mint === mint).reduce((a, b) => a + BigInt(b.uiTokenAmount?.amount || 0), 0n);
  const delta = sum(tx.meta.postTokenBalances) - sum(tx.meta.preTokenBalances);
  const other = (tx.meta.postTokenBalances || []).find(b => b.mint === mint && b.owner !== owner)?.owner || null;
  return { delta, fee: payer === owner ? fee : null, counterparty: other };
}

async function solList(address, mint, decimals, before) {
  const watch = mint ? base58.encode(associatedTokenAccount(base58.decode(address), base58.decode(mint))) : address;
  const sigs = await solActivity(watch, 12, before);
  const out = [];
  // Five at a time: public nodes refuse bursts.
  for (let i = 0; i < sigs.length; i += 5) {
    const part = await Promise.all(sigs.slice(i, i + 5).map(async (s) => {
      let ch = null;
      try { ch = solChange(await solTransaction(s.id), address, mint); } catch { /* the signature alone */ }
      const delta = ch?.delta ?? null;
      return { id: s.id, at: s.at, ok: s.ok, err: s.err ? JSON.stringify(s.err) : null, dir: delta == null ? null : delta > 0n ? 'in' : delta < 0n ? 'out' : 'self',
        amount: delta == null ? null : (delta < 0n ? -delta : delta), decimals, fee: ch?.fee ?? null, feeDecimals: 9, counterparty: ch?.counterparty || null };
    }));
    out.push(...part);
  }
  return { items: out, more: sigs.length === 12 ? sigs[sigs.length - 1].id : null };
}

// ── EVM coins: an explorer's index ──
/** Blockscout v2 / Etherscan txlist rows → activity items. Pure — tested. */
export function fromBlockscout(items, me) {
  const self = String(me).toLowerCase();
  return (items || []).map(x => {
    const from = String(x.from?.hash || '').toLowerCase(); const to = String(x.to?.hash || '').toLowerCase();
    return { id: x.hash, at: x.timestamp ? Date.parse(x.timestamp) : null, ok: x.status !== 'error' && x.result !== 'error' && !x.error, err: x.result && x.result !== 'success' ? x.result : null,
      dir: from === self && to === self ? 'self' : to === self ? 'in' : 'out', amount: BigInt(x.value || 0), decimals: 18,
      fee: from === self && x.fee?.value ? BigInt(x.fee.value) : null, feeDecimals: 18, counterparty: to === self ? x.from?.hash : x.to?.hash };
  });
}
export function fromEtherscan(rows, me) {
  const self = String(me).toLowerCase();
  return (Array.isArray(rows) ? rows : []).map(x => {
    const from = String(x.from || '').toLowerCase(); const to = String(x.to || '').toLowerCase();
    return { id: x.hash, at: Number(x.timeStamp) * 1000 || null, ok: x.isError !== '1', err: x.isError === '1' ? 'reverted' : null,
      dir: from === self && to === self ? 'self' : to === self ? 'in' : 'out', amount: BigInt(x.value || 0), decimals: 18,
      fee: from === self && x.gasUsed && x.gasPrice ? BigInt(x.gasUsed) * BigInt(x.gasPrice) : null, feeDecimals: 18, counterparty: to === self ? x.from : x.to };
  });
}
async function coinHistory(chain, address, older) {
  await loadExplorerApis();
  const api = explorerApiOf(chain);
  if (api) {
    const page = older ? Number(older) : 1;
    const u = `${api}${api.includes('?') ? '&' : '?'}module=account&action=txlist&address=${address}&sort=desc&page=${page}&offset=25`;
    const j = await (await fetch(u)).json();
    if (j.status !== '1' && !Array.isArray(j.result)) throw new Error(String(j.result || j.message || 'explorer'));
    const items = fromEtherscan(j.result, address);
    return { items, more: items.length === 25 ? String(page + 1) : null };
  }
  if (chain === 'eth') {
    const q = older ? `?${older}` : '';
    const j = await (await fetch(`https://eth.blockscout.com/api/v2/addresses/${address}/transactions${q}`)).json();
    const next = j.next_page_params ? new URLSearchParams(Object.entries(j.next_page_params).map(([k, v]) => [k, String(v)])).toString() : null;
    return { items: fromBlockscout(j.items, address), more: next };
  }
  return null;
}

// ── EVM tokens: Transfer events, kept ──
async function readLogs(key) { try { return JSON.parse((await AsyncStorage.getItem(key)) || 'null'); } catch { return null; } }
/** Block windows from `from` to `to`, CHUNK each. Pure — tested. */
export function windows(from, to, chunk = CHUNK) {
  const out = [];
  for (let a = from; a <= to; a += chunk) out.push([a, Math.min(to, a + chunk - 1)]);
  return out;
}
const logItem = (l, me, decimals) => {
  const from = `0x${String(l.topics?.[1] || '').slice(26)}`.toLowerCase();
  const to = `0x${String(l.topics?.[2] || '').slice(26)}`.toLowerCase();
  const self = String(me).toLowerCase();
  return { id: l.transactionHash, block: Number(BigInt(l.blockNumber)), ok: true, dir: from === self && to === self ? 'self' : to === self ? 'in' : 'out',
    amount: BigInt(l.data && l.data !== '0x' ? l.data : 0), decimals, counterparty: to === self ? from : to, fee: null, feeDecimals: 18 };
};
// A node that refuses a range ("block range too large", "limit exceeded") gets it in halves.
async function logsSplit(urls, token, address, a, b) {
  try { return await transferLogs(urls, token, address, a, b); } catch (e) {
    if (b - a < 400) throw e;
    const mid = Math.floor((a + b) / 2);
    return [...await logsSplit(urls, token, address, a, mid), ...await logsSplit(urls, token, address, mid + 1, b)];
  }
}
async function scan(urls, token, address, ranges, decimals) {
  const found = [];
  for (let i = 0; i < ranges.length; i += 3) {
    const part = await Promise.all(ranges.slice(i, i + 3).map(([a, b]) => logsSplit(urls, token, address, a, b)));
    for (const logs of part) for (const l of logs) found.push(logItem(l, address, decimals));
  }
  return found;
}
async function evmTokenList(chain, token, address, decimals, older) {
  const urls = nodesOf(chain);
  const key = LOGS(chain, token, address);
  const kept = (await readLogs(key)) || { from: null, to: null, items: [] };
  const latest = await evmHeight(urls);
  const win = WINDOW[chain] || 50000;
  let ranges;
  if (kept.to == null) { kept.from = Math.max(0, latest - win); kept.to = kept.from - 1; }
  if (older) { const a = Math.max(0, kept.from - win); ranges = windows(a, kept.from - 1); kept.from = a; }
  else ranges = windows(kept.to + 1, latest);
  if (!older) kept.to = latest;
  const found = ranges.length ? await scan(urls, token, address, ranges, decimals) : [];
  const byId = new Map([...kept.items.map(x => [x.id, x]), ...found.map(x => [x.id, { ...x, amount: String(x.amount) }])]);
  const items = [...byId.values()].sort((a, b) => b.block - a.block).slice(0, 300);
  // Times for the newest ones (one block read each; kept with them).
  await Promise.all(items.slice(0, 15).filter(x => !x.at).map(async (x) => { try { x.at = await blockTime(urls, x.block); } catch { /* later */ } }));
  await AsyncStorage.setItem(key, JSON.stringify({ ...kept, items })).catch(() => {});
  return { items: items.map(x => ({ ...x, amount: BigInt(x.amount) })), more: kept.from > 0 ? 'older' : null };
}

/**
 * A row's waiting words (round 113 — "Sent · not in a block yet … is it correct? because there is
 * already one confirmation": a payment sent counts as waiting until its change can be spent, and every
 * waiting SENT row said "not in a block yet", in a block or not). Pure — tested.
 */
export function pendingWords(x, t) {
  if (x.mempool) return ` · ${t('wallet.act.mempool', 'in the mempool')}`;
  if (!x.pending) return '';
  const inBlock = x.block != null || (x.confirmations || 0) > 0;
  if (inBlock && x.lock) return ` · ${t('wallet.act.confirmations', 'confirming ({{n}}/{{of}})', { n: x.confirmations || 0, of: x.lock })}`;
  if (x.dir === 'in' || inBlock) return ` · ${t('wallet.act.confirming', 'confirming')}`;
  return ` · ${t('wallet.act.notInBlock', 'not in a block yet')}`;
}
/** Never a "−-": what moved, without its sign (the arrow says which way). */
export const absAmount = (a) => (typeof a === 'bigint' && a < 0n ? -a : a);

/** The scan's history as activity rows. Pure — tested. */
export function xmrItems(history, { decimals = 12, lock = 10 } = {}) {
  return history.map(h => ({ id: h.id, at: h.time ? h.time * 1000 : null, ok: true, dir: h.dir, amount: h.amount, decimals,
    counterparty: h.to || null, pending: h.pending || h.confirmations < lock, block: h.height, confirmations: h.confirmations, lock, mempool: !!h.mempool }));
}

/** The activity of one coin or token. `older`: the next page further back. */
export async function activityOf(asset, pub, older = null) {
  await Promise.all([loadNodes(), loadEvmNets()]);
  const local = (await sentFor(asset.id)).map(x => fromSent(x, asset.decimals));
  // Round 101: Monero from the device's own scan (xmr/wallet.js); round 102: Wownero the same way.
  if (asset.chain === 'xmr') return { items: mergeActivity(xmrItems(await chainHistory('xmr')), local), more: null };
  if (asset.chain === 'wow') return { items: mergeActivity(xmrItems(await chainHistory('wow'), { decimals: 11, lock: 4 }), local), more: null };
  // Round 107: Bitcoin / Litecoin — the address's transactions, 25 a page ("Older" goes further back).
  if (isUtxo(asset.chain)) {
    // Round 116: every used address of the account, merged (one address: paged as before).
    const r = await hdActivity(asset.chain, pub[asset.chain], older);
    if (older) return { items: r.items, more: r.more };
    // Round 110 — "Why it says 'sent - not in a block' for a Litecoin transaction with 69
    // confirmations": a payment sent from here that the address's latest list does not show is asked
    // for by its own ID — in a block, it is shown as such (and no longer as waiting).
    const seen = new Set(r.items.map(x => x.id));
    const left = await Promise.all(local.filter(x => !seen.has(x.id)).slice(0, 5).map(async (x) => {
      const s = await utxoStatus(asset.chain, x.id).catch(() => null);
      return s?.confirmed ? { ...x, pending: false, local: false, at: s.time ? s.time * 1000 : x.at } : x;
    }));
    return { items: mergeActivity(r.items, [...left, ...local.filter(x => seen.has(x.id))]), more: r.more };
  }
  if (asset.chain === 'sol') {
    const r = await solList(pub.sol.address, asset.kind === 'spl' ? asset.address : null, asset.decimals, older);
    return { items: mergeActivity(r.items, older ? [] : local), more: r.more };
  }
  if (isEvmChain(asset.chain)) {
    if (asset.kind === 'erc20') {
      const r = await evmTokenList(asset.chain, asset.address, pub.evm.address, asset.decimals, !!older);
      return { items: mergeActivity(r.items, older ? [] : local), more: r.more };
    }
    // Round 101: ETH / BNB themselves — from an explorer's index (Blockscout for Ethereum; an
    // Etherscan-compatible API you add for any network); else what was sent from here.
    try {
      const r = await coinHistory(asset.chain, pub.evm.address, older);
      if (r) return { items: mergeActivity(r.items, older ? [] : local), more: r.more };
    } catch { /* below */ }
    return { items: local, more: null, coinOnly: true };
  }
  return { items: local, more: null };
}
