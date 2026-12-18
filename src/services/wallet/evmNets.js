/**
 * EVM NETWORKS (round 100): "in networks in wallet we should be able to add any network like it is
 * done in MetaMask, flexibly". Ethereum and BNB Smart Chain are built in (evm.NETWORKS); any other
 * EVM network is added with its name, node address, chain ID, coin symbol and (optional) explorer —
 * the same five things MetaMask asks. The chain ID is checked against the node itself (eth_chainId)
 * before it is saved: a node that answers for another chain is refused (a wrong chain ID would sign
 * transactions for another network). Kept on this device (AsyncStorage — nothing secret).
 *   chain id in the app: 'eth', 'bsc', or 'evm<chainId>' (e.g. 'evm137').
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NETWORKS } from './evm';

const KEY = 'vx.wallet.evmnets';
let custom = null;   // [{ id, chainId, name, symbol, rpc: [url], explorer }]
const subs = new Set();
export const onEvmNets = (f) => { subs.add(f); return () => subs.delete(f); };
const emit = () => subs.forEach(f => { try { f(); } catch { /* one */ } });

export async function loadEvmNets() {
  if (custom) return custom;
  try { custom = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]'); } catch { custom = []; }
  if (!Array.isArray(custom)) custom = [];
  return custom;
}
export const customNets = () => custom || [];
export const isEvmChain = (chain) => chain === 'eth' || chain === 'bsc' || /^evm\d+$/.test(String(chain || ''));

/** A network's facts: built in, or added. */
export function evmNet(chain) {
  if (NETWORKS[chain]) return { id: chain, ...NETWORKS[chain] };
  return (custom || []).find(n => n.id === chain) || null;
}

/** The form's fields, checked. → { ok, net?, error? } Pure — tested. */
export function checkNetForm({ name, rpc, chainId, symbol, explorer }, taken = []) {
  const id = Number(String(chainId || '').trim());
  if (!String(name || '').trim()) return { ok: false, error: 'name' };
  let u; try { u = new URL(String(rpc || '').trim()); } catch { return { ok: false, error: 'rpc' }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, error: 'rpc' };
  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, error: 'chainId' };
  if (id === 1 || id === 56 || taken.includes(id)) return { ok: false, error: 'exists' };
  const sym = String(symbol || '').trim().toUpperCase();
  if (!/^[A-Z0-9.]{1,10}$/.test(sym)) return { ok: false, error: 'symbol' };
  let ex = String(explorer || '').trim().replace(/\/+$/, '');
  if (ex) { try { const e = new URL(ex); if (e.protocol !== 'https:') return { ok: false, error: 'explorer' }; } catch { return { ok: false, error: 'explorer' }; } }
  return { ok: true, net: { id: `evm${id}`, chainId: id, name: String(name).trim().slice(0, 40), symbol: sym, decimals: 18, rpc: [u.toString().replace(/\/+$/, '')], explorer: ex || null, gecko: null } };
}

/** Add a network after asking its node for its chain ID. → { ok, net?, error? } */
export async function addEvmNet(form, fetcher = fetch) {
  await loadEvmNets();
  const c = checkNetForm(form, custom.map(n => n.chainId));
  if (!c.ok) return c;
  try {
    const res = await fetcher(c.net.rpc[0], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }) });
    const j = await res.json();
    const got = Number(BigInt(j?.result || '0x0'));
    if (got !== c.net.chainId) return { ok: false, error: 'mismatch', got };
  } catch { return { ok: false, error: 'unreachable' }; }
  custom = [...custom, c.net];
  await AsyncStorage.setItem(KEY, JSON.stringify(custom)).catch(() => {});
  emit();
  return { ok: true, net: c.net };
}
export async function removeEvmNet(id) {
  await loadEvmNets();
  custom = custom.filter(n => n.id !== id);
  await AsyncStorage.setItem(KEY, JSON.stringify(custom)).catch(() => {});
  emit();
}
