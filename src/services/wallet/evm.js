/**
 * ETHEREUM and BNB SMART CHAIN — any EVM network (round 99: "Ethereum and BSC networks could be cool,
 * but be scalable about it"): ONE module, a network is a row in NETWORKS (chain id, symbol, RPC,
 * explorer). The account is the same on every EVM network (m/44'/60'/0'/0/0 — what MetaMask shows).
 *   address   keccak256(uncompressed public key)[12..32], EIP-55 mixed case
 *   transfer  a legacy transaction signed with EIP-155 replay protection (works on Ethereum and BSC)
 *   tokens    ERC-20 / BEP-20: balanceOf, decimals, transfer(to, amount)
 * Checked against EIP-155's own example and the well-known "abandon … about" address.
 */
import { timedFetch } from './utxo';
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';
import { bip32Key, PATHS } from './hd';

const hexOf = (b) => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = (h) => { const s = String(h).replace(/^0x/, ''); return new Uint8Array((s.length % 2 ? `0${s}` : s).match(/../g)?.map(x => parseInt(x, 16)) || []); };

export const NETWORKS = {
  eth: { chainId: 1, name: 'Ethereum', symbol: 'ETH', decimals: 18, rpc: ['https://ethereum-rpc.publicnode.com'], explorer: 'https://etherscan.io', gecko: 'ethereum' },
  bsc: { chainId: 56, name: 'BNB Smart Chain', symbol: 'BNB', decimals: 18, rpc: ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org'], explorer: 'https://bscscan.com', gecko: 'binancecoin' },
};

/** EIP-55 checksum casing. */
export function checksum(addr) {
  const a = String(addr).toLowerCase().replace(/^0x/, '');
  const h = hexOf(keccak_256(new TextEncoder().encode(a)));
  return `0x${[...a].map((ch, i) => (parseInt(h[i], 16) >= 8 ? ch.toUpperCase() : ch)).join('')}`;
}
export const addressOfKey = (priv) => checksum(hexOf(keccak_256(secp256k1.getPublicKey(priv, false).slice(1)).slice(12)));
export function evmAccount(seed, index = 0) {
  const secret = bip32Key(seed, PATHS.eth(index));
  return { secret, address: addressOfKey(secret) };
}
/** A 0x address with 40 hex digits; a mixed-case one must carry the right checksum. */
export function checkEvmAddress(a) {
  const s = String(a || '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(s)) return false;
  const body = s.slice(2);
  if (body === body.toLowerCase() || body === body.toUpperCase()) return true;
  return checksum(s) === s;
}

// ── RLP ───────────────────────────────────────────────────────────────────
const big = (n) => { let x = BigInt(n); const out = []; while (x > 0n) { out.unshift(Number(x & 255n)); x >>= 8n; } return new Uint8Array(out); };
function rlpLen(len, offset) {
  if (len < 56) return new Uint8Array([offset + len]);
  const l = big(len);
  return new Uint8Array([offset + 55 + l.length, ...l]);
}
export function rlp(item) {
  if (Array.isArray(item)) {
    const body = item.map(rlp);
    const total = body.reduce((n, b) => n + b.length, 0);
    const out = new Uint8Array(rlpLen(total, 0xc0).length + total);
    const head = rlpLen(total, 0xc0);
    out.set(head, 0);
    let at = head.length;
    for (const b of body) { out.set(b, at); at += b.length; }
    return out;
  }
  const b = item instanceof Uint8Array ? item : typeof item === 'string' ? unhex(item) : big(item);
  if (b.length === 1 && b[0] < 0x80) return b;
  return new Uint8Array([...rlpLen(b.length, 0x80), ...b]);
}

/** A legacy transaction, signed with EIP-155. → '0x…' raw transaction. Pure — tested. */
export function signLegacy({ nonce, gasPrice, gasLimit, to, value = 0n, data = '0x', chainId }, secret) {
  const fields = [BigInt(nonce), BigInt(gasPrice), BigInt(gasLimit), unhex(to), BigInt(value), unhex(data)];
  const hash = keccak_256(rlp([...fields, BigInt(chainId), 0n, 0n]));
  const sig = secp256k1.sign(hash, secret);
  const v = BigInt(chainId) * 2n + 35n + BigInt(sig.recovery);
  return { raw: `0x${hexOf(rlp([...fields, v, sig.r, sig.s]))}`, hash: `0x${hexOf(hash)}` };
}

/** ERC-20 transfer(to, amount) call data. */
export const erc20Transfer = (to, amount) => `0xa9059cbb${String(to).toLowerCase().replace(/^0x/, '').padStart(64, '0')}${BigInt(amount).toString(16).padStart(64, '0')}`;

/** "1.5" with 18 decimals → 1500000000000000000n (never rounded; null when not a number). */
export function toUnits(v, decimals) {
  const m = String(v || '').trim().match(/^(\d+)(?:[.,](\d*))?$/);
  if (!m) return null;
  const frac = m[2] || '';
  if (frac.length > decimals) return null;
  return BigInt(m[1]) * 10n ** BigInt(decimals) + BigInt((frac.padEnd(decimals, '0')) || '0');
}
export function fromUnits(n, decimals) {
  const x = BigInt(n || 0);
  const d = 10n ** BigInt(decimals);
  const frac = (x % d).toString().padStart(decimals, '0').replace(/0+$/, '');
  return frac ? `${x / d}.${frac}` : `${x / d}`;
}

// ── RPC ───────────────────────────────────────────────────────────────────
async function call(urls, method, params) {
  let last = null;
  for (const url of urls) {
    try {
      const res = await timedFetch(globalThis.fetch, url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });   // round 122: gives up after 7 s
      if (!res.ok) { last = new Error(`rpc_http_${res.status}`); continue; }
      const j = await res.json();
      if (j.error) throw Object.assign(new Error(j.error.message || 'rpc_error'), { code: j.error.code, final: true });
      return j.result;
    } catch (e) { if (e.final) throw e; last = e; }
  }
  throw last || new Error('rpc_unreachable');
}
export const evmBalance = async (urls, address) => BigInt(await call(urls, 'eth_getBalance', [address, 'latest']));
export async function tokenBalance(urls, token, address) {
  const r = await call(urls, 'eth_call', [{ to: token, data: `0x70a08231${address.toLowerCase().replace(/^0x/, '').padStart(64, '0')}` }, 'latest']);
  return BigInt(r && r !== '0x' ? r : 0);
}
export async function tokenDecimals(urls, token) {
  const r = await call(urls, 'eth_call', [{ to: token, data: '0x313ce567' }, 'latest']);
  return Number(BigInt(r && r !== '0x' ? r : 18));
}
export const evmHeight = async (urls) => Number(BigInt(await call(urls, 'eth_blockNumber', [])));

/**
 * Fees (round 100: "fees adjusting — safely"): the node's gas price is the base; Slow pays it, Normal
 * 10 % more, Fast 35 % more — never more than that, and the review shows each in the network's coin
 * before anything is signed. The gas limit is the node's estimate + 20 %.
 */
export const SPEEDS = { slow: 100n, normal: 110n, fast: 135n };
export async function evmQuote(urls, account, { to, amount, token = null }) {
  const tx = token
    ? { to: token, value: 0n, data: erc20Transfer(to, amount) }
    : { to, value: BigInt(amount), data: '0x' };
  const [nonce, gasPrice, est] = await Promise.all([
    call(urls, 'eth_getTransactionCount', [account.address, 'pending']),
    call(urls, 'eth_gasPrice', []),
    call(urls, 'eth_estimateGas', [{ from: account.address, to: tx.to, value: `0x${tx.value.toString(16)}`, data: tx.data }]),
  ]);
  const gasLimit = (BigInt(est) * 12n) / 10n;
  const base = BigInt(gasPrice);
  const fees = Object.fromEntries(Object.entries(SPEEDS).map(([k, p]) => [k, ((base * p) / 100n) * gasLimit]));
  return { tx, nonce: BigInt(nonce), gasPrice: base, gasLimit, fees };
}
/** Sign and send a quote at a speed. → the transaction hash. */
export async function evmSendQuote(urls, chainId, account, q, speed = 'normal') {
  const gasPrice = (q.gasPrice * (SPEEDS[speed] || SPEEDS.normal)) / 100n;
  const { raw } = signLegacy({ nonce: q.nonce, gasPrice, gasLimit: q.gasLimit, chainId, ...q.tx }, account.secret);
  return call(urls, 'eth_sendRawTransaction', [raw]);
}
/** Send the network's coin (token null) or a token at Normal speed. → the transaction hash. */
export async function evmSend(urls, chainId, account, args) {
  return evmSendQuote(urls, chainId, account, await evmQuote(urls, account, args), 'normal');
}
/** The fee of a plain transfer now (21000 × gas price). */
export const evmFee = async (urls, gas = 21000n) => BigInt(await call(urls, 'eth_gasPrice', [])) * BigInt(gas);
/** A node's error → what to tell the person. Pure — tested. */
export function friendlyEvmError(e) {
  const m = String(e?.message || e || '').toLowerCase();
  if (/insufficient funds/.test(m)) return 'fee';            // not enough of the network's coin for gas
  if (/exceeds balance|transfer amount exceeds|insufficient balance/.test(m)) return 'balance';
  if (/nonce too low|already known|replacement/.test(m)) return 'pending';
  if (/rpc_unreachable|rpc_http|failed to fetch|network/.test(m)) return 'network';
  return null;
}
/** Recent logs (activity of tokens): Transfer events from / to an address, in a block range. */
export async function transferLogs(urls, token, address, fromBlock, toBlock) {
  const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
  const me = `0x${address.toLowerCase().replace(/^0x/, '').padStart(64, '0')}`;
  const range = { fromBlock: `0x${fromBlock.toString(16)}`, toBlock: `0x${toBlock.toString(16)}`, address: token };
  const [out, inn] = await Promise.all([
    call(urls, 'eth_getLogs', [{ ...range, topics: [T, me] }]),
    call(urls, 'eth_getLogs', [{ ...range, topics: [T, null, me] }]),
  ]);
  return [...(out || []), ...(inn || [])];
}
export const blockTime = async (urls, n) => Number(BigInt((await call(urls, 'eth_getBlockByNumber', [`0x${Number(n).toString(16)}`, false]))?.timestamp || 0)) * 1000;
export const evmReceipt = (urls, hash) => call(urls, 'eth_getTransactionReceipt', [hash]);
export const evmTx = (urls, hash) => call(urls, 'eth_getTransactionByHash', [hash]);
