/**
 * THE CHECKOUT IN THE APP (round 120) — a page of the Plans sheet, the same steps as the website:
 *   choose    what is bought and its exact price · how to pay · Pay
 *   invoice   crypto: coin, then its network · QR · amount and address to copy · "Pay with my
 *             Vexyline wallet" (Wallet → Send, filled in) · "Open in a wallet app" · watched until
 *             paid · Cancel payment (a payment already sent still counts)
 *   flow      card payments: Flow's page in the browser; this page waits for the confirmation
 *   done      what arrived
 * services/payments/shop.js talks to the Cloud.
 */
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Linking, TextInput } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { useNavigation } from '@react-navigation/native';
import QrCode from '../servers/QrCode';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { shopQuote, shopBuy, shopOrder, shopCancel, cryptoCoins, byCoin, timeLeft, NET_NAME, rememberOrder } from '../../services/payments/shop';

import { openWeb, payHref } from '../../utils/safeLink';
import { celebrate } from '../ui/Celebrate';
function Method({ c, on, icon, title, sub, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }}
      style={({ pressed }) => [st.method, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted || c.bgElevated : c.bgElevated }, pressed && { opacity: 0.85 }]}>
      <View style={[st.methodIcon, { backgroundColor: c.bgBase }]}><Feather name={icon} size={17} color={c.accent} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }}>{title}</Text>
        {!!sub && <Text style={{ fontSize: 12.5, color: c.textSecondary, lineHeight: 17 }}>{sub}</Text>}
      </View>
      <View style={[st.radio, { borderColor: on ? c.accent : c.border, borderWidth: on ? 6 : 1.5 }]} />
    </Pressable>
  );
}

function CopyRow({ c, t, label, value }) {
  return (
    <Pressable onPress={() => { Clipboard.setStringAsync(value).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('common.copied', 'Copied') }); }}
      style={({ pressed }) => [st.copyRow, { backgroundColor: c.bgElevated }, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 11.5, color: c.textSecondary }}>{label}</Text>
        <Text style={{ fontSize: 13.5, color: c.textPrimary, fontFamily: 'monospace' }} selectable>{value}</Text>
      </View>
      <Feather name="copy" size={16} color={c.textSecondary} />
    </Pressable>
  );
}

export default function CheckoutPage({ instanceId, item, title, price, providers, cryptoNets, resume = null, onBack, onPaid }) {
  const c = useTheme().colors;
  const t = useT();
  const navigation = useNavigation();
  const [provider, setProvider] = useState(resume?.provider || providers[0]);
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [order, setOrder] = useState(resume);
  const [note, setNote] = useState(null);
  const [pick, setPick] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [email, setEmail] = useState('');
  const [needEmail, setNeedEmail] = useState(false);
  const stage = !order ? 'choose' : order.status === 'paid' ? 'done' : order.status === 'pending' ? (order.provider === 'flow' ? 'flow' : 'invoice') : 'failed';
  // Round 139: paid — confetti, once, as the thank-you appears (never with reduce motion).
  const lastStage = useRef(stage);
  useEffect(() => { if (stage === 'done' && lastStage.current !== 'done' && lastStage.current !== 'choose') celebrate(); lastStage.current = stage; }, [stage]);

  useEffect(() => {
    if (order) return undefined;
    let alive = true;
    setQuote(null); setErr(null);
    shopQuote(instanceId, item, provider).then(q => alive && setQuote(q)).catch(e => alive && setErr(e));
    return () => { alive = false; };
  }, [instanceId, item, provider, !!order]);

  // Watched until the network (or Flow) confirms it.
  useEffect(() => {
    if (stage !== 'invoice' && stage !== 'flow') return undefined;
    let alive = true; let n = 0; let timer = null;
    const tick = async () => {
      const r = await shopOrder(instanceId, order.id).catch(() => null);
      if (!alive) return;
      if (r && r.status !== 'pending') { setOrder(r); rememberOrder(instanceId, null); if (r.status === 'paid') onPaid?.(r); return; }
      if (n++ < 600) timer = setTimeout(tick, 6000);
    };
    timer = setTimeout(tick, 4000);
    return () => { alive = false; clearTimeout(timer); };
  }, [stage, order?.id, instanceId]);
  useEffect(() => { if (stage !== 'invoice') return undefined; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, [stage]);

  const charged = quote?.charge ? (() => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: quote.charge.currency, maximumFractionDigits: quote.charge.currency === 'CLP' ? 0 : 2 }).format(Number(quote.charge.amount)); } catch { return `${quote.charge.amount} ${quote.charge.currency}`; } })() : null;

  const ready = !busy && !!charged && !(needEmail && !email.includes('@'));
  const pay = async () => {
    if (busy) return;
    setBusy(true); setErr(null); setNote(null);
    try {
      const r = await shopBuy(instanceId, { item, provider, lang: '', email: email.trim() });
      if (r.payUrl) {
        const o = { id: r.order, status: 'pending', provider: 'flow', item };
        setOrder(o); rememberOrder(instanceId, o);
        openWeb(r.payUrl);
      } else {
        const o = { id: r.order, status: 'pending', provider: 'crypto', item, charged: r.invoice };
        setOrder(o); setPick(0); rememberOrder(instanceId, o);
      }
    } catch (e) {
      if (e?.key === 'server.shop.emailMissing' || /emailMissing/.test(String(e?.message))) setNeedEmail(true);
      setErr(e);
    } finally { setBusy(false); }
  };

  const cancel = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await shopCancel(instanceId, order.id);
      rememberOrder(instanceId, null);
      if (r?.status === 'paid') { setOrder(r); onPaid?.(r); }
      else { setOrder(null); setNote(t('shop.cancelled', 'Payment cancelled. If you had already sent it, it still arrives and counts.')); }
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };

  const opts = order?.charged?.options || [];
  const o = opts[pick] || opts[0];
  const coins = byCoin(opts);
  const nets = coins.find(x => x.token === o?.token)?.picks || [];
  const left = timeLeft(order?.charged?.expires, now);
  const payWithWallet = () => {
    if (!o?.uri) return;
    navigation.navigate('Wallet', { screen: 'WalletMain', params: { pay: o.uri, payN: Date.now() } });
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={[st.head, { borderColor: c.border }]}>
        <Text style={{ flex: 1, fontSize: 16, fontWeight: '800', color: c.textPrimary }} numberOfLines={2}>{title}</Text>
        {stage === 'choose' && (charged ? <Text style={{ fontSize: 20, fontWeight: '800', color: c.textPrimary }}>{charged}</Text> : price ? <Text style={{ fontSize: 20, fontWeight: '800', color: c.textSecondary }}>{price}</Text> : <ActivityIndicator color={c.textSecondary} />)}
      </View>

      {stage === 'choose' && (<>
        {!!note && <View style={st.noteRow}><Feather name="info" size={15} color={c.accent} /><Text style={{ flex: 1, fontSize: 13, color: c.textSecondary, lineHeight: 18 }}>{note}</Text></View>}
        <Text style={[st.label, { color: c.textSecondary }]}>{t('shop.how', 'How to pay')}</Text>
        {providers.map(p => p === 'crypto'
          ? <Method key={p} c={c} on={provider === p} icon="lock" title={t('shop.crypto', 'Crypto')} sub={cryptoCoins(cryptoNets).join(' · ') || t('shop.cryptoSub', 'Straight to Vexyline')} onPress={() => setProvider(p)} />
          : <Method key={p} c={c} on={provider === p} icon="credit-card" title={t('shop.card', 'Card, Webpay or Khipu')} sub={t('shop.cardSub', 'Through Flow — its page opens in the browser')} onPress={() => setProvider(p)} />)}
        {needEmail && (
          <TextInput value={email} onChangeText={(v) => { setEmail(v); setErr(null); }} placeholder={t('shop.email', 'Email for the receipt')} placeholderTextColor={c.textGhost} keyboardType="email-address" autoCapitalize="none"
            style={[st.input, { color: c.textPrimary, backgroundColor: c.bgElevated, borderColor: c.border }]} />
        )}
        {!!err && <Text style={{ color: c.danger || '#ff8a8a', fontSize: 13 }}>{serverText(err)}</Text>}
        <Pressable onPress={pay} disabled={!ready} accessibilityRole="button" accessibilityState={{ disabled: !ready }}
          style={({ pressed }) => [st.cta, { backgroundColor: ready || busy ? c.accent : c.bgElevated }, pressed && { opacity: 0.85 }]}>
          {busy ? <ActivityIndicator color={c.bgBase} />
            : <Text style={{ color: ready ? c.bgBase : c.textSecondary, fontWeight: '800', fontSize: 15.5 }}>{provider === 'crypto' ? t('shop.showInvoice', 'Show the invoice') : t('shop.pay', 'Pay {{price}}', { price: charged || '' })}</Text>}
        </Pressable>
        <Text style={{ fontSize: 12, color: c.textGhost, textAlign: 'center', lineHeight: 17 }}>{provider === 'crypto'
          ? t('shop.cryptoNote', 'Paid straight to Vexyline — no payment company in between. The plan or credits arrive once the network confirms it.')
          : t('shop.flowNote', 'Flow\'s page opens in your browser; this page updates once the payment is confirmed.')}</Text>
        <Pressable onPress={onBack} style={st.textBtn} accessibilityRole="button"><Text style={{ color: c.textSecondary, fontWeight: '600' }}>{t('shop.change', 'Choose something else')}</Text></Pressable>
      </>)}

      {stage === 'invoice' && !!o && (<>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: c.textPrimary }}>{t('shop.send', 'Send exactly {{amount}} {{coin}}', { amount: o.amount, coin: o.token })}</Text>
          <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{left.left ? t('shop.left', '{{time}} left', { time: left.text }) : t('shop.late', 'Time is up — a payment already sent is still found')}</Text>
        </View>
        <View style={st.chips}>
          {coins.map(x => {
            const on = x.token === o.token;
            return (
              <Pressable key={x.token} onPress={() => setPick(x.picks[0])} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted || c.bgElevated : 'transparent' }]}>
                <Text style={{ fontWeight: '700', color: on ? c.textPrimary : c.textSecondary }}>{x.token}</Text>
              </Pressable>
            );
          })}
        </View>
        {nets.length > 1 && (
          <View style={[st.seg, { backgroundColor: c.bgElevated }]}>
            {nets.map(i => (
              <Pressable key={opts[i].net} onPress={() => setPick(i)} style={[st.segItem, i === pick && { backgroundColor: c.bgBase }]} accessibilityRole="tab" accessibilityState={{ selected: i === pick }}>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: i === pick ? c.textPrimary : c.textSecondary }} numberOfLines={1}>{NET_NAME[opts[i].net] || opts[i].net}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <QrCode value={o.uri} size={208} />
        <CopyRow c={c} t={t} label={t('shop.amount', 'Amount')} value={o.amount} />
        <CopyRow c={c} t={t} label={t('shop.to', 'To')} value={o.to} />
        <Pressable onPress={payWithWallet} accessibilityRole="button" style={({ pressed }) => [st.cta, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]}>
          <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 15.5 }}>{t('shop.payWallet', 'Pay with my Vexyline wallet')}</Text>
        </Pressable>
        <Pressable onPress={() => (payHref(o.uri) ? Linking.openURL(payHref(o.uri)) : Promise.reject(new Error('scheme'))).catch(() => notify({ kind: 'info', icon: 'info', text: t('shop.noWalletApp', 'No wallet app opened that link — copy the amount and address instead') }))} accessibilityRole="button"
          style={({ pressed }) => [st.cta2, { borderColor: c.border }, pressed && { opacity: 0.8 }]}>
          <Feather name="external-link" size={15} color={c.textPrimary} />
          <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{t('shop.openWallet', 'Open in a wallet app')}</Text>
        </Pressable>
        <Text style={{ fontSize: 12, color: c.textGhost, lineHeight: 17 }}>
          {o.net === 'eth' || o.net === 'bsc'
            ? t('shop.evmNote', 'On {{net}} the exact amount tells us it is this order — send {{amount}}, not a rounded number.', { net: NET_NAME[o.net], amount: o.amount })
            : o.net === 'sol' ? t('shop.solNote', 'The QR code carries a reference that tells us it is this order.')
            : t('shop.addrNote', 'An address made for this order only.')}
        </Text>
        <View style={st.noteRow}><ActivityIndicator size="small" color={c.textSecondary} /><Text style={{ flex: 1, fontSize: 12.5, color: c.textSecondary, lineHeight: 17 }}>{t('shop.watching', 'Watching the network — this updates by itself once the payment is confirmed.')}</Text></View>
        {!!err && <Text style={{ color: c.danger || '#ff8a8a', fontSize: 13 }}>{serverText(err)}</Text>}
        <Pressable onPress={cancel} disabled={busy} style={st.textBtn} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.textSecondary} /> : <Text style={{ color: c.textSecondary, fontWeight: '600' }}>{t('shop.cancel', 'Cancel payment')}</Text>}
        </Pressable>
      </>)}

      {stage === 'flow' && (<>
        <View style={st.noteRow}><ActivityIndicator size="small" color={c.textSecondary} /><Text style={{ flex: 1, fontSize: 13.5, color: c.textSecondary, lineHeight: 19 }}>{t('shop.flowWaiting', 'Finish paying on Flow\'s page — this updates by itself once it is confirmed.')}</Text></View>
        <Pressable onPress={cancel} disabled={busy} style={st.textBtn} accessibilityRole="button"><Text style={{ color: c.textSecondary, fontWeight: '600' }}>{t('shop.cancel', 'Cancel payment')}</Text></Pressable>
      </>)}

      {stage === 'done' && (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 10 }}>
          <View style={[st.doneIcon, { backgroundColor: c.accentMuted || c.bgElevated }]}><Feather name="check" size={26} color={c.accent} /></View>
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary, textAlign: 'center' }}>
            {order.result?.credits ? t('shop.paidCredits', 'Paid — {{n}} credits added', { n: Number(order.result.credits).toLocaleString() })
              : order.result?.plan ? t('shop.paidPlan', 'Paid — {{plan}} until {{date}}', { plan: String(order.result.plan).toUpperCase(), date: new Date(order.result.until).toLocaleDateString() })
              : t('shop.paid', 'Paid — thank you!')}
          </Text>
          <Pressable onPress={onBack} style={[st.cta, { backgroundColor: c.bgElevated, alignSelf: 'stretch' }]} accessibilityRole="button"><Text style={{ color: c.textPrimary, fontWeight: '800' }}>{t('common.done', 'Done')}</Text></Pressable>
        </View>
      )}

      {stage === 'failed' && (<>
        <Text style={{ fontSize: 14, color: c.textSecondary, lineHeight: 20 }}>{order.status === 'cancelled' ? t('shop.wasCancelled', 'This payment was cancelled.') : t('shop.failed', 'The payment did not go through. Nothing was charged — you can try again.')}</Text>
        <Pressable onPress={() => { setOrder(null); rememberOrder(instanceId, null); }} style={[st.cta, { backgroundColor: c.accent }]} accessibilityRole="button"><Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('shop.again', 'Try again')}</Text></Pressable>
      </>)}
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1.5 },
  methodIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 18, height: 18, borderRadius: 9 },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  cta: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  cta2: { minHeight: 46, borderRadius: 23, borderWidth: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  textBtn: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  noteRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segItem: { flex: 1, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  doneIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
