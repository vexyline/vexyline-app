/**
 * WHAT THE WALLET SHOWS (round 99): "on + we could add tokens or coins from already established
 * networks, and also add your own … like USDT or USDC on the Solana network".
 *
 * An asset = a network's own coin, or a token on a network:
 *   { id, chain, kind: 'coin' | 'spl' | 'erc20', symbol, name, decimals, address?, gecko? }
 * The coins of Solana, Monero and Wownero are there from the start; Ethereum, BNB Smart Chain and
 * tokens are added with +. Well-known tokens are offered (their contract addresses as their issuers
 * publish them); any other token by its address — its decimals are read from the chain, never typed.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { customNets, evmNet } from './evmNets';

const KEY = 'vx.wallet.assets';

export const COINS = [
  { id: 'sol', chain: 'sol', kind: 'coin', symbol: 'SOL', name: 'Solana', decimals: 9, gecko: 'solana' },
  { id: 'xmr', chain: 'xmr', kind: 'coin', symbol: 'XMR', name: 'Monero', decimals: 12, gecko: 'monero' },
  { id: 'wow', chain: 'wow', kind: 'coin', symbol: 'WOW', name: 'Wownero', decimals: 11, gecko: 'wownero' },
  { id: 'eth', chain: 'eth', kind: 'coin', symbol: 'ETH', name: 'Ethereum', decimals: 18, gecko: 'ethereum' },
  { id: 'bsc', chain: 'bsc', kind: 'coin', symbol: 'BNB', name: 'BNB Smart Chain', decimals: 18, gecko: 'binancecoin' },
  // Round 107: "We also need to add bitcoin and Litecoin".
  { id: 'btc', chain: 'btc', kind: 'coin', symbol: 'BTC', name: 'Bitcoin', decimals: 8, gecko: 'bitcoin' },
  { id: 'ltc', chain: 'ltc', kind: 'coin', symbol: 'LTC', name: 'Litecoin', decimals: 8, gecko: 'litecoin' },
];
// Round 112: "Display ethereum as default as well after bitcoin" — shown in this order.
export const START = ['sol', 'xmr', 'wow', 'btc', 'eth', 'ltc'];

/** Tokens offered on +. */
export const KNOWN_TOKENS = [
  { id: 'sol:usdc', chain: 'sol', kind: 'spl', symbol: 'USDC', name: 'USD Coin', decimals: 6, address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', gecko: 'usd-coin' },
  { id: 'sol:usdt', chain: 'sol', kind: 'spl', symbol: 'USDT', name: 'Tether USD', decimals: 6, address: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', gecko: 'tether' },
  { id: 'eth:usdc', chain: 'eth', kind: 'erc20', symbol: 'USDC', name: 'USD Coin', decimals: 6, address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', gecko: 'usd-coin' },
  { id: 'eth:usdt', chain: 'eth', kind: 'erc20', symbol: 'USDT', name: 'Tether USD', decimals: 6, address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', gecko: 'tether' },
  { id: 'bsc:usdt', chain: 'bsc', kind: 'erc20', symbol: 'USDT', name: 'Tether USD', decimals: 18, address: '0x55d398326f99059fF775485246999027B3197955', gecko: 'tether' },
  { id: 'bsc:usdc', chain: 'bsc', kind: 'erc20', symbol: 'USDC', name: 'USD Coin', decimals: 18, address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', gecko: 'usd-coin' },
];
export const NETWORK_NAME = { sol: 'Solana', xmr: 'Monero', wow: 'Wownero', eth: 'Ethereum', bsc: 'BNB Smart Chain', btc: 'Bitcoin', ltc: 'Litecoin' };
/** A network's name — built in, or one you added (round 100). */
export const netName = (chain) => NETWORK_NAME[chain] || evmNet(chain)?.name || chain;
/** The coins of the networks you added (round 100). */
export const customCoins = () => customNets().map(n => ({ id: n.id, chain: n.id, kind: 'coin', symbol: n.symbol, name: n.name, decimals: 18, gecko: null, custom: true }));
/** Everything + can offer. */
export const offerable = () => [...COINS, ...customCoins(), ...KNOWN_TOKENS];

let added = null;   // [asset] beyond the starting coins
const subs = new Set();
export const onAssets = (f) => { subs.add(f); return () => subs.delete(f); };

export async function loadAssets() {
  if (added) return added;
  try { added = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]'); } catch { added = []; }
  if (!Array.isArray(added)) added = [];
  return added;
}
/** The assets shown, in order: the starting coins, then what was added. Pure given the list. */
export function shown(list = added || []) {
  const out = START.map(id => COINS.find(c => c.id === id)).filter(Boolean);
  for (const a of list) if (!out.some(x => x.id === a.id)) out.push(a);
  return out;
}
export async function addAsset(a) {
  await loadAssets();
  if (shown().some(x => x.id === a.id)) return false;
  added = [...added, a];
  await AsyncStorage.setItem(KEY, JSON.stringify(added)).catch(() => {});
  subs.forEach(f => { try { f(); } catch { /* one */ } });
  return true;
}
export async function removeAsset(id) {
  await loadAssets();
  added = added.filter(a => a.id !== id);
  await AsyncStorage.setItem(KEY, JSON.stringify(added)).catch(() => {});
  subs.forEach(f => { try { f(); } catch { /* one */ } });
}
/** A custom token's asset (decimals read from the chain by the caller). */
export const customToken = ({ chain, address, symbol, decimals }) => ({
  id: `${chain}:${String(address).toLowerCase()}`, chain, kind: chain === 'sol' ? 'spl' : 'erc20',
  symbol: String(symbol || 'TOKEN').toUpperCase().slice(0, 10), name: String(symbol || 'Token'), decimals, address, custom: true,
});
/** Search the assets shown and the ones that can be added. Pure — tested. */
export function searchAssets(q, list = shown()) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return list;
  return list.filter(a => [a.symbol, a.name, netName(a.chain)].some(x => String(x || '').toLowerCase().includes(s)));
}
