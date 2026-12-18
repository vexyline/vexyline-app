/**
 * WAYS TO PAY (round 60) — one small interface, so a new one (a web checkout,
 * a token) is a new entry here and nothing else in the app changes:
 *
 *   { id, label(t), available(): Promise<boolean>,
 *     buy(productId, { accountId }): Promise<{ token }> }   // what the store hands back
 *                                                          // (Play: accountId → obfuscatedAccountId)
 *
 * The phone never decides a plan: `buy` returns the store's proof and the
 * HOST verifies it with the store (services/payments/billing.purchase).
 *
 * google_play: Play Billing. It needs the billing library in the build and the
 * products in Play Console; until both are there `available()` is false and
 * the plans sheet says purchases are not open yet — it never pretends.
 */
const registry = new Map();

export function registerPaymentProvider(p) { if (p?.id) registry.set(p.id, p); }
export const paymentProvider = (id) => registry.get(id) || null;

registerPaymentProvider({
  id: 'google_play',
  label: (t) => t('plans.pay.googlePlay', 'Google Play'),
  async available() { return false; },                          // the billing library is not in this build yet
  async buy() { throw Object.assign(new Error('billing_unavailable'), { code: 'billing_unavailable' }); },
});

/** The first way to pay that both this host verifies and this build can use — or null. */
export async function usableProvider(hostProviders = []) {
  for (const id of hostProviders) {
    const p = registry.get(id);
    try { if (p && await p.available()) return p; } catch { /* not this one */ }
  }
  return null;
}
