/**
 * RECEIVE and SEND (round 98; redrawn in round 100).
 *   Receive  the QR code with the Vexyline mark; Monero / Wownero: a NEW address any time, or a
 *            room's own address — rooms picked from a searchable list with their pictures.
 *   Send     to · amount · (review) the details as plain rows in the sheet — the network fee at
 *            Slow / Normal / Fast, each priced before signing · it is you (SecretGate) · sending ·
 *            sent: what went where, the transaction ID to copy, the explorer.
 *   Your own address pasted: "this is your own address" (not "not an address for this network").
 *   A network's error (no gas, …) is shown in words, all of it.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, Linking, ActivityIndicator, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../../theme';
import Logo from '../../components/brand/Logo';
import BottomSheet from '../../components/ui/BottomSheet';
import { SheetHead } from '../../components/sheets/EntitySheetKit';
import QrCode from '../../components/servers/QrCode';
import QrScanner from '../../components/servers/QrScanner';
import CoinMark from '../../components/wallet/CoinMark';
import SecretGate from '../../components/wallet/SecretGate';
import AssistantAvatar from '../../components/assistants/AssistantAvatar';
import { gl, ws as st } from '../../components/wallet/WalletKit';
import { notify } from '../../ui/notifyStore';
import * as W from '../../services/wallet/walletStore';
import { chainOf, readPayment, paymentUri, shortAddress, addressOk, addressOf, isEvm } from '../../services/wallet/chains';
import { sendSol, sendToken, solSpeeds, priorityLamports, solFee, associatedTokenAccount } from '../../services/wallet/solana';
import { evmQuote, evmSendQuote, toUnits, fromUnits, friendlyEvmError } from '../../services/wallet/evm';
import { buildXmr, broadcastXmr } from '../../services/wallet/xmr/wallet';
import { evmNet } from '../../services/wallet/evmNets';
import { balancesOf } from '../../services/wallet/balances';
import { nodesOf } from '../../services/wallet/networks';
import { rememberSent } from '../../services/wallet/activity';
import { fmtAmount } from '../../services/wallet/format';
import { COINS, customCoins, netName } from '../../services/wallet/assets';
import { base58 } from '@scure/base';
import { isUtxo, utxoRates, buildUtxo, sendUtxo } from '../../services/wallet/utxo';
import { hdSpendable } from '../../services/wallet/utxoHd';
import { shareText } from '../../services/media/shareText';

const EMPTY = [];
const nativeOf = (chain) => COINS.find(x => x.id === chain) || customCoins().find(x => x.id === chain);
const SOL_LIMIT = { coin: 1400, token: 60000 };

// ── Receive ──
export function ReceiveSheet({ c, t, asset, pub, onClose, copy }) {
  const theme = useTheme();
  const ch = chainOf(asset.chain);
  const [extra, setExtra] = useState(null);      // { index, address, label }
  const [picking, setPicking] = useState(false);
  const addr = extra?.address || addressOf(asset, pub);
  const uri = asset.kind === 'coin' ? paymentUri(asset.chain, addr) : asset.kind === 'spl' ? `solana:${addr}?spl-token=${asset.address}` : addr;
  const what = asset.kind === 'coin' ? asset.symbol : t('wallet.tokenOn', '{{token}} on {{net}}', { token: asset.symbol, net: netName(asset.chain) });
  const fresh = async () => { const r = await W.freshAddress(asset.chain); if (r) setExtra({ ...r, label: t('wallet.newAddrN', 'New address · {{n}}', { n: r.index }) }); };
  const forRoom = async (room) => {
    setPicking(false);
    const r = await W.roomAddress(asset.chain, room.id);
    if (r) setExtra({ ...r, label: t('wallet.forRoom', 'For “{{room}}” — address {{n}}', { room: room.title, n: r.index }) });
  };
  if (picking) return <RoomPicker c={c} t={t} onClose={() => setPicking(false)} onPick={forRoom} />;
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.86} eager header={<SheetHead c={c} t={t} title={t('wallet.receiveTitle', 'Receive {{coin}}', { coin: asset.symbol })} />}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <View style={[gl.qrWrap, { borderColor: c.border }]}><QrCode value={uri} size={232} mark={<Logo size={34} colors={{ mark: '#F4F5F8', accent: theme.colors.accent }} />} /></View>
          <Text style={[st.small, { color: c.textSecondary, textAlign: 'center' }]}>{extra?.label || t('wallet.mainAddress', 'Your {{coin}} address', { coin: ch.name })}</Text>
        </View>
        <Pressable onPress={() => copy(addr, t('wallet.addressCopied', 'Address copied'))} style={[st.addrBox, { borderColor: c.border, backgroundColor: c.bgElevated }]} accessibilityRole="button">
          <Text selectable style={[st.mono, { color: c.textPrimary }]}>{addr}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Pressable onPress={() => copy(addr, t('wallet.addressCopied', 'Address copied'))} style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent }]} accessibilityRole="button">
            <Feather name="copy" size={15} color={c.bgBase} /><Text style={[st.btnTxt, { color: c.bgBase }]}>{t('common.copy', 'Copy')}</Text>
          </Pressable>
          <Pressable onPress={() => shareText(addr)} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button">
            <Feather name="share-2" size={15} color={c.textPrimary} /><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('common.share', 'Share')}</Text>
          </Pressable>
          {ch.rooms && (<>
            <Pressable onPress={fresh} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button">
              <Feather name="refresh-cw" size={15} color={c.textPrimary} /><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('wallet.newAddress', 'New address')}</Text>
            </Pressable>
            <Pressable onPress={() => setPicking(true)} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button">
              <Feather name="hash" size={15} color={c.textPrimary} /><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('wallet.forARoom', 'For a room')}</Text>
            </Pressable>
            {!!extra && (
              <Pressable onPress={() => setExtra(null)} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button">
                <Feather name="x" size={15} color={c.textPrimary} /><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('wallet.mainInstead', 'Main address')}</Text>
              </Pressable>
            )}
          </>)}
        </View>
        <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.receiveHint3', 'Only {{what}} to this address.', { what })}</Text>
      </ScrollView>
    </BottomSheet>
  );
}

/** Rooms with their pictures and a search — like Forward. */
function RoomPicker({ c, t, onClose, onPick }) {
  const rooms = useSelector(s => s.rooms?.rooms || EMPTY);
  const contacts = useSelector(s => s.contacts?.contacts || EMPTY);
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const byId = new Map(contacts.filter(x => x.type === 'assistant').map(a => [a.id, a]));
    const s = q.trim().toLowerCase();
    return rooms.filter(r => !r.isArchived && !r.deletedAt && !r.draft).map(r => {
      const a = byId.get(r.assistantId);
      return { id: r.id, title: r.title || a?.name || t('room.untitled', 'Room'), e2e: !!r.e2e, avatar: a, sub: a ? t('wallet.withX', 'with {{name}}', { name: a.name }) : r.e2e ? t('wallet.encryptedRoom', 'encrypted room') : '' };
    }).filter(r => !s || `${r.title} ${r.sub}`.toLowerCase().includes(s));
  }, [rooms, contacts, q, t]);
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.86} eager avoidKeyboard header={<SheetHead c={c} t={t} title={t('wallet.pickRoomTitle', 'An address for a room')} onBack={onClose} />}>
      <View style={[st.inputRow, { borderColor: c.border, backgroundColor: c.bgElevated, marginHorizontal: 16, marginBottom: 8 }]}>
        <Feather name="search" size={15} color={c.textGhost} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('forward.search', 'Search by name')} placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]} autoCorrect={false} />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={[st.small, { color: c.textGhost, marginBottom: 6 }]}>{t('wallet.pickRoom2', 'A room gets its own address — payments there are not linked to your others.')}</Text>
        {list.map(r => (
          <Pressable key={r.id} onPress={() => onPick(r)} style={({ pressed }) => [p.roomRow, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            {r.avatar
              ? <AssistantAvatar icon={r.avatar.avatarIcon || 'zap'} color={r.avatar.avatarColor || c.llm} uri={r.avatar.avatarUri} size={38} />
              : <View style={[p.roomIcon, { backgroundColor: c.bgElevated }]}><Feather name={r.e2e ? 'lock' : 'message-square'} size={16} color={c.textSecondary} /></View>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: c.textPrimary }} numberOfLines={1}>{r.title}</Text>
              {!!r.sub && <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={1}>{r.sub}</Text>}
            </View>
            <Feather name="chevron-right" size={16} color={c.textGhost} />
          </Pressable>
        ))}
        {!list.length && <Text style={[st.small, { color: c.textGhost, textAlign: 'center', paddingVertical: 16 }]}>{t('forward.none', 'Nothing matches.')}</Text>}
      </ScrollView>
    </BottomSheet>
  );
}

// ── Send ──
function Line({ c, k, v, strong, mono, onPress }) {
  const body = (
    <View style={p.line}>
      <Text style={[p.lk, { color: c.textSecondary }]}>{k}</Text>
      <Text style={[p.lv, { color: c.textPrimary, fontWeight: strong ? '700' : '500' }, mono && st.mono]} numberOfLines={1}>{v}</Text>
      {!!onPress && <Feather name="copy" size={13} color={c.textGhost} />}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button">{body}</Pressable> : body;
}

export function SendSheet({ c, t, asset, pub, initial = null, onClose, onSent }) {
  const chain = asset.chain;
  const native = nativeOf(chain);
  const own = addressOf(asset, pub);
  const coin = asset.kind === 'coin';
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [step, setStep] = useState('form');       // form | review | gate | sending | done
  const [bal, setBal] = useState(null);
  const [nbal, setNbal] = useState(null);
  const [scan, setScan] = useState(false);
  const [refs, setRefs] = useState([]);
  const [quote, setQuote] = useState(null);       // { fees: { slow, normal, fast }, ... } — EVM or Solana
  const [speed, setSpeed] = useState('normal');
  const [sweep, setSweep] = useState(false);       // Monero's "Max": everything, less the exact fee
  const [sent, setSent] = useState(null);         // { id, fee }
  const [err, setErr] = useState(null);
  useEffect(() => {
    balancesOf(asset.id === native?.id ? [asset] : [asset, native].filter(Boolean), pub).then(b => {
      setBal(b[asset.id]?.amount != null ? b[asset.id] : null);
      setNbal(b[native?.id]?.amount ?? null);
    }).catch(() => {});
  }, [asset, native, pub]);
  const decimals = bal?.decimals ?? asset.decimals;
  const dest = to.trim();
  const mine = !!dest && dest.toLowerCase() === String(own).toLowerCase();
  const toOk = addressOk(chain, dest) && !mine;
  const units = toUnits(amount, decimals);
  const fee = quote?.fees?.[speed] ?? (chain === 'sol' ? 5000n : null);
  const enough = units != null && bal != null && (coin ? units + (sweep ? 0n : (fee || 0n)) <= bal.amount : units <= bal.amount && (nbal == null || fee == null || fee <= nbal));
  const ready = toOk && units != null && units > 0n && enough;
  const sym = asset.symbol;
  const nSym = native?.symbol || '';

  // Round 112: "when I clicked review it didn't react in any way" — busy at once, saying what it does.
  const [busy, setBusy] = useState(null);
  const [busyPct, setBusyPct] = useState(null);   // round 113: how far the host's output list is
  const onStep = (x, p) => { setBusy(x); setBusyPct(p?.top ? Math.min(99, Math.floor((p.have / p.top) * 100)) : null); };
  const review = async () => {
    if (busy) return;
    setErr(null); setBusy('start');
    try {
      if (chain === 'sol') {
        const all = await W.wallets();
        const base = await solFee(all.sol, dest).catch(() => 5000n);
        const writable = coin ? [own, dest] : [base58.encode(associatedTokenAccount(base58.decode(own), base58.decode(asset.address)))];
        const sp = await solSpeeds(writable, coin ? SOL_LIMIT.coin : SOL_LIMIT.token);
        const rent = coin ? 0n : 2039280n;   // a token account for the receiver, at most
        setQuote({ sol: sp, rent, fees: { slow: base + rent, normal: base + rent + priorityLamports(sp.normal), fast: base + rent + priorityLamports(sp.fast) } });
      } else if (chain === 'xmr' || chain === 'wow') {
        // Round 101: built and signed on this device (nothing leaves it until Send) — the fee is exact.
        // Round 102: Wownero the same way (its own engine).
        const b = await buildXmr({ net: chain, to: dest, amount: units, sweep, speed, onStep });
        if (sweep) setAmount(fromUnits(b.amount, decimals));
        setQuote({ xmr: { [speed]: b }, fees: b.fees });
      } else if (isUtxo(chain)) {
        // Round 107: Bitcoin / Litecoin — built and signed here at each speed (nothing leaves until Send).
        const all = await W.wallets();
        const rates = await utxoRates(chain);
        // Round 116: the coins on every used address of the account, each signed with its own key.
        const { utxos, signers } = await hdSpendable(chain, pub[chain], all[chain]);
        const built = {};
        for (const k of ['slow', 'normal', 'fast']) built[k] = await buildUtxo({ net: chain, account: all[chain], to: dest, amount: units, rate: rates[k], sweep, utxos, signers });
        if (sweep) setAmount(fromUnits(built[speed].amount, decimals));
        setQuote({ utxo: built, rates, fees: { slow: built.slow.fee, normal: built.normal.fee, fast: built.fast.fee } });
      } else if (isEvm(chain)) {
        const all = await W.wallets();
        setQuote(await evmQuote(nodesOf(chain), all.evm, { to: dest, amount: units, token: coin ? null : asset.address }));
      }
      setStep('review');
    } catch (e) { setErr(explain(e)); } finally { setBusy(null); setBusyPct(null); }
  };
  const busyText = busy === 'chain' && busyPct != null ? t('wallet.busy.chainPct', 'Reading the chain… {{pct}}%', { pct: busyPct })
    : busy === 'chain' ? t('wallet.busy.chain', 'Reading the chain…')
    : busy === 'fee' ? t('wallet.busy.fee', 'Asking the network fee…')
    : busy === 'ring' ? t('wallet.busy.ring', 'Choosing the outputs it mixes with…')
    : t('wallet.busy.start', 'Preparing…');
  const explain = (e) => {
    if (e?.code === 'funds' && isUtxo(chain)) return t('wallet.err.utxoFunds', 'Not enough {{coin}} for this amount and the network fee.', { coin: sym });
    if (e?.code === 'funds') return t('wallet.err.cnFunds', 'Not enough spendable {{coin}} for this amount and the fee (what just arrived waits about 20 minutes).', { coin: sym });
    if (e?.code === 'no_host') return t('wallet.xmr.noHost3', 'Connect to your Vexyline host first.');
    if (e?.code === 'dist_slow') return t('wallet.err.distSlow', 'Your host is still reading the {{net}} chain for payments — try again in a few minutes.', { net: netName(chain) });
    if (e?.code === 'stale') return t('wallet.err.stale', 'This wallet’s record of one of its coins does not match the chain. Use Scan from a block before you received it, then try again.');
    if (e?.code === 'rejected' || /server\.chain\.rejected/.test(String(e?.key || ''))) return t('wallet.err.rejected', 'The network refused it: {{why}}', { why: e.reason || e.message });
    const k = friendlyEvmError(e);
    if (k === 'fee') return t('wallet.err.fee', 'Not enough {{coin}} for the network fee. Add a little {{coin}} to this wallet first.', { coin: nSym });
    if (k === 'balance') return t('wallet.err.balance', 'Not enough {{coin}} for this amount.', { coin: sym });
    if (k === 'pending') return t('wallet.err.pending', 'An earlier payment from this wallet is still waiting — try again in a minute.');
    if (k === 'network') return t('wallet.err.network', '{{net}} could not be reached. Try again.', { net: netName(chain) });
    return String(e?.message || e);
  };
  const send = async () => {
    setStep('sending');
    try {
      const all = await W.wallets();
      let id;
      if (chain === 'sol') {
        const budget = quote?.sol?.[speed] || null;
        id = coin ? await sendSol(all.sol, dest, units, refs, budget) : await sendToken(all.sol, dest, asset.address, units, decimals, refs, budget);
      } else if (chain === 'xmr' || chain === 'wow') {
        const b = quote?.xmr?.[speed] || await buildXmr({ net: chain, to: dest, amount: units, sweep, speed });
        id = await broadcastXmr(b, { to: dest, net: chain });
        if (sweep) setAmount(fromUnits(b.amount, decimals));
        setSent({ id, fee: b.fee }); setStep('done');
        return;
      } else if (isUtxo(chain)) {
        const b = quote.utxo[speed];
        // The API answers with the transaction's ID; if it answers anything else, the one signed here.
        const got = await sendUtxo(chain, b.hex);
        id = /^[0-9a-f]{64}$/i.test(String(got || '').trim()) ? String(got).trim().toLowerCase() : b.id;
        if (sweep) setAmount(fromUnits(b.amount, decimals));
        await rememberSent({ id, chain, assetId: asset.id, to: dest, amount: b.amount, fee: b.fee });
        setSent({ id, fee: b.fee }); setStep('done');
        return;
      } else {
        id = await evmSendQuote(nodesOf(chain), evmNet(chain).chainId, all.evm, quote, speed);
      }
      await rememberSent({ id, chain, assetId: asset.id, to: dest, amount: units, fee });
      setSent({ id, fee }); setStep('done');
    } catch (e) {
      const why = explain(e);
      notify({ kind: 'error', icon: 'alert-triangle', text: t('wallet.sendFailed', 'Not sent: {{why}}', { why }) });
      setErr(why); setStep('review');
    }
  };
  const max = () => {
    if (!bal) return;
    if (chain === 'xmr' || chain === 'wow' || isUtxo(chain)) { setSweep(true); setAmount(fromUnits(bal.amount, decimals)); return; }
    const m = coin ? bal.amount - (fee || 0n) : bal.amount; setAmount(m > 0n ? fromUnits(m, decimals) : '0');
  };
  const sameToken = (tok) => (coin ? !tok : !tok || String(tok).toLowerCase() === String(asset.address).toLowerCase());
  const fit = (q) => (isUtxo(chain) ? q.chain === chain : chain === 'sol' ? q.chain === 'sol' && sameToken(q.token)
    : q.chain === 'evm' && sameToken(q.token) && (!q.chainId || q.chainId === evmNet(chain)?.chainId));
  const take = (q) => {
    setTo(q.address); setRefs(q.refs || []);
    if (q.units) setAmount(fromUnits(BigInt(q.units), decimals));
    else if (q.amount && (coin || q.token)) setAmount(q.amount);
  };
  // Round 120: opened from a checkout's invoice — its address, amount and reference filled in.
  useEffect(() => { if (initial && fit(initial)) take(initial); }, [initial]);
  const explorer = sent && chainOf(chain)?.explorer ? chainOf(chain).explorer(sent.id) : null;
  const copyId = () => { Clipboard.setStringAsync(sent.id).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('common.copied', 'Copied') }); };
  const back = step === 'review' ? () => setStep('form') : step === 'gate' ? () => setStep('review') : null;

  return (
    <BottomSheet visible onClose={onClose} snapTo={0.86} eager avoidKeyboard={step !== 'gate'} header={<SheetHead c={c} t={t} title={step === 'done' ? t('wallet.sent', 'Sent') : t('wallet.sendTitle2', 'Send {{coin}}', { coin: sym })} onBack={back} />}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {step === 'form' && (<>
          <Text style={[st.label, { color: c.textSecondary }]}>{t('wallet.to', 'To')}</Text>
          <View style={[st.inputRow, { borderColor: to && !toOk ? c.danger : c.border, backgroundColor: c.bgElevated }]}>
            <TextInput value={to} onChangeText={(v) => { setTo(v); setRefs([]); }} autoCapitalize="none" autoCorrect={false} placeholder={t('wallet.toPlaceholder2', 'A {{net}} address', { net: netName(chain) })} placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]} />
            <Pressable onPress={() => Clipboard.getStringAsync().then(x => { const q = readPayment(x); if (q && fit(q)) take(q); else { setTo(String(x || '').trim()); setRefs([]); } }).catch(() => {})} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('wallet.paste', 'Paste')}><Feather name="clipboard" size={17} color={c.textSecondary} /></Pressable>
            <Pressable onPress={() => setScan(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('wallet.scan', 'Scan a QR code')}><Feather name="maximize" size={17} color={c.textSecondary} /></Pressable>
          </View>
          {mine && <Text style={[st.small, { color: c.warning }]}>{t('wallet.ownAddress', 'That is this wallet’s own address.')}</Text>}
          {!!to && !mine && !toOk && <Text style={[st.small, { color: c.danger }]}>{t('wallet.badAddress2', 'That is not a {{net}} address.', { net: netName(chain) })}</Text>}
          <Text style={[st.label, { color: c.textSecondary }]}>{t('wallet.amount', 'Amount')}</Text>
          <View style={[st.inputRow, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
            <TextInput value={amount} onChangeText={(v) => { setSweep(false); setAmount(v.replace(',', '.')); }} keyboardType="decimal-pad" placeholder="0.0" placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary, fontSize: 20 }]} />
            <Text style={{ color: c.textSecondary, fontWeight: '600' }}>{sym}</Text>
            <Pressable onPress={max} hitSlop={8} style={[st.maxBtn, { borderColor: c.border }]} accessibilityRole="button"><Text style={{ fontSize: 12, fontWeight: '700', color: c.accent }}>{t('wallet.max', 'Max')}</Text></Pressable>
          </View>
          <Text style={[st.small, { color: units != null && bal != null && !enough ? c.danger : c.textGhost }]}>
            {bal == null ? t('wallet.balanceUnknown', 'Balance: …') : t('wallet.available2', 'Available: {{n}} {{coin}}', { n: fmtAmount(bal.amount, decimals), coin: sym })}
            {!coin && nbal != null ? `  ·  ${t('wallet.forFees', 'for fees: {{n}} {{coin}}', { n: fmtAmount(nbal, native.decimals), coin: nSym })}` : ''}
          </Text>
          {!!err && <Text style={[st.small, { color: c.danger }]} selectable>{err}</Text>}
          <Pressable onPress={ready && !busy ? review : undefined} style={[st.btn, st.wide, { backgroundColor: ready ? c.accent : c.bgElevated, borderColor: ready ? c.accent : c.border, opacity: busy ? 0.85 : 1 }]} accessibilityRole="button" accessibilityState={{ disabled: !ready || !!busy, busy: !!busy }}>
            {busy ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color={c.bgBase} />
                <Text style={[st.btnTxt, { color: c.bgBase }]} numberOfLines={1}>{busyText}</Text>
              </View>
            ) : <Text style={[st.btnTxt, { color: ready ? c.bgBase : c.textGhost }]}>{t('wallet.review', 'Review')}</Text>}
          </Pressable>
        </>)}

        {step === 'review' && (<>
          {/* Plain rows in the sheet — the same look as the sheet's other layers (no boxed card). */}
          <View style={p.hero}>
            <CoinMark asset={asset} size={40} c={c} />
            <Text style={[p.heroAmt, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{amount} {sym}</Text>
            <Text style={{ fontSize: 13, color: c.textSecondary }}>{t('wallet.toX', 'to {{who}}', { who: shortAddress(dest, 6) })}</Text>
          </View>
          <View style={[p.rows, { borderColor: c.border }]}>
            <Line c={c} k={t('wallet.network', 'Network')} v={netName(chain)} />
            <Line c={c} k={t('wallet.to', 'To')} v={shortAddress(dest, 8)} mono />
            {!!refs.length && <Line c={c} k={t('wallet.request', 'Payment request')} v={t('wallet.withRef', 'reference included')} />}
          </View>
          <Text style={[st.label, { color: c.textSecondary }]}>{t('wallet.feeSpeed', 'Network fee')}</Text>
          <View style={p.speeds} accessibilityRole="radiogroup">
            {['slow', 'normal', 'fast'].map(k => (
              <Pressable key={k} onPress={() => { setSpeed(k); if (sweep && quote?.utxo?.[k]) setAmount(fromUnits(quote.utxo[k].amount, decimals)); }} style={[p.speed, { borderColor: speed === k ? c.accent : c.border, backgroundColor: speed === k ? c.accentMuted : c.bgElevated }]} accessibilityRole="radio" accessibilityState={{ checked: speed === k }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: speed === k ? c.accent : c.textPrimary }}>{{ slow: t('wallet.slow', 'Slow'), normal: t('wallet.normal', 'Normal'), fast: t('wallet.fast', 'Fast') }[k]}</Text>
                <Text style={{ fontSize: 11.5, color: c.textSecondary }} numberOfLines={1}>{quote?.fees?.[k] != null ? `${fmtAmount(quote.fees[k], native.decimals, 7)} ${nSym}` : '—'}</Text>
              </Pressable>
            ))}
          </View>
          {chain === 'sol' && !coin && <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.ataNote2', 'Includes up to 0.002 SOL to open {{coin}} for the receiver, only if they never held it.', { coin: sym })}</Text>}
          {coin && <Line c={c} k={t('wallet.total', 'Total')} v={`${fmtAmount((units || 0n) + (fee || 0n), decimals, 9)} ${sym}`} strong />}
          {!!err && <Text style={[st.small, { color: c.danger }]} selectable>{err}</Text>}
          <Pressable onPress={() => { setErr(null); setStep('gate'); }} style={[st.btn, st.wide, { backgroundColor: c.accent, borderColor: c.accent, marginTop: 4 }]} accessibilityRole="button">
            <Feather name="arrow-up-right" size={16} color={c.bgBase} /><Text style={[st.btnTxt, { color: c.bgBase }]}>{t('wallet.sendNow', 'Send now')}</Text>
          </Pressable>
        </>)}

        {step === 'gate' && (
          <SecretGate c={c} t={t} icon="arrow-up-right" danger title={t('wallet.sendConfirmTitle2', 'Send {{amount}} {{coin}}?', { amount, coin: sym })}
            body={t('wallet.sendConfirmBody', 'To {{to}}. A sent payment cannot be taken back.', { to: shortAddress(dest, 6) })} cta={t('wallet.send', 'Send')} onOpen={send} />
        )}
        {step === 'sending' && <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}><ActivityIndicator color={c.accent} /><Text style={{ color: c.textSecondary }}>{t('wallet.sending', 'Sending…')}</Text></View>}

        {step === 'done' && (<>
          <View style={p.hero}>
            <View style={[p.okRing, { borderColor: `${c.accent}55`, backgroundColor: `${c.accent}1A` }]}>
              <View style={[p.ok, { backgroundColor: c.accent }]}><Feather name="check" size={26} color={c.bgBase} /></View>
            </View>
            <Text style={[p.heroAmt, { color: c.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit>{amount} {sym}</Text>
            <Text style={{ fontSize: 13, color: c.textSecondary }}>{t('wallet.onItsWay', 'On its way to {{who}}', { who: shortAddress(dest, 6) })}</Text>
          </View>
          <View style={[p.rows, { borderColor: c.border }]}>
            <Line c={c} k={t('wallet.network', 'Network')} v={netName(chain)} />
            {sent?.fee != null && <Line c={c} k={t('wallet.fee', 'Network fee')} v={`${fmtAmount(sent.fee, native.decimals, 7)} ${nSym}`} />}
            <Line c={c} k={t('wallet.act.id', 'Transaction ID')} v={shortAddress(sent?.id, 10)} mono onPress={copyId} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {!!explorer && (
              <Pressable onPress={() => Linking.openURL(explorer).catch(() => {})} style={[st.btn, { flex: 1, borderColor: c.border }]} accessibilityRole="link">
                <Feather name="external-link" size={15} color={c.accent} /><Text style={[st.btnTxt, { color: c.accent }]}>{t('wallet.explorer', 'Explorer')}</Text>
              </Pressable>
            )}
            <Pressable onPress={onSent} style={[st.btn, { flex: 1, backgroundColor: c.accent, borderColor: c.accent }]} accessibilityRole="button"><Text style={[st.btnTxt, { color: c.bgBase }]}>{t('common.done', 'Done')}</Text></Pressable>
          </View>
        </>)}
      </ScrollView>
      <QrScanner visible={scan} onClose={() => setScan(false)} t={t} read={(data) => readPayment(data)} notOurs={t('wallet.scanNotAddress', 'That code is not a wallet address.')} caption={t('wallet.scanCaption', 'Point at a wallet address or a payment QR code.')}
        onScan={(q) => { setScan(false); if (fit(q)) take(q); else notify({ kind: 'error', icon: 'alert-triangle', text: t('wallet.wrongChain3', 'That code is for another coin or network, not {{coin}} on {{net}}.', { coin: sym, net: netName(chain) }) }); }} />
    </BottomSheet>
  );
}

const p = StyleSheet.create({
  roomRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  roomIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  heroAmt: { fontSize: 28, fontWeight: '700', letterSpacing: -0.4, maxWidth: '100%' },
  rows: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  lk: { fontSize: 14 },
  lv: { flex: 1, fontSize: 14, textAlign: 'right' },
  speeds: { flexDirection: 'row', gap: 8 },
  speed: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 9, paddingHorizontal: 8, alignItems: 'center', gap: 2, minHeight: 52 },
  okRing: { width: 84, height: 84, borderRadius: 42, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ok: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
