/**
 * NODES (round 99): "just connect to some default node, but there should be a possibility to add your
 * own". Each network has defaults; your own address goes first when you add one (Wallet → More →
 * Networks). Kept on this device (AsyncStorage — addresses, nothing secret).
 *   Solana     JSON-RPC (PublicNode answers browsers; the Foundation's endpoint refuses them)
 *   Ethereum   JSON-RPC            BNB Smart Chain  JSON-RPC
 *   Monero     a monerod node — Cake Wallet's own by default (xmr-node.cakewallet.com:18081)
 *   Wownero    a wownerod node — node.wownero.org:443 (the Wownero project's, HTTPS; round 100)
 * Monero / Wownero nodes are used for their height today (scanning for the balance comes next); a
 * node sees your IP address and when you ask it something — your own node sees only you.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_RPCS as SOL_RPCS, setSolanaRpc, solHeight } from './solana';
import { NETWORKS as EVM, evmHeight } from './evm';
import { evmNet, isEvmChain } from './evmNets';

const KEY = 'vx.wallet.nodes';
export const DEFAULT_NODES = {
  sol: SOL_RPCS,
  eth: EVM.eth.rpc,
  bsc: EVM.bsc.rpc,
  xmr: ['https://xmr-node.cakewallet.com:18081'],
  // Round 100: node.wowne.ro did not answer — the Wownero project's own node, over HTTPS.
  wow: ['https://node.wownero.org:443'],
};

let mine = null;   // { chain: [urls] } — your own, first
const subs = new Set();
export const onNodes = (f) => { subs.add(f); return () => subs.delete(f); };

export async function loadNodes() {
  if (mine) return mine;
  try { mine = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') || {}; } catch { mine = {}; }
  setSolanaRpc([...(mine.sol || []), ...SOL_RPCS]);
  return mine;
}
/** Your node(s) then the defaults. */
export const nodesOf = (chain) => [...((mine && mine[chain]) || []), ...(DEFAULT_NODES[chain] || evmNet(chain)?.rpc || [])];
export const myNodes = (chain) => (mine && mine[chain]) || [];

/** A node address: https:// or http://, a host, maybe a port and a path. Pure — tested. */
export function nodeUrlOk(u) {
  try {
    const x = new URL(String(u || '').trim());
    return (x.protocol === 'https:' || x.protocol === 'http:') && !!x.hostname;
  } catch { return false; }
}
export async function setMyNode(chain, url) {
  await loadNodes();
  const list = url ? [String(url).trim().replace(/\/+$/, '')] : [];
  mine = { ...mine, [chain]: list };
  await AsyncStorage.setItem(KEY, JSON.stringify(mine)).catch(() => {});
  if (chain === 'sol') setSolanaRpc([...list, ...SOL_RPCS]);
  subs.forEach(f => { try { f(); } catch { /* one */ } });
}

async function moneroHeight(url) {
  const res = await fetch(`${String(url).replace(/\/+$/, '')}/json_rpc`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: '0', method: 'get_info' }) });
  if (!res.ok) throw new Error(`node_http_${res.status}`);
  const j = await res.json();
  if (!j?.result?.height) throw new Error('node_answer');
  return Number(j.result.height);
}

/**
 * Round 101 — activity of ETH / BNB themselves (a coin received leaves no event a node can list):
 * an explorer's index. Ethereum: Blockscout's public API (no key). Any network: an
 * Etherscan-compatible API address you paste, with your key in it — e.g.
 *   https://api.etherscan.io/v2/api?chainid=56&apikey=YOURKEY   (BNB needs a paid Etherscan plan)
 * Kept on this device; it is sent only to that address.
 */
const API_KEY = 'vx.wallet.explorerapi';
let apis = null;
export async function loadExplorerApis() {
  if (apis) return apis;
  try { apis = JSON.parse((await AsyncStorage.getItem(API_KEY)) || '{}') || {}; } catch { apis = {}; }
  return apis;
}
export const explorerApiOf = (chain) => (apis && apis[chain]) || null;
/** An Etherscan-compatible address: https, with its key in it (or none, for an open API). Pure — tested. */
export function explorerApiOk(u) {
  try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' && !!x.hostname; } catch { return false; }
}
export async function setExplorerApi(chain, url) {
  await loadExplorerApis();
  apis = { ...apis, [chain]: url ? String(url).trim() : null };
  await AsyncStorage.setItem(API_KEY, JSON.stringify(apis)).catch(() => {});
}

/** Is the network reachable? → { ok, height?, node?, error? } — tries your node, then the defaults. */
export async function checkNetwork(chain, { defaultsOnly = false } = {}) {
  await loadNodes();
  const list = defaultsOnly ? (DEFAULT_NODES[chain] || evmNet(chain)?.rpc || []) : nodesOf(chain);
  let last = null;
  for (const url of list) {
    try {
      const height = chain === 'sol' ? await solHeight()
        : isEvmChain(chain) ? await evmHeight([url])
          : await moneroHeight(url);
      return { ok: true, height, node: chain === 'sol' ? list[0] : url };
    } catch (e) { last = e; if (chain === 'sol') break; }
  }
  return { ok: false, error: String(last?.message || last || 'unreachable') };
}
