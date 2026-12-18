/**
 * YOUR HOLDINGS (round 99; round 100) — a card that opens. Closed: "Your holdings" on the left, the
 * value and the 24 h change on the right, centred on one line (prices for all coins in one request).
 * Opened: the chart's history is loaded THEN (not before), a glassy line over a soft area, 1D … 1Y.
 * A finger or the mouse on it shows a floating label — date, time and value — on a half-transparent
 * background ABOVE the line; it floats, so the card never changes size.
 * The percentage is the price's change: what you hold now changes by the same share (never NaN).
 */
import React, { useEffect, useId, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Svg, { Defs, LinearGradient, Stop, Path, Line, Circle } from 'react-native-svg';
import { priceHistory, chartPath, change, nearestAt } from '../../services/wallet/prices';
import { Skel } from './WalletKit';

const RANGES = [['1', '1D'], ['7', '1W'], ['30', '1M'], ['365', '1Y']];
const H = 150;
const TIP_W = 150;

export const money = (v) => (v == null || !Number.isFinite(v) ? '—' : v >= 1000 ? `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : v >= 1 ? `$${v.toFixed(2)}` : v === 0 ? '$0.00' : `$${v.toPrecision(3)}`);
const pct = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2)}%`;

// Round 104: while a range loads the badge keeps its place as a skeleton (the ranges no longer jump).
function Badge({ c, value, loading = false }) {
  if (loading) return <Skel c={c} style={[s.pill, { width: 64 }]} />;
  if (value == null || !Number.isFinite(value)) return null;
  const up = value >= 0;
  return (
    <View style={[s.pill, { backgroundColor: up ? `${c.accent}22` : `${c.danger}22` }]}>
      <Text style={[s.pillTxt, { color: up ? c.accent : c.danger }]}>{pct(value)}</Text>
    </View>
  );
}

function Chart({ c, t, gecko, amount, tint, refreshKey }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [days, setDays] = useState('7');
  const [pts, setPts] = useState(undefined);   // undefined loading · null failed
  const [w, setW] = useState(0);
  const [at, setAt] = useState(null);
  useEffect(() => {
    let live = true;
    setPts(undefined); setAt(null);
    priceHistory(gecko, Number(days), !!refreshKey).then(p => { if (live) setPts(p && p.length > 1 ? p : null); }).catch(() => { if (live) setPts(null); });
    return () => { live = false; };
  }, [gecko, days, refreshKey]);
  const value = useMemo(() => (pts ? pts.map(x => ({ t: x.t, p: amount != null ? x.p * amount : x.p })) : null), [pts, amount]);
  // The line's shape follows the price (a zero balance would draw a flat line at nothing).
  const path = useMemo(() => (pts && w ? chartPath(pts, w, H) : null), [pts, w]);
  const ch = change(pts);
  // Round 102: only optional reads here — the React Compiler memoises these by what they read
  // (the history's length, the path's bounds) DURING render, before the history arrives: "reading
  // 'length'" crash.
  // Round 112: the point is the drawn line's own (by time, as the line is drawn) — not by its number.
  const xs = path?.xs; const ys = path?.ys;
  const read = (x) => { if (!w) return; const i = nearestAt(xs, x); if (i != null) setAt(i); };
  const px = (i) => xs?.[i] ?? 0;
  const py = (i) => ys?.[i] ?? 0;
  const tipLeft = at != null && w ? Math.max(0, Math.min(w - TIP_W, px(at) - TIP_W / 2)) : 0;
  const fmtWhen = (ms) => new Date(ms).toLocaleString(undefined, days === '1' ? { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: days === '365' ? 'numeric' : undefined, hour: days === '365' ? undefined : '2-digit', minute: days === '365' ? undefined : '2-digit' });
  return (
    <View style={{ gap: 10, marginTop: 12 }}>
      <View style={{ height: H }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => read(e.nativeEvent.locationX)} onResponderMove={(e) => read(e.nativeEvent.locationX)}
        onResponderRelease={() => setAt(null)} onResponderTerminate={() => setAt(null)}
        {...(Platform.OS === 'web' ? { onMouseMove: (e) => read(e.nativeEvent.offsetX ?? e.nativeEvent.locationX), onMouseLeave: () => setAt(null) } : {})}
        accessibilityLabel={t('wallet.chart.a11y', 'Chart of the last {{range}}', { range: RANGES.find(r => r[0] === days)?.[1] })}>
        {pts === undefined && <View style={[s.skel, { backgroundColor: c.bgBase }]} />}
        {pts === null && <View style={s.center}><Text style={{ fontSize: 12, color: c.textGhost }}>{t('wallet.chart.none', 'Prices could not be loaded right now')}</Text></View>}
        {!!path?.line && (
          <Svg width={w} height={H} pointerEvents="none">
            <Defs>
              <LinearGradient id={`ha${id}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={tint} stopOpacity={0.32} />
                <Stop offset="1" stopColor={tint} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={path.area} fill={`url(#ha${id})`} />
            <Path d={path.line} stroke={tint} strokeOpacity={0.25} strokeWidth={6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            <Path d={path.line} stroke={tint} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {at != null && (<>
              <Line x1={px(at)} x2={px(at)} y1={0} y2={H} stroke={c.textGhost} strokeDasharray="3 4" strokeWidth={1} />
              <Circle cx={px(at)} cy={py(at)} r={5} fill={c.bgBase} stroke={tint} strokeWidth={2} />
            </>)}
          </Svg>
        )}
        {at != null && value && (
          <View pointerEvents="none" style={[s.tip, { left: tipLeft, backgroundColor: 'rgba(12,13,18,0.72)', borderColor: 'rgba(255,255,255,0.14)' }]}>
            <Text style={s.tipVal} numberOfLines={1}>{money(value[at].p)}</Text>
            <Text style={s.tipWhen} numberOfLines={1}>{fmtWhen(value[at].t)}</Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={[s.ranges, { backgroundColor: c.bgBase, borderColor: c.border }]}>
          {RANGES.map(([d, label]) => (
            <Pressable key={d} onPress={() => setDays(d)} style={[s.range, d === days && { backgroundColor: c.bgElevated, borderColor: c.border }]} accessibilityRole="button" accessibilityState={{ selected: d === days }}>
              <Text style={{ fontSize: 12, fontWeight: d === days ? '700' : '500', color: d === days ? c.textPrimary : c.textSecondary }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <Badge c={c} value={ch} loading={pts === undefined} />
      </View>
    </View>
  );
}

/** The card. `spot`: { usd, change24 } now; `amount`: what you hold (null = unknown). */
export default function HoldingsCard({ c, t, gecko, amount = null, spot = null, tint, refreshKey = 0 }) {
  const [open, setOpen] = useState(false);
  const value = spot?.usd != null ? (amount != null ? amount * spot.usd : spot.usd) : null;
  const known = amount != null;
  return (
    <View>
      <Pressable onPress={() => setOpen(v => !v)} style={s.head} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={[s.k, { color: c.textSecondary }]}>{known ? t('wallet.chart.holdings', 'Your holdings') : t('wallet.chart.price', 'Price')}</Text>
        <View style={s.right}>
          <Text style={[s.v, { color: c.textPrimary }]} numberOfLines={1}>{spot?.rough && value != null ? '≈ ' : ''}{money(value)}</Text>
          <Badge c={c} value={spot?.change24} />
          <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.textGhost} />
        </View>
      </Pressable>
      {open && <Chart c={c} t={t} gecko={gecko} amount={amount} tint={tint || c.accent} refreshKey={refreshKey} />}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 32 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  k: { fontSize: 15, fontWeight: '600' },
  v: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  pill: { paddingHorizontal: 8, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pillTxt: { fontSize: 12, fontWeight: '700', lineHeight: 16 },
  skel: { flex: 1, borderRadius: 12, opacity: 0.6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ranges: { flex: 1, flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 3, gap: 3 },
  range: { flex: 1, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  tip: { position: 'absolute', top: 0, width: TIP_W, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  tipVal: { color: '#fff', fontSize: 13, fontWeight: '700' },
  tipWhen: { color: 'rgba(255,255,255,0.78)', fontSize: 11, marginTop: 1 },
});
