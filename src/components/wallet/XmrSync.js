/**
 * Monero's / Wownero's scan, as one line under the balance (round 101; Wownero round 102):
 * "Scanning… 42%" while the device reads the chain with the view key, "12 blocks to go", "Up to
 * date", or what went wrong (with the reason) — and the received-but-waiting amount (an output can
 * be spent after 10 blocks on Monero, 4 on Wownero — about 20 minutes on both).
 * Live (round 102): it looks for new blocks every 20 seconds while shown; each time something
 * changed, onSynced reads the balance and the activity again.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { syncChain, onXmr, syncProgress, NETS } from '../../services/wallet/xmr/wallet';
import { fmtAmount } from '../../services/wallet/format';

const NAME = { xmr: 'Monero', wow: 'Wownero' };
const TICKER = { xmr: 'XMR', wow: 'WOW' };

/** Pure — tested: the line's words for a progress state. */
export function syncLine(p, t, net = 'xmr') {
  if (!p) return t('wallet.xmr.starting', 'Getting ready to scan…');
  if (p.state === 'error') {
    if (p.error === 'no_host') return t('wallet.xmr.noHost2', 'Connect to your Vexyline host to scan {{coin}} here.', { coin: NAME[net] });
    return t('wallet.xmr.scanFailed2', 'The scan stopped — tap to try again.');
  }
  if (p.state === 'syncing' && (p.height == null || p.top == null)) return t('wallet.xmr.starting2', 'Starting the scan…');
  if (p.state === 'synced') return t('wallet.xmr.synced2', 'Up to date · block {{h}}', { h: (p.top ?? p.height ?? 0).toLocaleString() });
  const left = Math.max(0, (p.top || 0) - (p.height || 0));
  const span = Math.max(1, (p.top || 0) - (p.from ?? p.height ?? 0));
  const pct = Math.min(99, Math.floor((100 * (span - left)) / span));
  // Round 104: the blocks left always, and the time left once the speed is known.
  const blocks = left.toLocaleString();
  const mins = p.perMin > 0 ? Math.ceil(left / p.perMin) : null;
  if (left <= 200) return t('wallet.xmr.blocksLeft', 'Scanning — {{n}} blocks to go', { n: blocks });
  if (mins == null) return t('wallet.xmr.scanning2', 'Scanning… {{pct}}% · {{n}} blocks to go', { pct, n: blocks });
  const time = mins < 60 ? t('wallet.xmr.minutes', 'about {{n}} min', { n: mins }) : t('wallet.xmr.hours', 'about {{n}} h', { n: Math.round(mins / 6) / 10 });
  return t('wallet.xmr.scanning3', 'Scanning… {{pct}}% · {{n}} blocks to go · {{time}}', { pct, n: blocks, time });
}

/**
 * Pure — tested: the small line under a running scan (round 105) — where it started and what the last
 * step took, so "stuck" can be told apart from "slow": "From block 3,312,000 · 20 blocks in 12.3 s".
 */
/** Pure — tested (round 106): what the host is doing for the scan, in words — or null. */
export function hostLine(h, t) {
  if (!h) return null;
  const f = h.fetching;
  if (f) {
    const mb = (Number(f.bytes || 0) / 1048576).toFixed(1);
    if (f.stage === 'headers') return t('wallet.xmr.hostHeaders', 'your host is checking the blocks against the node ({{s}} s)', { s: f.s });
    if (f.stage === 'connecting' || !f.bytes) return t('wallet.xmr.hostAsking', 'your host is asking the node for blocks ({{s}} s)', { s: f.s });
    return t('wallet.xmr.hostDownloading', 'your host is downloading blocks: {{mb}} MB in {{s}} s', { mb, s: f.s });
  }
  const x = h.failed;
  if (x) {
    const why = {
      no_answer: t('wallet.xmr.whyNoAnswer', 'the node did not answer'),
      unreachable: t('wallet.xmr.whyUnreachable', 'the node could not be reached'),
      http: t('wallet.xmr.whyHttp', 'the node refused'),
      stalled: t('wallet.xmr.whyStalled', 'the node stopped sending'),
      cut: t('wallet.xmr.whyCut', 'the connection was cut'),
      too_big: t('wallet.xmr.whyTooBig', 'the answer was too big'),
      empty: t('wallet.xmr.whyEmpty', 'the node did not have those blocks'),
      start: t('wallet.xmr.whyStart', 'the node sent other blocks'),
      headers: t('wallet.xmr.whyHeaders', 'the node did not give their headers'),
      mismatch: t('wallet.xmr.whyMismatch', 'the blocks did not match their headers'),
      too_long: t('wallet.xmr.whyTooLong', 'it took over 4 minutes'),
      unreadable: t('wallet.xmr.whyUnreadable', 'the answer could not be read'),
    }[x.why] || String(x.why || '');
    return t('wallet.xmr.hostFailed', 'the fast way failed {{ago}} s ago ({{why}}) — block by block', { ago: x.ago, why: x.node ? `${x.node}: ${why}` : why });
  }
  return null;
}

export function stepLine(p, t, now = Date.now()) {
  if (p?.state !== 'syncing' || p.from == null) return null;
  const from = t('wallet.xmr.fromBlockN', 'From block {{h}}', { h: Number(p.from).toLocaleString() });
  // Round 106: waiting for the node — the seconds, and the last failed try's reason.
  if (p.waiting && now - p.waiting > 4000) {
    const secs = Math.round((now - p.waiting) / 1000);
    const wait = t('wallet.xmr.waitingNode', 'waiting for blocks {{s}} s', { s: secs });
    const retry = p.retry ? ` · ${t('wallet.xmr.retry', 'try {{n}}: {{why}}', { n: p.retry.attempt + 1, why: p.retry.error })}` : '';
    const host = hostLine(p.host, t);
    return `${from} · ${wait}${retry}${host ? ` · ${host}` : ''}`;
  }
  if (!p.step) return from;
  const secs = (p.step.ms / 1000).toFixed(1);
  return `${from} · ${t('wallet.xmr.stepTook', '{{n}} blocks in {{s}} s', { n: p.step.n, s: secs })}`;
}

/** The different heights one node address gave on new connections, when they are apart — or null. */
export function heightsApart(n) {
  const hs = (n?.heights || []).filter(x => x != null);
  return hs.length > 1 && Math.max(...hs) - Math.min(...hs) > 2 ? [...new Set(hs)].sort((a, b) => b - a) : null;
}

/** Pure — tested: one node's test result in words. */
export function nodeTestLine(n, t) {
  const host = String(n.node || '').replace(/^https?:\/\//, '');
  if (!n.ok) return t('wallet.xmr.nodeDown', '{{node}} — did not answer ({{s}} s)', { node: host, s: (n.infoMs / 1000).toFixed(1) });
  // Round 106: the height asked on new connections — differing heights are servers behind one address
  // that are not in step (the cause of slowing down near the top).
  const hs = heightsApart(n);
  const split = hs ? ` · ${t('wallet.xmr.nodeSplit', 'heights differ: {{list}}', { list: hs.map(x => Number(x).toLocaleString()).join(' / ') })}` : '';
  const kb = Math.round((n.bin?.bytes || 0) / 1024);
  const fast = n.bin?.blocks != null
    ? t('wallet.xmr.nodeFast', '{{n}} blocks in {{s}} s ({{kb}} KB)', { n: n.bin.blocks, s: (n.bin.ms / 1000).toFixed(1), kb })
    : t('wallet.xmr.nodeNoFast', 'no fast blocks');
  return t('wallet.xmr.nodeOk', '{{node}} — block {{h}} · {{fast}} · one block {{s}} s', { node: host, h: Number(n.height).toLocaleString(), fast, s: (n.json.ms / 1000).toFixed(1) }) + split;
}

/** Pure — tested: a test report (testChain) → lines, the bad ones marked. */
export function testLines(r, t) {
  const out = [];
  for (const n of r.nodes || []) out.push({ text: nodeTestLine(n, t), bad: !n.ok || n.bin?.blocks == null || !!heightsApart(n) });
  const p = r.pipeline;
  if (p) {
    const way = (w, name) => (w.error
      ? t('wallet.xmr.wayFailed', '{{way}}: failed after {{s}} s — {{why}}', { way: name, s: (w.ms / 1000).toFixed(1), why: String(w.error) })
      : t('wallet.xmr.wayOk', '{{way}}: {{n}} blocks in {{s}} s', { way: name, n: w.blocks, s: (w.ms / 1000).toFixed(1) }));
    out.push({ text: t('wallet.xmr.nearTop', 'Near the top (from block {{h}}):', { h: Number(p.from).toLocaleString() }), bad: false });
    out.push({ text: way(p.fast, t('wallet.xmr.fastWay', 'the fast way')), bad: !!p.fast.error || !p.fast.blocks });
    out.push({ text: way(p.json, t('wallet.xmr.jsonWay', 'the one-by-one way')), bad: !!p.json.error || !p.json.blocks });
  }
  if (r.scan) {
    out.push(r.scan.error
      ? { text: t('wallet.xmr.scanHereFailed', 'This device could not scan them: {{why}}', { why: r.scan.error }), bad: true }
      : { text: t('wallet.xmr.scanHere', 'This device scanned {{n}} blocks in {{s}} s', { n: r.scan.blocks, s: (r.scan.ms / 1000).toFixed(1) }), bad: false });
  }
  return out;
}

export default function XmrSync({ c, t, net = 'xmr', refreshKey, waiting, onSynced }) {
  const [p, setP] = useState(syncProgress(net));
  // While a long scan runs, what it found shows every few seconds (not only at the end).
  useEffect(() => {
    setP(syncProgress(net));
    let last = 0;
    return onXmr((x, n) => {
      if (n !== net) return;
      setP(x);
      if (x?.state === 'syncing' && Date.now() - last > 5000) { last = Date.now(); onSynced?.(); }
    });
  }, [net]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let last = null;
    const run = () => syncChain(net).then((st) => {
      const mark = `${st?.height}:${st?.outputs?.length}:${st?.outputs?.filter(o => o.spent).length}:${st?.pending?.length}:${st?.pool?.in?.length}:${st?.pool?.out?.length}`;
      if (mark !== last) { last = mark; onSynced?.(); }
    }, () => {});
    run();
    const id = setInterval(run, 20e3);
    return () => clearInterval(id);
  }, [refreshKey, net]);
  const busy = p?.state === 'syncing' || !p;
  // A second's tick while blocks are awaited (the line counts).
  const [, tick] = useState(0);
  useEffect(() => { if (!p?.waiting) return undefined; const id = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(id); }, [p?.waiting]);
  const lock = NETS[net]?.lock ?? 10;
  return (
    <View style={{ gap: 4 }}>
      <Pressable onPress={busy ? undefined : () => syncChain(net).then(() => onSynced?.(), () => {})} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityRole="button" accessibilityState={{ busy }}>
        {busy ? <ActivityIndicator size="small" color={c.accent} /> : <Feather name={p?.state === 'error' ? 'alert-circle' : 'check-circle'} size={13} color={p?.state === 'error' ? c.warning : c.accent} />}
        <Text style={{ fontSize: 12, color: p?.state === 'error' ? c.warning : c.textSecondary }}>{syncLine(p, t, net)}</Text>
      </Pressable>
      {!!stepLine(p, t) && <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={2}>{stepLine(p, t)}</Text>}
      {p?.state === 'error' && !!p.detail && p.error !== 'no_host' && <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={2} selectable>{p.detail}</Text>}
      {waiting > 0n && <Text style={{ fontSize: 12, color: c.textGhost }}>{t('wallet.xmr.waiting2', '{{n}} {{coin}} arriving — spendable after {{blocks}} blocks (about 20 minutes).', { n: fmtAmount(waiting, NETS[net]?.decimals ?? 12), coin: TICKER[net], blocks: lock })}</Text>}
    </View>
  );
}
