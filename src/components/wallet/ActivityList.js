/**
 * ACTIVITY (round 100) for every coin and token. A row: in / out / failed, the amount, when. Tapped,
 * it opens in place: the transaction ID, the other side, the network fee, the status — each
 * copyable — and "See in explorer" (it no longer jumps to the explorer straight away).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Linking, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { activityOf, pendingWords, absAmount } from '../../services/wallet/activity';
import { chainOf, shortAddress, explorerAddress, addressOf } from '../../services/wallet/chains';
import { fmtAmount, openShade } from '../../services/wallet/format';
import { notify } from '../../ui/notifyStore';
import { Skel, MiddleText } from './WalletKit';

function Field({ c, t, k, v, mono = true }) {
  if (v == null || v === '') return null;
  return (
    <Pressable onPress={() => { Clipboard.setStringAsync(String(v)).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('common.copied', 'Copied') }); }} style={s.field} accessibilityRole="button" accessibilityLabel={t('wallet.copyX', 'Copy: {{what}}', { what: k })}>
      <Text style={[s.fk, { color: c.textGhost }]}>{k}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {mono ? <MiddleText text={v} style={{ color: c.textPrimary }} after={<Feather name="copy" size={13} color={c.textGhost} />} />
          : <><Text style={[s.fv, { color: c.textPrimary, flexShrink: 1 }]} numberOfLines={2}>{v}</Text><Feather name="copy" size={13} color={c.textGhost} /></>}
      </View>
    </Pressable>
  );
}

function Row({ c, t, x, asset, open, onToggle }) {
  const ch = chainOf(asset.chain);
  const failed = x.ok === false;
  const icon = failed ? 'x' : x.dir === 'in' ? 'arrow-down-left' : x.dir === 'out' ? 'arrow-up-right' : 'repeat';
  const tint = failed ? c.danger : x.dir === 'in' ? c.accent : c.textSecondary;
  const title = failed ? t('wallet.act.failed', 'Failed') : x.dir === 'in' ? t('wallet.act.in', 'Received') : x.dir === 'out' ? t('wallet.act.out', 'Sent') : x.dir === 'self' ? t('wallet.act.self', 'To yourself') : t('wallet.act.tx', 'Transaction');
  const amt = x.amount != null ? `${x.dir === 'in' ? '+' : x.dir === 'out' ? '−' : ''}${fmtAmount(absAmount(x.amount), x.decimals ?? asset.decimals)} ${asset.symbol}` : '';
  const native = chainOf(asset.chain)?.ticker || '';
  return (
    <View style={[s.row, open && { backgroundColor: openShade(c) }]}>
      <Pressable onPress={onToggle} style={({ pressed }) => [s.line, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <View style={[s.ico, { backgroundColor: `${tint}1F` }]}><Feather name={icon} size={15} color={tint} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.title, { color: c.textPrimary }]} numberOfLines={1}>{title}{pendingWords(x, t)}</Text>
          <Text style={[s.sub, { color: c.textGhost }]} numberOfLines={1}>{x.at ? new Date(x.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : shortAddress(x.id, 6)}</Text>
        </View>
        {!!amt && <Text style={[s.amt, { color: x.dir === 'in' ? c.accent : c.textPrimary }]} numberOfLines={1}>{amt}</Text>}
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={15} color={c.textGhost} />
      </Pressable>
      {open && (
        <View style={s.more}>
          <Field c={c} t={t} k={t('wallet.act.id', 'Transaction ID')} v={x.id} />
          <Field c={c} t={t} k={x.dir === 'in' ? t('wallet.act.from', 'From') : t('wallet.act.to', 'To')} v={x.counterparty} />
          {x.fee != null && <Field c={c} t={t} k={t('wallet.fee', 'Network fee')} v={`${fmtAmount(x.fee, x.feeDecimals ?? 9)} ${native}`} mono={false} />}
          {failed && <Field c={c} t={t} k={t('wallet.act.why', 'Why it failed')} v={x.err || t('wallet.act.rejected', 'Rejected by the network')} mono={false} />}
          {!!ch?.explorer && (
            <Pressable onPress={() => Linking.openURL(ch.explorer(x.id)).catch(() => {})} style={[s.btn, { borderColor: c.border }]} accessibilityRole="link">
              <Feather name="external-link" size={14} color={c.accent} /><Text style={[s.btnTxt, { color: c.accent }]}>{t('wallet.viewTx2', 'See it in the explorer')}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

export default function ActivityList({ c, t, asset, pub, refreshKey = 0 }) {
  const [data, setData] = useState(undefined);   // undefined loading · null failed · { items, more, coinOnly, private }
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    let live = true;
    setData(d => (d && d.asset === asset.id ? d : undefined));
    activityOf(asset, pub).then(r => { if (live) setData({ ...r, asset: asset.id }); }).catch(() => { if (live) setData(null); });
    return () => { live = false; };
  }, [asset, pub]);
  useEffect(() => load(), [load, refreshKey]);
  const older = async () => {
    if (!data?.more || busy) return;
    setBusy(true);
    try {
      // Round 104: "Show older" with nothing older spun and came back. Some sources page by block ranges
      // that can be empty — several are tried in one go; when none has anything new, the button goes.
      const seen = new Set(data.items.map(y => y.id));
      let cursor = data.more; let fresh = [];
      for (let i = 0; i < 6 && cursor && !fresh.length; i++) {
        const r = await activityOf(asset, pub, cursor);
        fresh = r.items.filter(x => !seen.has(x.id));
        cursor = r.more;
      }
      setData(d => ({ ...d, items: [...d.items, ...fresh], more: fresh.length ? cursor : null }));
      if (!fresh.length) notify({ kind: 'info', icon: 'clock', text: t('wallet.act.noOlder', 'Nothing older') });
    } catch { notify({ kind: 'error', icon: 'alert-triangle', text: t('wallet.act.olderFailed', 'Older activity could not be loaded') }); }
    finally { setBusy(false); }
  };
  const page = explorerAddress(asset.chain, addressOf(asset, pub));
  return (
    <View>
      <Text style={[s.head, { color: c.textGhost }]}>{t('wallet.activity', 'Activity')}</Text>
      {data === undefined && [0, 1, 2].map(i => (
        <View key={i} style={s.line}><Skel c={c} style={{ width: 32, height: 32, borderRadius: 16 }} /><View style={{ flex: 1, gap: 6 }}><Skel c={c} style={{ width: '45%', height: 12 }} /><Skel c={c} style={{ width: '30%', height: 10 }} /></View></View>
      ))}
      {data === null && <Text style={[s.empty, { color: c.textGhost }]}>{t('wallet.act.down2', 'Activity could not be loaded — refresh to try again.')}</Text>}
      {!!data && !data.items.length && <Text style={[s.empty, { color: c.textGhost }]}>{data.private ? t('wallet.act.private', 'Not shown here yet for this coin.') : t('wallet.act.none', 'Nothing yet.')}</Text>}
      {!!data && data.items.map(x => <Row key={x.id} c={c} t={t} x={x} asset={asset} open={openId === x.id} onToggle={() => setOpenId(openId === x.id ? null : x.id)} />)}
      {!!data?.more && data.items.length > 0 && (
        // Round 102: only under rows (never on an empty list), as a quiet line like the rest.
        <Pressable onPress={older} style={({ pressed }) => [s.olderRow, pressed && { opacity: 0.6 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator size="small" color={c.accent} /> : (<>
            <Text style={[s.olderTxt, { color: c.accent }]}>{t('wallet.act.showOlder', 'Show older')}</Text>
            <Feather name="chevron-down" size={15} color={c.accent} />
          </>)}
        </Pressable>
      )}
      {!!data?.coinOnly && !!page && (
        <Pressable onPress={() => Linking.openURL(page).catch(() => {})} style={[s.btn, { borderColor: c.border, alignSelf: 'center', marginTop: 6 }]} accessibilityRole="link">
          <Feather name="external-link" size={14} color={c.accent} /><Text style={[s.btnTxt, { color: c.accent }]}>{t('wallet.act.allInExplorer', 'Everything received, in the explorer')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  head: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 4 },
  row: { borderRadius: 12, marginHorizontal: -8, paddingHorizontal: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  ico: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 1 },
  amt: { fontSize: 14, fontWeight: '600', maxWidth: '45%' },
  // Round 102: the details start at the row's left edge (no empty column under the icon).
  more: { gap: 10, paddingBottom: 12 },
  field: { gap: 2 },
  fk: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  fv: { fontSize: 13, flexShrink: 1 },
  mono: { fontFamily: 'monospace', fontSize: 12 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 10, borderWidth: 1, alignSelf: 'flex-start' },
  btnTxt: { fontSize: 13, fontWeight: '600' },
  empty: { fontSize: 13, paddingVertical: 8 },
  olderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10, marginTop: 2 },
  olderTxt: { fontSize: 13, fontWeight: '600' },
});
