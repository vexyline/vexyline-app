/**
 * WALLET (round 98; round 99) — the fourth tab. Asked for: "a wallet … the 12 words open access to the
 * wallets … very user friendly, beautiful glass style … QR code with the Vexyline logo". Round 99:
 * "+ like in Library where the folders" (coins and tokens — USDT / USDC on Solana, Ethereum and BNB
 * networks, your own tokens), a search in the header, "get to the wallet screen instantly … skeletons",
 * "a pretty graph … with our holdings", public keys and recovery phrases in "…" (the lock IN the
 * sheet), key sets, default nodes or your own.
 *
 * Non-custodial: the words stay in this phone's keychain (keyring.js); every key is derived from them
 * when needed (hd.js — the same paths other wallets use, so the same words open the same funds in
 * Phantom, MetaMask or Cake Wallet). The screen draws from the PUBLIC part kept on this phone
 * (walletStore.walletPublic) — no words are read to show it.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl, TextInput, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSearchKeys } from '../../services/shortcuts/useSearchKeys';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import Logo from '../../components/brand/Logo';
import { PillButton, barStyles, BAR, LOGO_STYLE } from '../../components/chrome/BarKit';
import CoinMark from '../../components/wallet/CoinMark';
import HoldingsCard, { money } from '../../components/wallet/HoldingsChart';
import ActivityList from '../../components/wallet/ActivityList';
import { useAppLock } from '../../components/security/useAppLock';
import XmrSync from '../../components/wallet/XmrSync';
import { fmtAmount } from '../../services/wallet/format';
import { onEvmNets, loadEvmNets } from '../../services/wallet/evmNets';
import { Glass, RoundAction, Skel, MiddleText, ws as st } from '../../components/wallet/WalletKit';
import { WOW_PINK } from '../../components/wallet/coinMarks';
import { notify } from '../../ui/notifyStore';
import { TAB_BAR_H } from '../../features/rooms/constants';
import * as W from '../../services/wallet/walletStore';
import { chainOf, addressOf, readPayment } from '../../services/wallet/chains';
import { fromUnits } from '../../services/wallet/evm';
import { balancesOf, knownBalances } from '../../services/wallet/balances';
import { loadAssets, shown, onAssets, removeAsset, searchAssets, offerable, netName, addAsset } from '../../services/wallet/assets';
import { assetForPayment } from '../../features/wallet/payFor';
import { spotPrices, knownPrices } from '../../services/wallet/prices';
import { ReceiveSheet, SendSheet, MoreSheet, AddSheet, EnterWordsSheet } from './WalletSheets';

const EMPTY = [];
const TINT = { sol: '#14F195', xmr: '#FF6600', wow: WOW_PINK, eth: '#627EEA', bsc: '#F3BA2F' };

export default function WalletScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const b = barStyles(theme);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [pub, setPub] = useState(undefined);         // undefined = reading (skeletons); null = no key set here
  // Round 108 — "make it obligatory to make PIN in order to use wallets … if we remove pin we cannot use
  // wallets anymore until we have established pin again": no app-lock PIN, no wallets.
  const lock = useAppLock();
  const needPin = !!lock.ready && !lock.enabled;
  const [assets, setAssets] = useState(() => shown([]));
  const [selId, setSelId] = useState('sol');
  const [bals, setBals] = useState({});              // assetId → { amount, decimals } | { error } | { private }
  const [prices, setPrices] = useState({});          // gecko → { usd, change24 }
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);   // a pull-down: balances, prices, activity, chart
  const [liveKey, setLiveKey] = useState(0);         // round 102: something new arrived — activity again, quietly
  const [sheet, setSheet] = useState(null);          // receive | send | more | add | enter
  const [q, setQ] = useState(null);                  // the search (null = closed)
  const searchRef = useRef(null);

  const load = useCallback(async () => {
    try { setPub(await W.walletPublic()); } catch { setPub(null); }
  }, []);
  // Without a PIN nothing of the wallets is read (no balances, no scans) — not only hidden.
  useEffect(() => {
    if (needPin) { setPub(undefined); return undefined; }
    load();
    return W.onWallet(load);
  }, [load, needPin]);
  useEffect(() => {
    const read = () => Promise.all([loadAssets(), loadEvmNets()]).then(([a]) => setAssets(shown(a)));
    read();
    const a = onAssets(read); const b = onEvmNets(read);
    return () => { a(); b(); };
  }, []);

  const sel = assets.find(a => a.id === selId) || assets[0];
  // Round 120: "Pay with my Vexyline wallet" from the checkout — the coin that pays it, Send filled in.
  const route = useRoute();
  const payN = route.params?.payN;
  const [payInit, setPayInit] = useState(null);
  useEffect(() => {
    if (!payN || !pub) return;
    const q2 = readPayment(route.params?.pay);
    const a = assetForPayment(q2, assets, offerable());
    if (!a) { notify({ kind: 'info', icon: 'info', text: t('wallet.payNoCoin', 'This wallet has no coin for that payment') }); return; }
    if (!assets.some(x => x.id === a.id)) addAsset(a).catch(() => {});
    setSelId(a.id); setPayInit({ ...q2, n: payN }); setSheet('send');
  }, [payN, !!pub]);
  // Balances and prices together (round 100: a refresh updated the amount but not "Your holdings").
  const refresh = useCallback(async (pulled = false) => {
    if (!pub) return;
    setBusy(true);
    if (pulled) setRefreshKey(k => k + 1);
    // Round 120: prices no longer wait for the balances (nor for each other): each is shown as soon as
    // it arrives, and the last known ones at once. Both still refresh together on a pull.
    const ids = assets.map(a => a.gecko);
    const known = knownPrices(ids);
    if (Object.keys(known).length) setPrices(p => ({ ...known, ...p }));
    // Round 122: the last balances known at once, then each fresh one as it comes.
    knownBalances(assets.map(a => a.id)).then(k => setBals(b => ({ ...k, ...b }))).catch(() => {});
    try {
      await Promise.all([
        balancesOf(assets, pub, (part) => setBals(b => ({ ...b, ...part }))),
        spotPrices(ids, pulled, undefined, (part) => setPrices(p => ({ ...p, ...part }))).then((ps) => { if (ps) setPrices(p => ({ ...p, ...ps })); }).catch(() => null),
      ]);
    } finally { setBusy(false); }
  }, [pub, assets]);
  useFocusEffect(useCallback(() => { refresh(false); }, [refresh]));
  // Round 102: live — while the wallet is open, the shown coin's balance is read every 30 seconds
  // (Monero / Wownero: their scan line looks for new blocks itself); a change refreshes the activity.
  const lastAmount = useRef(null);
  useFocusEffect(useCallback(() => {
    if (!pub || !sel || chainOf(sel.chain)?.scan) return undefined;
    lastAmount.current = null;
    const id = setInterval(() => {
      balancesOf([sel], pub).then((b) => {
        const now = String(b[sel.id]?.amount ?? '');
        if (lastAmount.current != null && now !== lastAmount.current) setLiveKey(k => k + 1);
        lastAmount.current = now;
        setBals(x => ({ ...x, ...b }));
      }).catch(() => {});
    }, 30e3);
    return () => clearInterval(id);
  }, [pub, sel]));

  const copy = (text, what) => { Clipboard.setStringAsync(text).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: what || t('common.copied', 'Copied') }); };
  const phrase12 = () => { setSheet(null); navigation.navigate('WalletEncryption', { keySet: pub?.setId, reveal: Date.now() }); };
  const manageSets = () => { setSheet(null); navigation.navigate('WalletEncryption', { keySet: pub?.setId }); };

  const searching = q !== null;
  const list = useMemo(() => (searching ? searchAssets(q, assets) : assets), [searching, q, assets]);
  const more = useMemo(() => (searching && q.trim() ? searchAssets(q, offerable()).filter(a => !assets.some(x => x.id === a.id)) : EMPTY), [searching, q, assets]);
  const openSearch = useCallback(() => { setQ(''); setTimeout(() => searchRef.current?.focus?.(), 50); }, []);
  const closeSearchKeys = useCallback(() => setQ(null), []);
  useSearchKeys(pub ? openSearch : null, closeSearchKeys, q !== null);   // round 138: Ctrl/⌘+K, Esc

  const header = (
    <View style={b.bar}>
      {searching ? (<>
        {/* Round 100: back on the LEFT while searching; the search icon is the rightmost one otherwise. */}
        <PillButton theme={theme} icon="arrow-left" label={t('common.back', 'Back')} onPress={() => setQ(null)} />
        <View style={[s.search, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
          <Feather name="search" size={16} color={c.textGhost} />
          <TextInput ref={searchRef} value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} placeholder={t('wallet.search', 'Search coins and tokens')} placeholderTextColor={c.textGhost} style={[s.searchInput, { color: c.textPrimary }]} accessibilityLabel={t('wallet.search', 'Search coins and tokens')} />
        </View>
      </>) : (<>
        <Logo size={BAR.logo} theme={theme} style={LOGO_STYLE} />
        <Text style={[b.plainTitle, { fontSize: 22, marginLeft: 4 }]} numberOfLines={1} accessibilityRole="header">{t('wallet.title', 'Wallet')}</Text>
        <View style={b.actions}>
          {/* Round 102: browsers have no pull-down — the same refresh as a button (search stays rightmost). */}
          {!!pub && Platform.OS === 'web' && <PillButton theme={theme} icon="refresh-cw" label={t('wallet.refresh', 'Refresh')} onPress={() => refresh(true)} />}
          {!!pub && <PillButton theme={theme} icon="more-horizontal" label={t('wallet.more', 'More')} onPress={() => setSheet('more')} />}
          {!!pub && <PillButton theme={theme} icon="search" label={t('wallet.search', 'Search coins and tokens')} onPress={openSearch} />}
        </View>
      </>)}
    </View>
  );

  const bal = sel ? bals[sel.id] : null;
  // Monero (round 101): the big number is everything found; Send uses what is spendable now.
  const held = bal?.total ?? bal?.amount;
  const amountNum = held != null ? Number(fromUnits(held, bal.decimals)) : null;
  const spot = sel?.gecko ? prices[sel.gecko] : null;
  const price = spot?.usd ?? null;
  const ch = sel ? chainOf(sel.chain) : null;
  const address = addressOf(sel, pub);
  const tint = TINT[sel?.chain] || c.accent;

  return (
    <View style={[st.fill, { backgroundColor: c.bgBase, paddingTop: insets.top }]}>
      {header}
      {needPin ? (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + TAB_BAR_H + 30 }}>
          <Glass c={c} strong style={{ padding: 20, gap: 12 }}>
            <View style={[st.badge, { backgroundColor: c.accentMuted }]}><Feather name="lock" size={20} color={c.accent} /></View>
            <Text style={[st.h1, { color: c.textPrimary }]}>{t('wallet.pinTitle', 'Set a PIN to use your wallets')}</Text>
            <Text style={[st.p, { color: c.textSecondary }]}>{t('wallet.pinBody', 'Your wallets open only with an app-lock PIN: it is asked before money is sent or your words are shown. Without one, they stay closed.')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <Pressable onPress={() => navigation.navigate('WalletAppLock')} style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent }]} accessibilityRole="button">
                <Feather name="lock" size={15} color={c.bgBase} /><Text style={[st.btnTxt, { color: c.bgBase }]}>{t('wallet.pinSet', 'Set a PIN')}</Text>
              </Pressable>
            </View>
          </Glass>
        </ScrollView>
      ) : pub === undefined ? <WalletSkeleton c={c} /> : !pub ? (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + TAB_BAR_H + 30 }}>
          <Glass c={c} strong style={{ padding: 20, gap: 12 }}>
            <View style={[st.badge, { backgroundColor: c.accentMuted }]}><Feather name="key" size={20} color={c.accent} /></View>
            <Text style={[st.h1, { color: c.textPrimary }]}>{t('wallet.introTitle', 'Your 12 words are your wallet')}</Text>
            <Text style={[st.p, { color: c.textSecondary }]}>{t('wallet.introBody2', 'The recovery phrase that keeps your encrypted rooms also opens Solana, Ethereum, BNB, Monero and Wownero wallets — no other account, no other password. The words stay on this phone; the same words open the same funds in Phantom, MetaMask or Cake Wallet.')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <Pressable onPress={() => setSheet('enter')} style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent }]} accessibilityRole="button">
                <Feather name="edit-3" size={15} color={c.bgBase} /><Text style={[st.btnTxt, { color: c.bgBase }]}>{t('wallet.useWords', 'Use my 12 words')}</Text>
              </Pressable>
              <Pressable onPress={() => navigation.navigate('WalletEncryption', { newSet: Date.now() })} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button">
                <Feather name="plus" size={15} color={c.textPrimary} /><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('wallet.makeWords', 'Make my 12 words')}</Text>
              </Pressable>
            </View>
          </Glass>
        </ScrollView>
      ) : (<>
        {/* The coins — the same strip as the Library's folders: + first, chips of the same size. */}
        <View style={s.barWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} keyboardShouldPersistTaps="handled">
            {!searching && (
              <Pressable onPress={() => setSheet('add')} style={({ pressed }) => [s.add, { borderColor: c.border }, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={t('wallet.addTitle', 'Add a coin or token')}>
                <Feather name="plus" size={18} color={c.textSecondary} />
              </Pressable>
            )}
            {list.map(a => {
              const on = a.id === sel?.id;
              return (
                <Pressable key={a.id} onPress={() => { setSelId(a.id); if (searching) setQ(null); }}
                  style={({ pressed }) => [s.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : c.bgElevated }, pressed && { opacity: 0.8 }]}
                  accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={a.kind === 'coin' ? a.name : `${a.symbol} · ${netName(a.chain)}`}>
                  <CoinMark asset={a} size={20} c={c} />
                  <Text style={[s.chipTxt, { color: on ? c.accent : c.textPrimary }]} numberOfLines={1}>{a.kind === 'coin' ? a.name : a.symbol}</Text>
                </Pressable>
              );
            })}
            {searching && !list.length && !more.length && <Text style={{ color: c.textGhost, fontSize: 13 }}>{t('wallet.noMatch', 'Nothing by that name')}</Text>}
          </ScrollView>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + TAB_BAR_H + 30, gap: 14 }}
          refreshControl={<RefreshControl refreshing={busy} onRefresh={() => refresh(true)} tintColor={c.accent} />} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {!!more.length && (
            <View style={{ gap: 6 }}>
              <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.canAdd', 'Can be added')}</Text>
              {more.map(a => (
                <Pressable key={a.id} onPress={() => setSheet({ add: q })} style={({ pressed }) => [st.menuRow, { borderColor: c.border, backgroundColor: c.bgElevated }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                  <CoinMark asset={a} size={26} c={c} />
                  <Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }} numberOfLines={1}>{a.kind === 'coin' ? a.name : t('wallet.onNet', '{{name}} on {{net}}', { name: a.symbol, net: netName(a.chain) })}</Text>
                  <Feather name="plus" size={18} color={c.accent} />
                </Pressable>
              ))}
            </View>
          )}

          {!!sel && (
            <Glass c={c} strong tint={tint} flow={[0.24, 0.15]} style={{ padding: 18, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <CoinMark asset={sel} size={36} c={c} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.coinName, { color: c.textPrimary }]} numberOfLines={1}>{sel.kind === 'coin' ? sel.name : `${sel.name} · ${netName(sel.chain)}`}</Text>
                  <Pressable onPress={() => copy(address, t('wallet.addressCopied', 'Address copied'))} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole="button" accessibilityLabel={t('wallet.copyAddress', 'Copy the address')}>
                    <MiddleText text={address} size={12} style={{ color: c.textSecondary }} after={<Feather name="copy" size={12} color={c.textGhost} />} />
                  </Pressable>
                </View>
              </View>
              {bal?.private ? (
                <Text style={[st.small, { color: c.textSecondary }]}>{t('wallet.privateShort', 'Balance not shown here yet — receive here; open the same wallet in {{apps}}.', { apps: ch.elsewhere })}</Text>
              ) : (
                <View>
                  {held == null && !bal?.error && !bal?.scanning ? <Skel c={c} style={{ height: 38, width: '60%', borderRadius: 10 }} /> : (
                    // Round 100: a long number shrinks, the ticker always stays; dollars below.
                    <View style={s.balRow}>
                      <Text style={[s.balance, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.45}>{held != null ? fmtAmount(held, bal.decimals) : '—'}</Text>
                      <Text style={[s.ticker, { color: c.textSecondary }]}>{sel.symbol}</Text>
                    </View>
                  )}
                  {amountNum != null && price != null && <Text style={[s.usd, { color: c.textSecondary }]}>≈ {money(amountNum * price)}</Text>}
                  {ch?.scan && <XmrSync c={c} t={t} net={sel.chain} refreshKey={refreshKey} waiting={bal?.waiting || 0n} onSynced={() => { balancesOf([sel], pub).then(b => setBals(x => ({ ...x, ...b }))).catch(() => {}); setLiveKey(k => k + 1); }} />}
                  {/* Round 107: "what does even pulling down mean? I cant pull it down on web" — a button. */}
                  {/* Round 110: "Try again" inside the same line — no box, nothing moves ("more compact … without
                      shifting layout"). */}
                  {!!bal?.error && (
                    <Text style={[st.small, { color: c.warning }]} numberOfLines={1}>
                      {t('wallet.rpcDown4', '{{net}} could not be reached.', { net: netName(sel.chain) })}{' '}
                      <Text onPress={busy ? undefined : () => refresh(true)} style={{ color: c.accent, fontWeight: '700', opacity: busy ? 0.5 : 1 }} accessibilityRole="button">{t('wallet.tryAgain', 'Try again')}</Text>
                    </Text>
                  )}
                </View>
              )}
              <View style={s.actions}>
                <RoundAction c={c} icon="arrow-down-left" label={t('wallet.receive', 'Receive')} onPress={() => setSheet('receive')} />
                <RoundAction c={c} icon="arrow-up-right" label={t('wallet.send', 'Send')} disabled={!ch?.send} onPress={() => setSheet('send')} />
                {ch?.seed25
                  ? <RoundAction c={c} icon="key" label={t('wallet.keys', 'Keys')} onPress={() => setSheet('more')} />
                  : <RoundAction c={c} icon="refresh-cw" label={t('wallet.refresh', 'Refresh')} onPress={() => refresh(true)} />}
                <RoundAction c={c} icon="copy" label={t('wallet.copy', 'Copy')} onPress={() => copy(address, t('wallet.addressCopied', 'Address copied'))} />
              </View>
            </Glass>
          )}

          {!!sel?.gecko && (
            <Glass c={c} tint={tint} flow={[0.15, 0.08]} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              <HoldingsCard key={sel.id} c={c} t={t} gecko={sel.gecko} amount={bal?.private ? null : amountNum} spot={spot} tint={tint} refreshKey={refreshKey} />
            </Glass>
          )}

          {!!sel && !bal?.private && (
            <Glass c={c} tint={tint} flow={sel?.gecko ? [0.08, 0.02] : [0.15, 0.04]} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
              <ActivityList key={`${sel.id}:${pub.setId}`} c={c} t={t} asset={sel} pub={pub} refreshKey={refreshKey + liveKey} />
            </Glass>
          )}
        </ScrollView>
      </>)}

      {sheet === 'receive' && !!pub && !!sel && <ReceiveSheet c={c} t={t} asset={sel} pub={pub} onClose={() => setSheet(null)} copy={copy} />}
      {sheet === 'send' && !!pub && !!sel && <SendSheet c={c} t={t} asset={sel} pub={pub} initial={payInit && payInit.n === payN ? payInit : null} onClose={() => { setSheet(null); setPayInit(null); }} onSent={() => { setSheet(null); setTimeout(() => refresh(true), 1500); }} />}
      {sheet === 'more' && !!pub && !!sel && (
        <MoreSheet c={c} t={t} asset={sel} pub={pub} onClose={() => setSheet(null)} copy={copy} onPhrase12={phrase12} onManageSets={manageSets}
          onRemoveAsset={async (a) => { await removeAsset(a.id); setSelId('sol'); setSheet(null); }} />
      )}
      {(sheet === 'add' || sheet?.add != null) && !!pub && (
        <AddSheet c={c} t={t} shownIds={assets.map(a => a.id)} initialQuery={sheet?.add || ''} onClose={() => setSheet(null)}
          onAdded={(a) => { setSheet(null); setQ(null); setSelId(a.id); }} />
      )}
      {sheet === 'enter' && <EnterWordsSheet c={c} t={t} onClose={() => setSheet(null)} />}
    </View>
  );
}

/** At once: the shape of the wallet while its public part is read (round 99). */
function WalletSkeleton({ c }) {
  return (
    <View accessibilityLabel="…">
      <View style={[s.barWrap, s.row, { flexDirection: 'row' }]}>
        <Skel c={c} style={{ width: 38, height: 38, borderRadius: 19 }} />
        {[92, 104, 108].map((w, i) => <Skel key={i} c={c} style={{ width: w, height: 38, borderRadius: 19 }} />)}
      </View>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <View style={[s.skelCard, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Skel c={c} style={{ width: 36, height: 36, borderRadius: 18 }} />
            <View style={{ gap: 6, flex: 1 }}><Skel c={c} style={{ width: '40%', height: 14 }} /><Skel c={c} style={{ width: '60%', height: 11 }} /></View>
          </View>
          <Skel c={c} style={{ width: '55%', height: 38, borderRadius: 10 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            {[0, 1, 2, 3].map(i => <Skel key={i} c={c} style={{ width: 46, height: 46, borderRadius: 23 }} />)}
          </View>
        </View>
        <View style={[s.skelCard, { borderColor: c.border, backgroundColor: c.bgElevated, height: 230 }]} />
      </View>
    </View>
  );
}

// The strip matches the Library's FolderBar (38 high, radius 19, 8 apart, 16 from the edges).
const s = StyleSheet.create({
  barWrap: { paddingVertical: 6 },
  row: { gap: 8, paddingHorizontal: 16, alignItems: 'center' },
  add: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingLeft: 9, paddingRight: 14, borderRadius: 19, borderWidth: 1, maxWidth: 200 },
  chipTxt: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 12, marginLeft: 4 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: 0 },
  coinName: { fontSize: 15, fontWeight: '600' },
  addr: { fontSize: 12.5, marginTop: 2 },
  balRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  balance: { fontSize: 34, fontWeight: '700', letterSpacing: -0.5, flexShrink: 1 },
  ticker: { fontSize: 18, fontWeight: '600', flexShrink: 0 },
  usd: { fontSize: 14, marginTop: 2 },
  privateTitle: { fontSize: 17, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 4, marginTop: 2 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 11 },
  actTxt: { flex: 1, fontSize: 14 },
  skelCard: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 14 },
});
