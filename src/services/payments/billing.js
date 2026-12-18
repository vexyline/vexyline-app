import { Platform } from 'react-native';
/**
 * Plans of a hosted service (Vexyline Cloud) — what it sells, what you have,
 * and buying one (round 60). Everything is the host's word: prices, limits,
 * your plan and when it ends.
 */
import { connectionOf } from '../server/instances';

const conn = (id) => { const c = connectionOf(id); if (!c) throw Object.assign(new Error('offline'), { code: 'offline' }); return c; };
import { usableProvider } from './providers';

/** → { hosted, plans: [{ plan, price, …limits }], current: { plan, until, source }, providers } */
export async function planOffers(instanceId) {
  return conn(instanceId).request('billing.offers', {});
}

/** "$7.99" from minor units. Pure — tested. */
export function priceText(minor, currency = 'USD') {
  if (!minor) return '';
  const v = minor / 100;
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v); }
  catch { return `${v.toFixed(2)} ${currency}`; }
}

/** What a year saves over twelve months, in whole percent (0 when none). Pure — tested. */
export const yearSaving = (price) => (price?.month && price?.year && price.year < price.month * 12
  ? Math.round((1 - price.year / (price.month * 12)) * 100) : 0);

/**
 * What a plan gives, as short lines for its card — from the host's own limits,
 * so the sheet never promises what the host does not enforce. Pure — tested.
 */
export function planFeatures(l, t) {
  const gb = (mb) => (mb >= 1024 ? `${Math.round(mb / 1024)} GB` : `${mb} MB`);
  const out = [];
  out.push(l.quotaMb ? t('plans.f.space', '{{n}} of space', { n: gb(l.quotaMb) }) : t('plans.f.spaceNoLimit', 'No space limit'));
  if (l.modelTiers?.length) {
    out.push(l.modelCreditsMonth
      ? t('plans.f.credits', '{{n}} Cloud credits a month for models', { n: Number(l.modelCreditsMonth).toLocaleString() })
      : t('plans.f.freeModelsAlways', 'Free Cloud models, with no daily limit'));
    if (l.modelTiers.includes('frontier')) out.push(t('plans.f.frontier', 'The strongest models'));
    else if (l.modelTiers.includes('advanced')) out.push(t('plans.f.advanced', 'Stronger models for documents and code'));
  }
  out.push(l.servers ? t('plans.f.servers', 'Own {{n}} server(s)', { n: l.servers }) : t('plans.f.serversNoLimit', 'Own any number of servers'));
  if (l.computeCpuPct) {
    // Round 78: one pool for cloud machines and hosted projects — as many of each as fit.
    out.push(t('plans.f.compute', 'Cloud compute: {{cpu}} cores, {{mem}} memory, {{disk}} disk — for as many machines and projects as you like', { cpu: +(l.computeCpuPct / 100).toFixed(2), mem: gb(l.computeMemMb), disk: gb(l.computeDiskMb) }));
  } else if (l.cloudEnv) out.push(t('plans.f.machine', 'A cloud machine for your assistants'));
  if (l.builds) out.push(t('plans.f.builds', 'Build apps and games in the cloud'));
  if (l.hosting) out.push(t('plans.f.hosting', 'Publish sites, apps and games for others'));
  out.push(l.shareForever ? t('plans.f.linksForever', 'Share links that never end')
    : t('plans.f.links', 'Share links up to {{n}} days', { n: l.shareMaxDays }));
  out.push(t('plans.f.file', 'Files up to {{n}}', { n: gb(l.maxFileMb) }));
  return out;
}

/**
 * Buy a plan: the store's sheet, then the host verifies what the store gave.
 * → { plan, until, source }. Throws { code: 'billing_unavailable' } when no way
 * to pay is usable here yet.
 */
/**
 * THE WEB APP BUYS ON THE WEBSITE (round 73): no app store in a browser — the purchase opens
 * vexyline.com's account page in a new tab, already signed in (a one-time link), on the chosen item.
 * The tab is opened at once (inside the tap, so the browser allows it), then sent to the page.
 * → { web: true }; the plan or credits arrive here when the payment is confirmed.
 */
export async function buyOnWeb(instanceId, item) {
  const tab = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  try {
    const r = await conn(instanceId).request('account.webLink', {});
    const u = new URL(r.url);
    u.searchParams.set('buy', item);
    if (tab) tab.location.href = u.toString(); else window.location.assign(u.toString());
    return { web: true };
  } catch (e) { tab?.close(); throw e; }
}

export async function buyPlan(instanceId, offers, planName, period) {
  if (Platform.OS === 'web') return buyOnWeb(instanceId, `${planName}_${period}`);
  const plan = (offers?.plans || []).find(p => p.plan === planName);
  const provider = await usableProvider(offers?.providers || []);
  const product = provider && plan?.price?.products?.[provider.id]?.[period];
  if (!provider || !product) throw Object.assign(new Error('billing_unavailable'), { code: 'billing_unavailable' });
  // The store is told which account buys, so the host can match the purchase to it.
  const { token } = await provider.buy(product, { accountId: offers?.account || null });
  return conn(instanceId).request('billing.purchase', { provider: provider.id, product, token });
}

/**
 * CLOUD CREDITS (round 67): model use counted by what it costs (1 credit = $0.001 of model cost).
 * → { month: { included, used, left, since }, bought, packs, providers, recent }
 */
export async function cloudCredits(instanceId) {
  return conn(instanceId).request('cloud.credits', {});
}

/** How full the month is, 0–1. Pure — tested. */
export const creditsUsedShare = (month) => (month?.included ? Math.min(1, Math.max(0, (month.used || 0) / month.included)) : 0);

/** Buy a credit pack: the store's sheet, then the host verifies and adds the credits. */
export async function buyCredits(instanceId, credits, packId, accountId) {
  if (Platform.OS === 'web') return buyOnWeb(instanceId, packId);
  const pack = (credits?.packs || []).find(p => p.id === packId);
  const provider = await usableProvider(credits?.providers || []);
  const product = provider && pack?.products?.[provider.id];
  if (!provider || !product) throw Object.assign(new Error('billing_unavailable'), { code: 'billing_unavailable' });
  const { token } = await provider.buy(product, { accountId: accountId || null, consumable: true });
  return conn(instanceId).request('credits.purchase', { provider: provider.id, product, token });
}
