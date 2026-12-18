/**
 * PLANS (round 60) — everything in one bottom sheet, with its own small
 * navigation: the plans of a hosted service side by side (yours marked), then
 * one plan's page (what it gives, month / year, the button). The words and
 * numbers are the HOST's: its limits, its prices, your plan and when it ends.
 *
 * Buying goes through services/payments (the store's sheet, then the host
 * verifies). When no way to pay is usable in this build yet, the button says
 * so — it never pretends a purchase happened.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import Skeleton from '../ui/Skeleton';
import { SheetScroll } from '../sheets/EntitySheetKit';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { planOffers, planFeatures, priceText, yearSaving, buyPlan, cloudCredits, buyCredits, creditsUsedShare } from '../../services/payments/billing';
import { usableProvider } from '../../services/payments/providers';
import { shopCatalog, usableProviders, openOrder } from '../../services/payments/shop';
import CheckoutPage from './CheckoutPage';

const ICON = { free: 'feather', plus: 'zap', pro: 'award' };
const NAME = (t, p) => ({ free: t('plans.name.free', 'Free'), plus: t('plans.name.plus', 'Plus'), pro: t('plans.name.pro', 'Pro') }[p] || p);

export default function PlansSheet({ visible, instanceId, onClose }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const [offers, setOffers] = useState(null);     // null: loading · false: could not load
  const [open, setOpen] = useState(null);         // a plan's page
  const [period, setPeriod] = useState('year');
  const [canPay, setCanPay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [credits, setCredits] = useState(null);
  // Round 120: the checkout in the app (crypto, card through Flow) when the Cloud sells here.
  const [shop, setShop] = useState(null);
  const [checkout, setCheckout] = useState(null);   // { item, title, price, resume }
  const shopWays = usableProviders(shop);
  const sells = (id) => shopWays.length > 0 && (shop?.items || []).some(i => i.id === id);

  const load = useCallback(() => {
    setOffers(null);
    planOffers(instanceId).then(async (o) => {
      setOffers(o);
      setCanPay(!!(await usableProvider(o?.providers || [])));
      if (o?.hosted) {
        cloudCredits(instanceId).then(setCredits).catch(() => setCredits(null));
        shopCatalog(instanceId).then(setShop).catch(() => setShop(null));
      }
    }).catch(() => setOffers(false));
  }, [instanceId]);

  const buyPack = useCallback(async (packId) => {
    if (busy) return;
    if (sells(packId)) {
      const p = (credits?.packs || []).find(x => x.id === packId);
      setCheckout({ item: packId, title: t('plans.credits.pack', '{{n}} credits', { n: Number(p?.credits || 0).toLocaleString() }), price: p ? priceText(p.price?.amount, p.price?.currency) : null });
      return;
    }
    setBusy(true);
    try {
      const got = await buyCredits(instanceId, credits, packId, offers?.account);
      if (got?.web) { notify({ kind: 'info', icon: 'external-link', text: t('plans.finishOnWebCredits', 'Finish paying on vexyline.com — the credits arrive here once paid') }); return; }
      setCredits(got);
      notify({ kind: 'ok', icon: 'check', text: t('plans.credits.bought', '{{n}} credits added', { n: Number(got.added || 0).toLocaleString() }) });
    } catch (e) {
      if (e?.code === 'billing_unavailable') notify({ kind: 'info', icon: 'clock', text: t('plans.notOpenYet', 'Purchases are not open in this version yet') });
      else if (e?.code !== 'cancelled') notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) });
    } finally { setBusy(false); }
  }, [busy, instanceId, credits, offers, t, shop]);
  useEffect(() => {
    if (!visible) return;
    setOpen(null);
    // An invoice still open in this app run comes back (reopening Plans).
    const o = openOrder(instanceId);
    setCheckout(o ? { item: o.item, title: t('shop.title', 'Checkout'), price: null, resume: o } : null);
    load();
  }, [visible, load]);

  const current = offers?.current?.plan || 'free';
  const plan = useMemo(() => (offers?.plans || []).find(p => p.plan === open) || null, [offers, open]);
  const until = offers?.current?.until ? new Date(offers.current.until).toLocaleDateString() : null;
  // Round 92: with a plan live, the same plan is only added to by a year (it starts when the current
  // one ends) — no monthly; a lesser plan waits until the better one ends.
  const rank = (p) => ({ pro: 2, plus: 1 }[p] || 0);
  const mine = !!plan && plan.plan === current && current !== 'free';
  const lower = !!plan && rank(plan.plan) > 0 && rank(plan.plan) < rank(current);
  const canAddYear = mine && offers?.current?.source !== 'google_play';
  const shownPeriod = mine ? 'year' : period;

  const buy = useCallback(async () => {
    if (!plan || busy) return;
    const id = `${plan.plan}_${shownPeriod}`;
    if (sells(id)) {
      setCheckout({ item: id, title: `${NAME(t, plan.plan)} · ${shownPeriod === 'year' ? t('plans.yearly', 'Yearly') : t('plans.monthly', 'Monthly')}`, price: priceText(shownPeriod === 'year' ? plan.price?.year : plan.price?.month, plan.price?.currency) });
      return;
    }
    setBusy(true);
    try {
      const got = await buyPlan(instanceId, offers, plan.plan, shownPeriod);
      if (got?.web) { notify({ kind: 'info', icon: 'external-link', text: t('plans.finishOnWeb', 'Finish paying on vexyline.com — your plan arrives here once it is paid') }); setOpen(null); return; }
      notify({ kind: 'ok', icon: 'check', text: t('plans.bought', 'You are on {{plan}} now', { plan: NAME(t, got.plan) }) });
      load(); setOpen(null);
    } catch (e) {
      if (e?.code === 'billing_unavailable') notify({ kind: 'info', icon: 'clock', text: t('plans.notOpenYet', 'Purchases are not open in this version yet') });
      else if (e?.code !== 'cancelled') notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) });
    } finally { setBusy(false); }
  }, [plan, busy, instanceId, offers, shownPeriod, t, load, shop]);
  const payable = canPay || shopWays.length > 0;

  if (!visible) return null;

  const header = (
    <View style={st.head}>
      {checkout || open
        ? <Pressable onPress={() => (checkout ? setCheckout(null) : setOpen(null))} hitSlop={10} style={st.headBtn} accessibilityRole="button" accessibilityLabel={t('common.back', 'Back')}><Feather name="chevron-left" size={22} color={c.textPrimary} /></Pressable>
        : <View style={st.headBtn} />}
      <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{checkout ? t('shop.title', 'Checkout') : open ? NAME(t, open) : t('plans.title', 'Vexyline Cloud plans')}</Text>
      <Pressable onPress={onClose} hitSlop={10} style={st.headBtn} accessibilityRole="button" accessibilityLabel={t('common.close', 'Close')}><Feather name="x" size={20} color={c.textSecondary} /></Pressable>
    </View>
  );

  return (
    <BottomSheet visible onClose={onClose} header={header} snapTo={0.86} eager>
      <SheetScroll>
        <View style={st.pad}>
          {!!checkout && (
            <CheckoutPage instanceId={instanceId} item={checkout.item} title={checkout.title} price={checkout.price} resume={checkout.resume || null}
              providers={shopWays.length ? shopWays : (checkout.resume ? [checkout.resume.provider] : [])} cryptoNets={shop?.crypto || []}
              onBack={() => setCheckout(null)} onPaid={() => load()} />
          )}
          {!checkout && (<>
          {offers === null && <Skeleton.Rows rows={3} rowH={96} gap={12} />}

          {offers === false && (
            <View style={st.center}>
              <Feather name="cloud-off" size={26} color={c.textGhost} />
              <Text style={{ color: c.textSecondary, textAlign: 'center' }}>{t('plans.offline', 'The plans could not be loaded — check the connection.')}</Text>
              <Pressable onPress={load} style={[st.cta, { backgroundColor: c.bgElevated }]}><Text style={{ color: c.textPrimary, fontWeight: '700' }}>{t('common.retry', 'Try again')}</Text></Pressable>
            </View>
          )}

          {!!offers && !offers.hosted && (
            <Text style={{ color: c.textSecondary, lineHeight: 20 }}>{t('plans.selfHosted', 'This is a host you run yourself: it has no plans — its limits are set in its own settings.')}</Text>
          )}

          {/* ── The plans, side by side in a column ── */}
          {!!offers && offers.hosted && !open && (offers.plans || []).map((p) => {
            const mine = p.plan === current;
            const accent = p.plan === 'pro' ? (c.llm || c.accent) : c.accent;
            return (
              <Pressable key={p.plan} onPress={() => setOpen(p.plan)} accessibilityRole="button"
                style={({ pressed }) => [st.card, { backgroundColor: c.bgElevated, borderColor: mine ? accent : c.border }, pressed && { opacity: 0.85 }]}>
                <View style={[st.badge, { backgroundColor: `${accent}22` }]}><Feather name={ICON[p.plan] || 'box'} size={18} color={accent} /></View>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: c.textPrimary }}>{NAME(t, p.plan)}</Text>
                    {mine && <View style={[st.pill, { backgroundColor: `${accent}22` }]}><Text style={{ fontSize: 11, fontWeight: '800', color: accent }}>{t('plans.yours', 'Your plan')}</Text></View>}
                  </View>
                  <Text style={{ fontSize: 13, color: c.textSecondary }} numberOfLines={2}>{planFeatures(p, t).slice(0, 3).join(' · ')}</Text>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.textPrimary, marginTop: 2 }}>
                    {p.price?.month ? t('plans.perMonth', '{{price}} a month', { price: priceText(p.price.month, p.price.currency) }) : t('plans.free', 'Free')}
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color={c.textGhost} />
              </Pressable>
            );
          })}
          {/* ── Cloud credits: the month's and bought ones (round 67) ── */}
          {!!offers && offers.hosted && !open && !!credits && (
            <View style={[st.list, { backgroundColor: c.bgElevated }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="cpu" size={16} color={c.accent} />
                <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: c.textPrimary }}>{t('plans.credits.title', 'Cloud credits')}</Text>
                <Text style={{ fontSize: 13, color: c.textSecondary }}>{t('plans.credits.extra', '{{n}} extra', { n: Number(credits.bought || 0).toLocaleString() })}</Text>
              </View>
              {!!credits.month?.included && (
                <>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: c.bgBase, overflow: 'hidden' }}>
                    <View style={{ width: `${Math.round(creditsUsedShare(credits.month) * 100)}%`, height: 8, backgroundColor: creditsUsedShare(credits.month) > 0.9 ? (c.danger || c.accent) : c.accent }} />
                  </View>
                  <Text style={{ fontSize: 12.5, color: c.textSecondary }}>
                    {t('plans.credits.month', '{{used}} of {{included}} this month · {{left}} left', { used: Number(credits.month.used).toLocaleString(), included: Number(credits.month.included).toLocaleString(), left: Number(credits.month.left).toLocaleString() })}
                  </Text>
                </>
              )}
              <Text style={{ fontSize: 12.5, color: c.textGhost, lineHeight: 18 }}>{t('plans.credits.hint', 'Models are counted by what each answer costs (its words in and out), not by how many you send. Bought credits never expire, pay once the month\'s are used, and open every model.')}</Text>
              {(credits.packs || []).map((p) => (
                <Pressable key={p.id} onPress={() => buyPack(p.id)} disabled={busy || !payable} accessibilityRole="button"
                  style={({ pressed }) => [st.line, { paddingVertical: 6 }, pressed && { opacity: 0.7 }]}>
                  <Feather name="plus-circle" size={16} color={payable ? c.accent : c.textGhost} />
                  <Text style={{ flex: 1, fontSize: 14.5, color: c.textPrimary }}>{t('plans.credits.pack', '{{n}} credits', { n: Number(p.credits).toLocaleString() })}</Text>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: payable ? c.textPrimary : c.textGhost }}>{priceText(p.price?.amount, p.price?.currency)}</Text>
                </Pressable>
              ))}
              {!payable && !!credits.packs?.length && <Text style={{ fontSize: 12, color: c.textGhost }}>{t('plans.notOpenYet', 'Purchases are not open in this version yet')}</Text>}
            </View>
          )}
          {!!offers && offers.hosted && !open && current !== 'free' && !!until && (
            <Text style={{ fontSize: 12.5, color: c.textGhost, textAlign: 'center' }}>{t('plans.until', 'Your plan runs until {{date}}', { date: until })}</Text>
          )}

          {/* ── One plan ── */}
          {!!plan && (
            <>
              {!!plan.price?.month && !mine && !lower && (
                <View style={[st.seg, { backgroundColor: c.bgElevated }]}>
                  {['month', 'year'].map((k) => {
                    const on = period === k;
                    const save = k === 'year' ? yearSaving(plan.price) : 0;
                    return (
                      <Pressable key={k} onPress={() => setPeriod(k)} accessibilityRole="button" accessibilityState={{ selected: on }}
                        style={[st.segItem, { position: 'relative', overflow: 'visible' }, on && { backgroundColor: c.bgBase }]}>
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: on ? c.textPrimary : c.textSecondary }}>
                          {k === 'month' ? t('plans.monthly', 'Monthly') : t('plans.yearly', 'Yearly')}
                        </Text>
                        {/* The year's saving (round 77): a rounded tab in the theme's colour, half over the switch's edge. */}
                        {!!save && (
                          <View pointerEvents="none" style={{ position: 'absolute', top: -11, right: 6, paddingHorizontal: 8, paddingTop: 2, paddingBottom: 3, borderRadius: 999, backgroundColor: c.accent, borderWidth: 2, borderColor: c.bgSurface }}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: c.bgBase }}>{`−${save}%`}</Text>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              )}
              <Text style={{ fontSize: 30, fontWeight: '800', color: c.textPrimary, textAlign: 'center' }}>
                {plan.price?.month
                  ? priceText(shownPeriod === 'year' ? plan.price.year : plan.price.month, plan.price.currency)
                  : t('plans.free', 'Free')}
                {!!plan.price?.month && <Text style={{ fontSize: 14, fontWeight: '600', color: c.textSecondary }}>{shownPeriod === 'year' ? t('plans.aYear', ' a year') : t('plans.aMonth', ' a month')}</Text>}
              </Text>
              <View style={[st.list, { backgroundColor: c.bgElevated }]}>
                {planFeatures(plan, t).map((f, i) => (
                  <View key={i} style={st.line}>
                    <Feather name="check" size={15} color={c.accent} />
                    <Text style={{ flex: 1, fontSize: 14.5, color: c.textPrimary }}>{f}</Text>
                  </View>
                ))}
              </View>
              {mine && canAddYear ? (
                <>
                  <Pressable onPress={buy} disabled={busy || !payable} accessibilityRole="button"
                    style={({ pressed }) => [st.cta, { backgroundColor: payable ? c.accent : c.bgElevated }, pressed && { opacity: 0.85 }]}>
                    {busy ? <ActivityIndicator color={c.bgBase} />
                      : <Text style={{ color: payable ? c.bgBase : c.textSecondary, fontWeight: '800', fontSize: 15.5 }}>{t('plans.addYear', 'Add a year')}</Text>}
                  </Pressable>
                  <Text style={{ fontSize: 12, color: c.textGhost, textAlign: 'center' }}>
                    {until ? t('plans.addYearHint', 'Your plan runs until {{date}} — a year bought now starts then.', { date: until }) : t('plans.addYearHintNoDate', 'A year bought now starts when your plan ends.')}
                  </Text>
                </>
              ) : plan.plan === current ? (
                <View style={[st.cta, { backgroundColor: c.bgElevated }]}><Text style={{ color: c.textSecondary, fontWeight: '700' }}>{t('plans.yours', 'Your plan')}</Text></View>
              ) : lower ? (
                <Text style={{ fontSize: 13, color: c.textGhost, textAlign: 'center' }}>{t('plans.lowerPlan', 'You have a better plan now — this one can be chosen when it ends.')}</Text>
              ) : plan.plan === 'free' ? (
                <Text style={{ fontSize: 13, color: c.textGhost, textAlign: 'center' }}>{t('plans.backToFree', 'A paid plan goes back to Free when it ends — cancel it where you bought it.')}</Text>
              ) : (
                <>
                  <Pressable onPress={buy} disabled={busy || !payable} accessibilityRole="button"
                    style={({ pressed }) => [st.cta, { backgroundColor: payable ? c.accent : c.bgElevated }, pressed && { opacity: 0.85 }]}>
                    {busy ? <ActivityIndicator color={c.bgBase} />
                      : <Text style={{ color: payable ? c.bgBase : c.textSecondary, fontWeight: '800', fontSize: 15.5 }}>
                          {payable ? t('plans.get', 'Get {{plan}}', { plan: NAME(t, plan.plan) }) : t('plans.soon', 'Purchases open soon')}
                        </Text>}
                  </Pressable>
                  <Text style={{ fontSize: 12, color: c.textGhost, textAlign: 'center' }}>
                    {shopWays.length ? t('plans.once', 'Paid once — it does not renew by itself; buying again adds the time after the current one.') : payable ? t('plans.renews', 'Renews until cancelled. Cancel any time where you bought it.') : t('plans.notOpenYet', 'Purchases are not open in this version yet')}
                  </Text>
                </>
              )}
            </>
          )}
          </>)}
        </View>
      </SheetScroll>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10 },
  headBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  pad: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 30 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, borderWidth: 1.5 },
  badge: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: 8, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: 12, padding: 3, marginTop: 10, overflow: 'visible' },
  segItem: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  list: { borderRadius: 14, padding: 14, gap: 11 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cta: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
});
