/**
 * BITCOIN AND LITECOIN (round 107) — "We also need to add bitcoin and Litecoin".
 *
 * Native SegWit (BIP84): the same address BlueWallet, Sparrow, Electrum (Bitcoin) and Electrum-LTC,
 * Trust, Exodus (Litecoin) show for the same 12 words:
 *   Bitcoin   m/84'/0'/0'/0/0   bc1q…
 *   Litecoin  m/84'/2'/0'/0/0   ltc1q…
 * One receive address (index 0) to show; change comes back to it — simple, and every one of those
 * wallets finds it when the words are restored there.
 * Round 116 ("use vexyline wallet xpub keys for payments"): the wallet SEES the whole account — every
 * receive address (…/0/i) and change address (…/1/i) that was used, found the way other wallets do (until
 * 20 unused in a row; 10 for change) — so payments to the addresses the checkout makes from this
 * wallet's xpub (and change from Sparrow or Electrum with the same words) are in the balance, the
 * activity and what can be sent.
 * Balance, activity, fees and sending go through an Esplora API (mempool.space / blockstream.info;
 * litecoinspace.org) — asked by the app, and by your host when the app cannot reach it (`setUtxoRelay`).
 * Transactions are built and SIGNED ON THIS DEVICE with @scure/btc-signer (audited, MIT); the private
 * key never leaves it — only the signed transaction is sent.
 */
import * as btc from '@scure/btc-signer';
import { HDKey } from '@scure/bip32';
import { hex } from '@scure/base';

export const UTXO = {
  btc: { name: 'Bitcoin', coinType: 0, network: { bech32: 'bc', pubKeyHash: 0x00, scriptHash: 0x05, wif: 0x80 }, api: ['https://mempool.space/api', 'https://blockstream.info/api'], dust: 546n, decimals: 8 },
  ltc: { name: 'Litecoin', coinType: 2, network: { bech32: 'ltc', pubKeyHash: 0x30, scriptHash: 0x32, wif: 0xb0 }, api: ['https://litecoinspace.org/api'], dust: 1000n, decimals: 8 },
};
export const isUtxo = (chain) => chain === 'btc' || chain === 'ltc';
export const utxoPath = (net, index = 0) => `m/84'/${UTXO[net].coinType}'/0'/0/${index}`;

/** Seed → { privateKey, publicKey, address } of the receive address. Pure — tested (BIP84's vector). */
export function utxoAccount(seed, net) {
  const node = HDKey.fromMasterSeed(seed).derive(utxoPath(net));
  const pay = btc.p2wpkh(node.publicKey, UTXO[net].network);
  return { privateKey: node.privateKey, publicKey: node.publicKey, address: pay.address, script: pay.script };
}

/**
 * Round 115 ("see our xpub for Bitcoin and Litecoin in keys"): the ACCOUNT's extended public key
 * (m/84'/c'/0') — what a watch-only wallet imports to see every address and payment of this account
 * (it cannot spend). Two spellings of the same key: "zpub" (SLIP-132: says native SegWit — Sparrow,
 * BlueWallet, Electrum, Electrum-LTC) and "xpub" (the plain BIP-32 form — Bitcoin/Litecoin Core
 * descriptors, BTCPay, most services). Pure — tested (BIP84's vector).
 */
const XPUB = { private: 0x0488ade4, public: 0x0488b21e };
const ZPUB = { private: 0x04b2430c, public: 0x04b24746 };
export const utxoAccountPath = (net) => `m/84'/${UTXO[net].coinType}'/0'`;
/** The account's PRIVATE node (m/84'/c'/0') — kept in memory with the wallet, to sign coins on any of
 *  its addresses (round 116). Never saved. */
export const utxoAccountNode = (seed, net) => HDKey.fromMasterSeed(seed).derive(utxoAccountPath(net));
export function utxoExtended(seed, net) {
  const path = utxoAccountPath(net);
  const x = HDKey.fromMasterSeed(seed, XPUB);
  const node = x.derive(path);
  const z = HDKey.fromMasterSeed(seed, ZPUB).derive(path);
  const fp = x.fingerprint.toString(16).padStart(8, '0');
  return { path, xpub: node.publicExtendedKey, zpub: z.publicExtendedKey, descriptor: `wpkh([${fp}/84h/${UTXO[net].coinType}h/0h]${node.publicExtendedKey}/0/*)` };
}

// ── the whole account (round 116) ──
export const GAP = { 0: 20, 1: 10 };   // receive, change: unused addresses in a row before the walk stops
const nodes = new Map();               // `${xpub}:${chain}` → its node (deriving from the string each time is slow)
/** The address at …/chain/index of an account key (xpub or zpub). Pure — tested. */
export function addressAt(xpub, net, chain, index) {
  const k = `${xpub}:${chain}`;
  if (!nodes.has(k)) {
    const zp = /^zpub/.test(xpub);
    nodes.set(k, HDKey.fromExtendedKey(xpub, zp ? ZPUB : XPUB).deriveChild(chain));
    if (nodes.size > 16) nodes.delete(nodes.keys().next().value);
  }
  return btc.p2wpkh(nodes.get(k).deriveChild(index).publicKey, UTXO[net].network).address;
}
const usedStats = (st) => (Number(st?.chain_stats?.tx_count) || 0) + (Number(st?.mempool_stats?.tx_count) || 0) > 0;
/**
 * Walk the account: each chain from index 0 (or after the last one known used) until `gap` unused in a
 * row, asking `statsOf(address)` (Esplora's /address/…) a few at a time. → [{ address, chain, index,
 * stats }] — the used ones, and always …/0/0 (the address the wallet shows). Pure given statsOf — tested.
 */
// batch (round 122): 10 at once — the walk of an account took 7 waves of 5, each as slow as its slowest.
export async function discover(net, xpub, { statsOf, gap = GAP, batch = 10, known = null } = {}) {
  const out = [];
  for (const chain of [0, 1]) {
    // Known used ones are asked again (their balance moves); the walk goes on after the last of them.
    const was = (known || []).filter(k => k.chain === chain).map(k => k.index).sort((a, b) => a - b);
    // Known ones all at once (round 122: one after another before).
    out.push(...await Promise.all(was.map(async (index) => { const address = addressAt(xpub, net, chain, index); return { address, chain, index, stats: await statsOf(address) }; })));
    let i = was.length ? was[was.length - 1] + 1 : 0;
    let misses = 0;
    while (misses < gap[chain]) {
      const idx = Array.from({ length: batch }, (_, k) => i + k);
      const got = await Promise.all(idx.map(async (index) => { const address = addressAt(xpub, net, chain, index); return { address, chain, index, stats: await statsOf(address) }; }));
      for (const g of got) {
        if (misses >= gap[chain]) break;
        if (usedStats(g.stats) || (chain === 0 && g.index === 0)) { out.push(g); if (usedStats(g.stats)) misses = 0; else misses++; } else misses++;
      }
      i += batch;
    }
  }
  const seen = new Set();
  return out.filter(e => (seen.has(e.address) ? false : seen.add(e.address)));
}
/** The account's balance from its addresses' stats. Pure — tested. */
export function accountBalance(entries) {
  return (entries || []).reduce((s, e) => { const b = balanceFrom(e.stats); return { amount: s.amount + b.amount, pending: s.pending + b.pending, confirmed: s.confirmed + b.confirmed }; }, { amount: 0n, pending: 0n, confirmed: 0n });
}
/** Several addresses' transaction lists → one, each once, newest first (waiting ones on top). Pure — tested. */
export function mergeTxs(lists) {
  const by = new Map();
  for (const l of lists || []) for (const t of l || []) if (t?.txid && !by.has(t.txid)) by.set(t.txid, t);
  const when = (t) => (t.status?.confirmed ? t.status.block_time || 0 : Number.MAX_SAFE_INTEGER);
  return [...by.values()].sort((a, b) => when(b) - when(a));
}

/** An address of that network (native SegWit, P2SH or legacy)? Pure — tested. */
export function checkUtxoAddress(net, a) {
  if (!UTXO[net] || typeof a !== 'string' || !a.trim()) return false;
  try { btc.Address(UTXO[net].network).decode(a.trim()); return true; } catch { return false; }
}

// ── the API, with the host as a fallback ──
let relay = null;
/** (net, path, body?) → { status, body } through your host (`chain.esplora`). */
export const setUtxoRelay = (fn) => { relay = fn; };
let apis = null;   // your own Esplora address per network, when set
export const setUtxoApi = (net, list) => { apis = { ...(apis || {}), [net]: [].concat(list || []).filter(Boolean) }; };
const apiOf = (net) => [...((apis && apis[net]) || []), ...UTXO[net].api];

/**
 * A fetch that gives up (round 122): an endpoint that hung kept a balance waiting half a minute or
 * more before the next one — or the host — was asked.
 */
export function timedFetch(fetchImpl, url, init, ms = 7000) {
  if (typeof AbortController === 'undefined') return fetchImpl(url, init);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  return Promise.resolve(fetchImpl(url, { ...(init || {}), signal: ac.signal })).finally(() => clearTimeout(timer));
}

export async function esplora(net, path, { body = null, fetchImpl = globalThis.fetch, via = relay, urls = apiOf(net), timeoutMs = 7000 } = {}) {
  let last = null;
  for (const base of urls) {
    try {
      const res = await timedFetch(fetchImpl, `${base}${path}`, body != null ? { method: 'POST', headers: { 'content-type': 'text/plain' }, body } : undefined, body != null ? 20000 : timeoutMs);
      const text = await res.text();
      // A refused transaction is the network's answer (final), not an endpoint's trouble.
      if (body != null && res.status === 400) throw Object.assign(new Error(text.slice(0, 300)), { code: 'rejected', reason: text.slice(0, 300), final: true });
      if (!res.ok) { last = new Error(`api_http_${res.status}`); continue; }
      return text;
    } catch (e) { if (e.final) throw e; last = e; }
  }
  if (via) {
    let r = null;
    try { r = await via(net, path, body); } catch (e) { last = last || e; }
    if (r && body != null && r.status === 400) throw Object.assign(new Error(String(r.body).slice(0, 300)), { code: 'rejected', reason: String(r.body).slice(0, 300) });
    if (r && r.status >= 200 && r.status < 300) return String(r.body);
  }
  throw last || new Error('api_unreachable');
}
const json = async (net, path, o) => JSON.parse(await esplora(net, path, o));

/** Esplora's address stats → { amount (incl. unconfirmed), pending (unconfirmed part) }. Pure — tested. */
export function balanceFrom(stats) {
  const c = stats?.chain_stats || {}; const m = stats?.mempool_stats || {};
  const confirmed = BigInt(c.funded_txo_sum || 0) - BigInt(c.spent_txo_sum || 0);
  const pending = BigInt(m.funded_txo_sum || 0) - BigInt(m.spent_txo_sum || 0);
  return { amount: confirmed + pending, pending, confirmed };
}
export async function utxoBalance(net, address, o) { return balanceFrom(await json(net, `/address/${address}`, o)); }

/** Esplora transactions → activity items for `me` (the format activity.js uses). Pure — tested. */
export function utxoItems(txs, me, decimals = 8) {
  // `me`: one address, or (round 116) every address of the account.
  const mine = typeof me === 'string' ? (a) => a === me : (a) => !!a && me.has(a);
  return (txs || []).map((t) => {
    const ins = (t.vin || []).filter(i => mine(i.prevout?.scriptpubkey_address)).reduce((s, i) => s + BigInt(i.prevout.value || 0), 0n);
    const outs = (t.vout || []).filter(o => mine(o.scriptpubkey_address)).reduce((s, o) => s + BigInt(o.value || 0), 0n);
    const fee = BigInt(t.fee || 0);
    const sent = ins > 0n;
    // Sent: what left (inputs − change − fee); received: what came.
    const amount = sent ? ins - outs - fee : outs;
    const other = sent ? (t.vout || []).find(o => o.scriptpubkey_address && !mine(o.scriptpubkey_address))?.scriptpubkey_address
      : (t.vin || []).find(i => i.prevout?.scriptpubkey_address && !mine(i.prevout.scriptpubkey_address))?.prevout?.scriptpubkey_address;
    return {
      id: t.txid, at: t.status?.block_time ? t.status.block_time * 1000 : null, ok: true,
      dir: sent ? (amount <= 0n ? 'self' : 'out') : 'in', amount: amount < 0n ? 0n : amount, decimals,
      fee: sent ? fee : null, feeDecimals: decimals, counterparty: other || null, pending: !t.status?.confirmed,
    };
  });
}
/** Newest first, 25 a page; `older` = the last txid seen. */
export async function utxoActivity(net, address, older = null, o) {
  const txs = await json(net, older ? `/address/${address}/txs/chain/${older}` : `/address/${address}/txs`, o);
  const items = utxoItems(txs, address, UTXO[net].decimals);
  const confirmed = txs.filter(t => t.status?.confirmed);
  return { items, more: txs.length >= 25 && confirmed.length ? confirmed[confirmed.length - 1].txid : null };
}

/** One transaction's status → { confirmed, height, time } (null when the API does not know it). */
export async function utxoStatus(net, txid, o) {
  if (!/^[0-9a-f]{64}$/i.test(String(txid || ''))) return null;
  const s = await json(net, `/tx/${String(txid).toLowerCase()}/status`, o);
  return { confirmed: !!s?.confirmed, height: s?.block_height ?? null, time: s?.block_time ?? null };
}

/** Fee rates in sat/vB → { slow, normal, fast }. mempool's /v1/fees/recommended, or Esplora's
 *  /fee-estimates. Pure — tested. */
export function ratesFrom(rec, est) {
  if (rec && Number.isFinite(rec.halfHourFee)) {
    return { slow: Math.max(1, rec.hourFee || rec.economyFee || 1), normal: Math.max(1, rec.halfHourFee), fast: Math.max(1, rec.fastestFee || rec.halfHourFee) };
  }
  const e = est || {};
  const at = (k) => Number(e[k]) || null;
  const fast = Math.ceil(at('1') || at('2') || 2); const normal = Math.ceil(at('3') || at('6') || fast); const slow = Math.ceil(at('144') || at('25') || normal);
  return { slow: Math.max(1, Math.min(slow, normal)), normal: Math.max(1, Math.min(normal, fast)), fast: Math.max(1, fast) };
}
export async function utxoRates(net, o) {
  try { return ratesFrom(await json(net, '/v1/fees/recommended', o), null); } catch { /* Esplora's own */ }
  return ratesFrom(null, await json(net, '/fee-estimates', o));
}

/** vbytes of a P2WPKH transaction with n inputs and m outputs (each output its own kind). Pure — tested. */
export const vsizeOf = (inputs, outputs) => Math.ceil(10.5 + 68 * inputs + 31 * outputs);

/**
 * Which coins to spend (largest first) for `amount` at `rate` sat/vB → { picks, fee, change } —
 * or { sweep: true } spends everything less the fee. Pure — tested.
 */
export function pick(utxos, amount, rate, { sweep = false, dust = 546n, extra = 0 } = {}) {
  const list = [...utxos].sort((a, b) => (BigInt(b.value) > BigInt(a.value) ? 1 : -1));
  const vs = (i, o) => vsizeOf(i, o) + extra;
  if (sweep) {
    const total = list.reduce((s, u) => s + BigInt(u.value), 0n);
    const fee = BigInt(Math.ceil(rate * vs(list.length, 1)));
    if (total - fee < dust) throw Object.assign(new Error('funds'), { code: 'funds' });
    return { picks: list, fee, change: 0n, amount: total - fee };
  }
  const picks = []; let sum = 0n;
  for (const u of list) {
    picks.push(u); sum += BigInt(u.value);
    const withChange = BigInt(Math.ceil(rate * vs(picks.length, 2)));
    if (sum >= amount + withChange) {
      const change = sum - amount - withChange;
      // A change too small to spend goes to the fee instead.
      if (change < dust) return { picks, fee: sum - amount, change: 0n, amount };
      return { picks, fee: withChange, change, amount };
    }
    const noChange = BigInt(Math.ceil(rate * vs(picks.length, 1)));
    if (sum >= amount + noChange && sum - amount - noChange < dust) return { picks, fee: sum - amount, change: 0n, amount };
  }
  throw Object.assign(new Error('funds'), { code: 'funds' });
}

/**
 * Build and sign. → { hex, id, fee, amount, vsize } — nothing is sent yet. The fee is checked against
 * the SIGNED size (a legacy or Taproot receiver is bigger than the estimate) and built again if short.
 */
export async function buildUtxo({ net, account, to, amount = 0n, rate, sweep = false, utxos = null, signers = null, o }) {
  // Round 116: coins on several addresses of the account — each signed with its own key
  // (`signers`: address → { privateKey, script }); change comes back to the wallet's address.
  const list = utxos || await json(net, `/address/${account.address}/utxo`, o);
  const signer = (u) => (u.address && signers?.[u.address]) || account;
  let extra = 0;
  for (let i = 0; ; i++) {
    const p = pick(list, amount, rate, { sweep, dust: UTXO[net].dust, extra });
    const tx = new btc.Transaction();
    for (const u of p.picks) tx.addInput({ txid: u.txid, index: u.vout, witnessUtxo: { script: signer(u).script, amount: BigInt(u.value) } });
    tx.addOutputAddress(to, p.amount, UTXO[net].network);
    if (p.change > 0n) tx.addOutputAddress(account.address, p.change, UTXO[net].network);
    p.picks.forEach((u, k) => tx.signIdx(signer(u).privateKey, k));
    tx.finalize();
    const need = BigInt(Math.ceil(rate * tx.vsize));
    if (p.fee >= need || i >= 3) return { hex: tx.hex, id: tx.id, fee: p.fee, amount: p.amount, vsize: tx.vsize };
    extra += tx.vsize - vsizeOf(p.picks.length, p.change > 0n ? 2 : 1) + 1;
  }
}
export async function sendUtxo(net, signedHex, o) { return (await esplora(net, '/tx', { ...o, body: signedHex })).trim(); }

export { hex };
