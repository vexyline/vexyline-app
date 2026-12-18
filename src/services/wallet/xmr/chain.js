/**
 * WHERE THE MONERO (AND, ROUND 102, WOWNERO) WALLET READS THE CHAIN (round 101). Two ways, the same answers:
 *   host    your Vexyline host relays a few read-only node requests (server chainproxy.rs) — the web
 *           app's only way (Monero nodes send no CORS headers), and the default on phones: blocks
 *           come 20 at a time with their transactions, and the output distribution comes compact.
 *   direct  a phone with its OWN node set (Wallet → More → Networks) talks to it itself.
 * Neither ever gets a key: scanning and signing happen in the engine on the device.
 */
import { Platform } from 'react-native';
import { myNodes } from '../networks';
import { onlineConnections } from '../../server/instances';
import { b64ToBytes, bytesToB64 } from './engine';

export function hostTransport(conn, net = 'xmr', node = null) {
  // Round 107: your own node, asked BY your host (the web cannot ask a Monero node — no CORS).
  const base = node ? { net, node } : { net };
  // A minute: the host asks a public node for each block of a batch (the usual 15 s was too short).
  const r = (t, d = {}) => conn.request(t, { ...base, ...d }, { timeoutMs: 60000 });
  return {
    kind: 'host',
    node: node || null,
    info: () => r('chain.info'),
    // base64 (a third smaller than hex — round 104), two minutes (a public node can be slow).
    blocks: (from, count) => conn.request('chain.blocks', { ...base, from, count, enc: 'b64' }, { timeoutMs: 120000 })
      .then(x => Object.assign(x.blocks || [], { via: x.via || null, hostMs: x.ms ?? null, pending: !!x.pending, host: x.host })),
    diag: () => conn.request('chain.diag', base, { timeoutMs: 300000 }),
    outs: (indexes) => r('chain.outs', { indexes }).then(x => x.outs || []),
    fee: () => r('chain.fee'),
    pool: () => r('chain.pool').then(x => x.txs || []),
    // Round 110: one transaction by its ID — "Check a payment".
    tx: (hash) => r('chain.tx', { hash }),
    // Round 113: the host reads the output list in the background ("Wownero could not be reached" on
    // Review: reading it all inside one request took longer than a minute) — asked again until ready.
    distribution: async (from, onProgress = null, { pause = 1500, most = 15 * 60000 } = {}) => {
      const t0 = Date.now();
      for (;;) {
        const x = await r('chain.distribution', { from });
        if (!x?.pending) return { start: x.start, from: x.from, end: x.end, counts: b64ToBytes(x.counts || '') };
        try { onProgress?.(x.have || 0, x.top || 0); } catch { /* the screen's */ }
        if (Date.now() - t0 > most) throw Object.assign(new Error('dist_slow'), { code: 'dist_slow' });
        await new Promise(res => setTimeout(res, pause));
      }
    },
    send: (tx) => r('chain.send', { tx }),
  };
}

/**
 * Round 107 — "I can see that it gets updated for a short time but gets back to the default address …
 * Im confused if the node that I pasted is correct": your own node checked on its own — through your
 * host on the web (a page cannot ask it: no CORS), directly on phones. → { ok, height } | { ok: false, error }
 */
export async function checkOwnNode(net, url, { platform = Platform.OS, hosts = onlineConnections(), fetchImpl = globalThis.fetch } = {}) {
  try {
    if (platform === 'web') {
      if (!hosts.length) return { ok: false, error: 'no_host' };
      const r = await hostTransport(hosts[0], net, url).info();
      return r?.height ? { ok: true, height: r.height, via: 'host' } : { ok: false, error: 'node_answer' };
    }
    const r = await directTransport(url, fetchImpl).info();
    if (!r?.height) return { ok: false, error: 'node_answer' };
    // Round 109: a node of the other network (a Wownero node as one's Monero node: every block "bad_block").
    const other = await genesisNet(url, fetchImpl).catch(() => null);
    if (other && other !== net) return { ok: false, error: `it is a ${other === 'wow' ? 'Wownero' : 'Monero'} node, not ${net === 'wow' ? 'Wownero' : 'Monero'}` };
    return { ok: true, height: r.height, via: 'direct' };
  } catch (e) {
    return { ok: false, error: String(e?.message || e || 'unreachable') };
  }
}

/** Each network's first block (as the host's chainproxy.rs GENESIS_*). */
export const GENESIS = { xmr: '418015bb9ae982a1975da7d79277c2705727a56894ba0fb246adaabb1f4632e3', wow: 'a3fd635dd5cb55700317783469ba749b5259f0eeac2420ab2c27eb3ff5ffdc5c' };
/** Which network a node serves → 'xmr' | 'wow' | null. */
export async function genesisNet(url, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`${String(url).replace(/\/+$/, '')}/json_rpc`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: '0', method: 'get_block_header_by_height', params: { height: 0 } }) });
  const h = (await res.json())?.result?.block_header?.hash;
  return h === GENESIS.xmr ? 'xmr' : h === GENESIS.wow ? 'wow' : null;
}

/** LEB128 per-block counts (the host's compact form). Pure — tested. */
export function leb128(counts) {
  const out = [];
  for (const c0 of counts) {
    let c = Number(c0);
    for (;;) { const b = c % 128; c = Math.floor(c / 128); if (c === 0) { out.push(b); break; } out.push(b | 0x80); }
  }
  return Uint8Array.from(out);
}

export function directTransport(url, fetchImpl = globalThis.fetch) {
  const base = String(url).replace(/\/+$/, '');
  const post = async (path, body) => {
    const res = await fetchImpl(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`node_${res.status}`);
    return res.json();
  };
  const rpc = async (method, params = {}) => {
    const v = await post('/json_rpc', { jsonrpc: '2.0', id: '0', method, params });
    if (v.error || !v.result) throw new Error('node_error');
    return v.result;
  };
  const block = async (height) => {
    const b = await rpc('get_block', { height });
    const hashes = b.tx_hashes || [];
    const all = [b.miner_tx_hash, ...hashes];
    const found = new Map();
    for (let i = 0; i < all.length; i += 100) {
      const r = await post('/get_transactions', { txs_hashes: all.slice(i, i + 100), decode_as_json: false, prune: true });
      for (const t of r.txs || []) found.set(t.tx_hash, t);
    }
    const hexOf = (t) => (t && (t.pruned_as_hex || t.as_hex)) || '';
    const txs = hashes.map(h => hexOf(found.get(h)));
    if (txs.some(x => !x)) throw new Error('node_tx_missing');
    return { height, hash: b.block_header?.hash, time: b.block_header?.timestamp, block: b.blob, txs, firstOutputIndex: found.get(b.miner_tx_hash)?.output_indices?.[0] ?? null };
  };
  let dist = null;   // { start, counts: number[] } kept for this session
  return {
    kind: 'direct',
    info: async () => { const h = (await rpc('get_last_block_header')).block_header; return { height: h.height + 1, top: h.hash, time: h.timestamp }; },
    blocks: async (from, count) => {
      const out = [];
      for (let h = from; h < from + count; h += 4) {
        const part = await Promise.all([0, 1, 2, 3].filter(i => h + i < from + count).map(i => block(h + i).catch(() => null)));
        for (const b of part) { if (!b) return out; out.push(b); }
      }
      return out;
    },
    pool: async () => {
      const hashes = ((await post('/get_transaction_pool_hashes', {})).tx_hashes || []).slice(0, 2000);
      const out = [];
      for (let i = 0; i < hashes.length; i += 100) {
        const r = await post('/get_transactions', { txs_hashes: hashes.slice(i, i + 100), decode_as_json: false, prune: true });
        for (const t of r.txs || []) { const hx = t.pruned_as_hex || t.as_hex; if (hx) out.push({ hash: t.tx_hash, hex: hx }); }
      }
      return out;
    },
    tx: async (hash) => {
      const t = ((await post('/get_transactions', { txs_hashes: [hash], decode_as_json: false, prune: true })).txs || [])[0];
      return t ? { hex: t.pruned_as_hex || t.as_hex, height: t.in_pool ? null : t.block_height ?? null, inPool: !!t.in_pool } : null;
    },
    outs: async (indexes) => (await post('/get_outs', { outputs: indexes.map(index => ({ amount: 0, index })), get_txid: false })).outs || [],
    fee: async () => { const r = await rpc('get_fee_estimate', { grace_blocks: 10 }); return { fee: r.fee, mask: r.quantization_mask, fees: r.fees }; },
    distribution: async (from) => {
      const top = (await rpc('get_block_count')).count - 1;
      if (!dist) dist = { start: 0, counts: [] };
      dist.counts.length = Math.max(0, dist.counts.length - 10);
      let at = dist.counts.length ? dist.start + dist.counts.length : 0;
      while (at <= top) {
        const to = Math.min(at + 100000, top);
        const r = (await rpc('get_output_distribution', { amounts: [0], from_height: at, to_height: to, cumulative: false, binary: false })).distributions[0];
        if (!dist.counts.length) dist.start = r.start_height;
        if (!r.distribution?.length) break;
        dist.counts.push(...r.distribution);
        at = dist.start + dist.counts.length;
      }
      const skip = Math.max(0, Math.min(dist.counts.length, from - dist.start));
      return { start: dist.start, from: dist.start + skip, end: dist.start + dist.counts.length, counts: leb128(dist.counts.slice(skip)) };
    },
    send: async (tx) => {
      const r = await post('/send_raw_transaction', { tx_as_hex: tx, do_not_relay: false });
      if (r.status === 'OK' && !r.not_relayed) return { ok: true };
      const reason = ['double_spend', 'fee_too_low', 'invalid_input', 'invalid_output', 'low_mixin', 'overspend', 'too_big'].find(k => r[k]) || r.reason || 'refused';
      throw Object.assign(new Error(reason), { code: 'rejected', reason });
    },
  };
}

/** Public nodes when nothing else is set (phones only; the host has its own list). */
export const FALLBACK = { xmr: 'https://xmr-node.cakewallet.com:18081', wow: 'https://node.wownero.org:443' };

/** Which way, now: your own node (phones: directly; the web: through your host), else your host,
 *  else (phones) a public node. */
export function chainTransport({ net = 'xmr', platform = Platform.OS, own = myNodes(net), hosts = onlineConnections(), fallback = FALLBACK[net] } = {}) {
  if (platform !== 'web' && own.length) return directTransport(own[0]);
  if (hosts.length) return hostTransport(hosts[0], net, own[0] || null);
  if (platform !== 'web') return directTransport(fallback);
  return null;
}
export { bytesToB64 };
