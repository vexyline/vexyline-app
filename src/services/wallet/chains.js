/**
 * The wallets the app shows (round 98), one entry per chain — the "plug-in" list: a new chain is one
 * more entry here and one module like solana.js / cryptonote.js; rooms and the rest never change.
 *   balance / send — what this app can already do for it
 *   rooms          — a fresh address per room (Monero, Wownero subaddresses)
 *   seed25         — a 25-word seed to open it in that chain's own wallets
 */
import { checkSolAddress, fromLamports } from './solana';
import { checkAddress } from './cryptonote';
import { checkEvmAddress } from './evm';
import { evmNet, isEvmChain } from './evmNets';
import { checkUtxoAddress, isUtxo } from './utxo';

export const CHAINS = [
  { id: 'sol', name: 'Solana', ticker: 'SOL', balance: true, send: true, rooms: false, seed25: false, explorer: (tx) => `https://solscan.io/tx/${tx}`, uri: 'solana', elsewhere: 'Phantom, Solflare, Backpack' },
  { id: 'xmr', name: 'Monero', ticker: 'XMR', balance: true, send: true, scan: true, rooms: true, seed25: true, explorer: (tx) => `https://xmrchain.net/tx/${tx}`, uri: 'monero', elsewhere: 'Cake Wallet (BIP39), Feather, Monero GUI' },
  { id: 'wow', name: 'Wownero', ticker: 'WOW', balance: true, send: true, scan: true, rooms: true, seed25: true, explorer: (tx) => `https://explore.wowne.ro/search?value=${tx}`, uri: 'wownero', elsewhere: 'Wownero wallet, Cake Wallet' },
  // Round 99: EVM networks — one module (evm.js), the same address on each.
  { id: 'eth', name: 'Ethereum', ticker: 'ETH', balance: true, send: true, rooms: false, seed25: false, explorer: (tx) => `https://etherscan.io/tx/${tx}`, uri: 'ethereum', elsewhere: 'MetaMask, Rabby, Trust' },
  { id: 'bsc', name: 'BNB Smart Chain', ticker: 'BNB', balance: true, send: true, rooms: false, seed25: false, explorer: (tx) => `https://bscscan.com/tx/${tx}`, uri: 'ethereum', elsewhere: 'MetaMask, Trust' },
  // Round 107: native SegWit (BIP84) — utxo.js.
  { id: 'btc', name: 'Bitcoin', ticker: 'BTC', balance: true, send: true, rooms: false, seed25: false, explorer: (tx) => `https://mempool.space/tx/${tx}`, uri: 'bitcoin', elsewhere: 'BlueWallet, Sparrow, Electrum' },
  { id: 'ltc', name: 'Litecoin', ticker: 'LTC', balance: true, send: true, rooms: false, seed25: false, explorer: (tx) => `https://litecoinspace.org/tx/${tx}`, uri: 'litecoin', elsewhere: 'Electrum-LTC, Trust, Exodus' },
];
// Round 100: any EVM network you add (evmNets.js) is a chain too — its facts from its entry.
export const isEvm = (chain) => isEvmChain(chain);
export function chainOf(id) {
  const c = CHAINS.find(x => x.id === id);
  if (c) return c;
  const n = isEvmChain(id) ? evmNet(id) : null;
  return n ? { id, name: n.name, ticker: n.symbol, balance: true, send: true, rooms: false, seed25: false, uri: 'ethereum', elsewhere: 'MetaMask, Rabby',
    explorer: n.explorer ? (tx) => `${n.explorer}/tx/${tx}` : null } : null;
}
/** The address's page in the network's explorer (null when it has none). */
export function explorerAddress(chain, address) {
  if (chain === 'sol') return `https://solscan.io/account/${address}`;
  if (chain === 'btc') return `https://mempool.space/address/${address}`;
  if (chain === 'ltc') return `https://litecoinspace.org/address/${address}`;
  const n = isEvmChain(chain) ? evmNet(chain) : null;
  return n?.explorer ? `${n.explorer}/address/${address}` : null;
}

/** An address for that chain? Pure — tested. */
export function addressOk(chain, a) {
  if (chain === 'sol') return checkSolAddress(a);
  if (isEvmChain(chain)) return checkEvmAddress(a);
  if (isUtxo(chain)) return checkUtxoAddress(chain, a);
  const r = checkAddress(a);
  return !!r && r.net === chain;
}

/**
 * Something scanned or pasted → { chain, address, amount? } (null when it is not an address):
 * "solana:ADDR?amount=1.5", "monero:ADDR?tx_amount=0.1", "wownero:ADDR", or a bare address.
 */
export function readPayment(text) {
  const raw = String(text || '').trim();
  // EIP-681 token transfer (round 99 — what our own checkout's Ethereum / BNB QR holds):
  // ethereum:<token>@<chainId>/transfer?address=<to>&uint256=<amount in units>
  const e = raw.match(/^ethereum:(0x[0-9a-fA-F]{40})(?:@(\d+))?\/transfer\?(.*)$/i);
  if (e) {
    const q2 = new URLSearchParams(e[3]);
    const to = q2.get('address') || '';
    const units = q2.get('uint256');
    return checkEvmAddress(to) ? { chain: 'evm', address: to, amount: null, token: e[1], chainId: Number(e[2] || 1), units: units && /^\d+$/.test(units) ? units : null } : null;
  }
  const m = raw.match(/^(solana|monero|wownero|ethereum|bitcoin|litecoin):([^?\s@]+)(?:@\d+)?(?:\?(.*))?$/i);
  const addr = m ? m[2] : raw;
  const q = new URLSearchParams(m?.[3] || '');
  const amount = q.get('amount') || q.get('tx_amount') || null;
  const want = m ? { solana: 'sol', monero: 'xmr', wownero: 'wow', ethereum: 'evm', bitcoin: 'btc', litecoin: 'ltc' }[m[1].toLowerCase()] : null;
  if ((want === 'evm' || !m) && checkEvmAddress(addr)) {
    const id = raw.match(/^ethereum:[^@?]+@(\d+)/i)?.[1];
    return { chain: 'evm', address: addr, amount: null, ...(id ? { chainId: Number(id) } : {}) };
  }
  for (const c of ['sol', 'xmr', 'wow', 'btc', 'ltc']) {
    if (want && want !== c) continue;
    if (!addressOk(c, addr)) continue;
    const out = { chain: c, address: addr, amount: amount && /^\d+([.,]\d+)?$/.test(amount) ? amount.replace(',', '.') : null };
    // Solana Pay (round 99): a token (spl-token=<mint>) and reference keys (they find the payment).
    if (c === 'sol') {
      const tok = q.get('spl-token');
      if (tok && checkSolAddress(tok)) out.token = tok;
      const refs = q.getAll('reference').filter(r => checkSolAddress(r));
      if (refs.length) out.refs = refs;
    }
    return out;
  }
  return null;
}

/** The address as a payment link (what the QR code holds). */
export const paymentUri = (chain, address, amount = null) => {
  if (isEvmChain(chain)) { const id = evmNet(chain)?.chainId || 1; return `ethereum:${address}${id !== 1 ? `@${id}` : ''}`; }   // EIP-681
  const scheme = chainOf(chain)?.uri || chain;
  return amount ? `${scheme}:${address}?${chain === 'sol' || isUtxo(chain) ? 'amount' : 'tx_amount'}=${amount}` : `${scheme}:${address}`;
};

export const shortAddress = (a, n = 6) => (a && a.length > n * 2 + 1 ? `${a.slice(0, n)}…${a.slice(-n)}` : a || '');
export const solAmount = (lamports) => fromLamports(lamports);

/** The address an asset is received at (a token: its network's address). Pure — tested. */
export function addressOf(asset, pub) {
  if (!asset || !pub) return null;
  if (asset.chain === 'sol') return pub.sol?.address || null;
  if (isEvm(asset.chain)) return pub.evm?.address || null;
  return pub[asset.chain]?.address || null;
}
