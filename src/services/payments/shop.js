/**
 * PAYING IN THE APP (round 120 — "Payments work on the website now, but we also want it in client").
 * The same checkout as vexyline.com/account, over the Cloud's own routes (server/…/shop.rs):
 *
 *   GET  /v1/shop                        what is sold, the ways to pay, the coins taken (`crypto`)
 *   GET  /v1/shop/quote?item&provider    exactly what will be charged
 *   POST /v1/shop/orders                 an order → Flow's page (payUrl) or the crypto invoice
 *   GET  /v1/shop/orders/{id}            its state (the Cloud looks at the networks itself)
 *   POST /v1/shop/orders/{id}/cancel     cancel (a payment already sent still pays it)
 *
 * Crypto goes straight to Vexyline's addresses — the Vexyline wallet in this app can pay the invoice
 * itself (Wallet → Send, filled in). Card payments (Flow) open Flow's page in the browser; the order
 * here turns paid when Flow confirms.
 *
 * App stores: Apple and Google allow digital goods inside a store-installed app only through their
 * own billing. A store build (EXPO_PUBLIC_STORE_BUILD=1, eas.json "production") therefore shows no
 * checkout on iPhone or Android — the web app, the desktop app and the APK from vexyline.com do.
 */
import { Platform } from 'react-native';
import { call } from '../server/api';
import { accessToken, instanceUrl } from '../server/instances';

/** May this build show the checkout? Pure — tested. */
export function checkoutAllowed(os = Platform.OS, storeBuild = process.env.EXPO_PUBLIC_STORE_BUILD) {
  if (os === 'web') return true;            // the web app and the desktop app
  return storeBuild !== '1' && storeBuild !== 'true';
}

async function req(instanceId, path, opts = {}) {
  const base = instanceUrl(instanceId);
  if (!base) throw Object.assign(new Error('not_signed_in'), { code: 'not_signed_in' });
  const token = opts.auth === false ? null : await accessToken(instanceId);
  return call(base, path, { ...opts, token, timeoutMs: 30000 });
}

export const shopCatalog = (instanceId) => req(instanceId, '/v1/shop', { auth: false });
export const shopQuote = (instanceId, item, provider) => req(instanceId, `/v1/shop/quote?item=${encodeURIComponent(item)}&provider=${encodeURIComponent(provider)}`);
export const shopBuy = (instanceId, body) => req(instanceId, '/v1/shop/orders', { method: 'POST', body });
export const shopOrder = (instanceId, id) => req(instanceId, `/v1/shop/orders/${encodeURIComponent(id)}`);
export const shopCancel = (instanceId, id) => req(instanceId, `/v1/shop/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: {} });

/** Does this Cloud sell here? → the ways to pay usable in this build ([] = none). Pure — tested. */
export function usableProviders(catalog, allowed = checkoutAllowed()) {
  if (!allowed || !catalog?.open) return [];
  return (catalog.providers || []).filter(p => p === 'crypto' || p === 'flow');
}

export const NET_NAME = { sol: 'Solana', eth: 'Ethereum', bsc: 'BNB Smart Chain', xmr: 'Monero', wow: 'Wownero', btc: 'Bitcoin', ltc: 'Litecoin' };

/** "USDC · USDT · Bitcoin · Litecoin · Monero" from the networks the Cloud takes. Pure — tested. */
export function cryptoCoins(nets = []) {
  const out = [];
  if (nets.some(n => n === 'sol' || n === 'eth' || n === 'bsc')) out.push('USDC', 'USDT');
  if (nets.includes('btc')) out.push('Bitcoin');
  if (nets.includes('ltc')) out.push('Litecoin');
  if (nets.includes('xmr')) out.push('Monero');
  if (nets.includes('wow')) out.push('Wownero');
  return out;
}

/** An invoice's options as coin → its networks (indexes into options). Pure — tested. */
export function byCoin(options = []) {
  const coins = [...new Set(options.map(o => o.token))];
  return coins.map(token => ({ token, picks: options.map((o, i) => (o.token === token ? i : -1)).filter(i => i >= 0) }));
}

/** mm:ss left on an invoice (0 when over). Pure — tested. */
export function timeLeft(expires, now = Date.now()) {
  const left = Math.max(0, Date.parse(expires || '') - now) || 0;
  return { left, text: `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}` };
}

// The invoice still open in this app run, per Cloud — reopening Plans comes back to it.
const open = new Map();
export const rememberOrder = (instanceId, order) => { if (order) open.set(instanceId, order); else open.delete(instanceId); };
export const openOrder = (instanceId) => open.get(instanceId) || null;
