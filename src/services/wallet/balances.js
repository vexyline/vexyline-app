/**
 * Balances of the assets shown (round 99), each from its own network — one failing never stops the
 * others. → { [assetId]: { amount: BigInt, decimals } | { error } | { private: true } }
 * Monero (round 101): the balance the device's own scan found (xmr/wallet.js) — what is spendable now,
 * and what is still waiting for its 10 blocks. Wownero the same way (round 102; 4 blocks).
 */
import { solBalance, solTokens, setSolanaRelay } from './solana';
import { onlineConnections } from '../server/instances';
import { isUtxo, setUtxoRelay } from './utxo';
import { hdBalance } from './utxoHd';
import { evmBalance, tokenBalance } from './evm';
import { nodesOf, loadNodes } from './networks';
import { loadEvmNets } from './evmNets';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { chainBalance } from './xmr/wallet';

// Round 107: when no Solana endpoint answers the app, the host asks them (`chain.sol`).
setSolanaRelay(async (method, params) => {
  const conn = onlineConnections()[0];
  if (!conn) return null;
  return conn.request('chain.sol', { method, params }, { timeoutMs: 30000 });
});

// Round 107: Bitcoin / Litecoin's API through the host when the app cannot reach it (`chain.esplora`).
setUtxoRelay(async (net, path, body) => {
  const conn = onlineConnections()[0];
  if (!conn) return null;
  return conn.request('chain.esplora', { coin: net, path, ...(body != null ? { body } : {}) }, { timeoutMs: 30000 });
});

/**
 * onPart (round 122): each balance as it comes — one slow network no longer holds the others back
 * ("balances load really slow, half a minute to a minute"). The last ones known show at once
 * (knownBalances), then the fresh ones replace them.
 */
export async function balancesOf(assets, pub, onPart = null) {
  await Promise.all([loadNodes(), loadEvmNets(), loadKnown()]);
  const out = new Proxy({}, { set(o, k, v) { o[k] = v; if (v && !v.error && !v.scanning) remember(k, v); try { onPart?.({ [k]: v }); } catch { /* the screen is gone */ } return true; } });
  const solTok = assets.some(a => a.kind === 'spl') ? solTokens(pub.sol.address, assets.filter(a => a.kind === 'spl').map(a => a.address)).catch(e => ({ error: e })) : null;
  await Promise.all(assets.map(async (a) => {
    try {
      if (a.chain === 'xmr' || a.chain === 'wow') {
        // Round 102: Wownero too — each from the device's own scan.
        const d = a.chain === 'xmr' ? 12 : 11;
        const b = await chainBalance(a.chain);
        out[a.id] = b ? { amount: b.unlocked, decimals: d, total: b.total, waiting: b.waiting, synced: b.synced } : { scanning: true, decimals: d };
        return;
      }
      if (isUtxo(a.chain)) {
        // Round 116: every used address of the account (the checkout's from its xpub too).
        const b = await hdBalance(a.chain, pub[a.chain]);
        out[a.id] = { amount: b.amount, decimals: 8, pending: b.pending };
        return;
      }
      if (a.kind === 'coin' && a.chain === 'sol') { out[a.id] = { amount: await solBalance(pub.sol.address), decimals: 9 }; return; }
      if (a.kind === 'spl') {
        const t = await solTok;
        if (t?.error) throw t.error;
        out[a.id] = { amount: t[a.address]?.amount || 0n, decimals: t[a.address]?.decimals ?? a.decimals };
        return;
      }
      if (a.kind === 'coin') { out[a.id] = { amount: await evmBalance(nodesOf(a.chain), pub.evm.address), decimals: 18 }; return; }
      if (a.kind === 'erc20') { out[a.id] = { amount: await tokenBalance(nodesOf(a.chain), a.address, pub.evm.address), decimals: a.decimals }; return; }
    } catch (e) { out[a.id] = { error: String(e?.message || e) }; }
  }));
  return { ...out };
}

// ── the last balances known, on this device (round 122) ──
const KNOWN_KEY = 'vx.wallet.knownBalances';
let known = null;
const ser = (v) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? { $n: x.toString() } : x));
const de = (s) => JSON.parse(s, (k, x) => (x && typeof x === 'object' && typeof x.$n === 'string' ? BigInt(x.$n) : x));
/** Encode / decode a balance with its BigInts. Pure — tested. */
export const balanceCodec = { ser, de };
async function loadKnown() {
  if (known) return known;
  try { known = de((await AsyncStorage.getItem(KNOWN_KEY)) || '{}') || {}; } catch { known = {}; }
  return known;
}
let saveTimer = null;
function remember(id, v) {
  if (!known) return;
  known[id] = v;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { AsyncStorage.setItem(KNOWN_KEY, ser(known)).catch(() => {}); }, 500);
}
/** The last balances known for these assets: { [id]: balance } (marked `stale`). */
export async function knownBalances(ids) {
  const k = await loadKnown();
  const out = {};
  for (const id of ids || []) if (k[id]) out[id] = { ...k[id], stale: true };
  return out;
}
/** Forget them (the wallet removed from this device). */
export async function forgetBalances() { known = {}; await AsyncStorage.removeItem(KNOWN_KEY).catch(() => {}); }
