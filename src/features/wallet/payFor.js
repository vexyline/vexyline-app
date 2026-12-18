/**
 * Which of the wallet's coins pays a payment link (round 120 — the in-app checkout's "Pay with my
 * Vexyline wallet"): a parsed link (services/wallet/chains.readPayment) → the asset, from the coins
 * shown first, then every coin and token the wallet knows. Pure — tested.
 */
const EVM_CHAIN = { 1: 'eth', 56: 'bsc' };

export function assetForPayment(q, shown = [], known = []) {
  if (!q) return null;
  const match = (a) => {
    if (q.chain === 'sol') return q.token ? a.kind === 'spl' && a.address === q.token : a.id === 'sol';
    if (q.chain === 'evm') {
      const chain = EVM_CHAIN[q.chainId || 1];
      if (!chain || a.chain !== chain) return false;
      return q.token ? a.kind === 'erc20' && String(a.address).toLowerCase() === String(q.token).toLowerCase() : a.kind === 'coin';
    }
    return a.kind === 'coin' && a.chain === q.chain;
  };
  return shown.find(match) || known.find(match) || null;
}
