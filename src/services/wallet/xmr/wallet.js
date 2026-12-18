/**
 * THE MONERO WALLET (round 101): "actually be able to send and receive … Monero inside Vexyline".
 *   Receive  the chain is scanned on this device with the view key (engine.js — monero-oxide), from
 *            the wallet's birthday: blocks 20 at a time (chain.js), outputs found for the primary
 *            address and the subaddresses handed out (rooms, "New address"), key images computed so
 *            our own spends are recognised. Kept per key set (AsyncStorage — what came in, not keys).
 *   Balance  unspent outputs; spendable after 10 blocks (Monero's rule), the rest shown as waiting.
 *   Send     inputs picked here; the engine picks decoys (rings of 16) asking for the ring members it
 *            needs, builds and signs (CLSAG + Bulletproofs+); the signed transaction is broadcast.
 *   Reorgs   the last blocks' hashes are kept; if the chain changed under them, the last 30 blocks are
 *            scanned again.
 * Birthday: a key set made here starts when it was made; other key sets 2 days before (round 104 — a
 * month of Monero is ~22,000 blocks, too much to fetch by default),
 * and "Scan from a date" reaches further (a restore of an old wallet).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hex } from '../cryptonote';
import * as W from '../walletStore';
import * as K from '../keyring';
import { secureRandom } from '../../e2e/crypto';
import { engine } from './engine';
import { chainTransport } from './chain';
import { checkPayment } from './checkPayment';

/** Each network's rules (round 102: Wownero too — cryptonote_config.h of each). */
export const NETS = {
  xmr: { lock: 10, block: 120, decimals: 12 },
  wow: { lock: 4, block: 300, decimals: 11 },
};
export const LOCK_BLOCKS = NETS.xmr.lock;
export const BLOCK_SECONDS = NETS.xmr.block;
const BATCH = 200;        // blocks a request at most (the host's get_blocks.bin; 20 from a node directly)
const REORG_DEPTH = 30;
// v2 (round 102): scans made before may have skipped blocks in silence (a missing output index) —
// they start again once.
const keyOf = (net, setId) => `vx.${net}.v2.${setId}`;

// ── pure (tested) ─────────────────────────────────────────────────────────────

/**
 * The height to start scanning from. A height you chose wins; then a day you chose; words made here
 * start when they were made (nothing can have arrived before — round 102: no scanning the past);
 * other key sets 2 days back (older payments: "Scan from").
 */
export function birthdayHeight({ createdAt, fresh, from, fromHeight }, top, blockSeconds = BLOCK_SECONDS) {
  if (Number.isFinite(fromHeight)) return Math.max(0, Math.min(top.height, Math.floor(fromHeight)));
  const when = from || (fresh ? createdAt : createdAt - 2 * 86400e3);
  const back = Math.max(0, Math.floor((top.time * 1000 - when) / 1000 / blockSeconds));
  // A margin, as block times wander: an hour for new words, a day otherwise.
  const margin = fresh && !from ? Math.ceil(3600 / blockSeconds) : Math.ceil(86400 / blockSeconds);
  return Math.max(0, top.height - back - margin);
}

export const emptyState = () => ({ v: 1, height: null, hashes: {}, outputs: [], pending: [] });

/** A scan's result into the state: new outputs (once each), spends marked. */
export function mergeScan(st, r, now = Date.now()) {
  const have = new Set(st.outputs.map(o => o.keyImage));
  const outputs = [...st.outputs];
  for (const o of r.outputs || []) if (!have.has(o.keyImage)) { have.add(o.keyImage); outputs.push({ ...o }); }
  const spent = new Map((r.spent || []).map(s => [s.keyImage, s]));
  const next = outputs.map(o => (spent.has(o.keyImage) && !o.spent ? { ...o, spent: { tx: spent.get(o.keyImage).tx, height: spent.get(o.keyImage).height, time: spent.get(o.keyImage).time } } : o));
  const done = new Set(next.filter(o => o.spent).map(o => o.spent.tx));
  // A payment of ours not seen in a block after 6 hours was dropped: its outputs are free again.
  return { ...st, outputs: next, pending: st.pending.filter(p => !done.has(p.hash) && now - p.at < 6 * 3600e3) };
}

/** Back to `height`: what was seen from there on is forgotten (and seen again when scanned). */
export function rollback(st, height) {
  const hashes = Object.fromEntries(Object.entries(st.hashes).filter(([h]) => Number(h) < height));
  const outputs = st.outputs.filter(o => o.height < height).map(o => (o.spent && o.spent.height >= height ? { ...o, spent: undefined } : o));
  return { ...st, height: Math.min(st.height ?? height, height), hashes, outputs };
}

const pendingKeys = (st) => new Set(st.pending.flatMap(p => p.keyImages || []));

/**
 * { total, unlocked, waiting } in atomic units (BigInt). An output a payment of ours is spending counts
 * as gone; a payment to us still in the mempool (round 102) counts as arriving.
 */
export function balanceOf(st, top, lock = LOCK_BLOCKS) {
  const busy = pendingKeys(st);
  let total = 0n; let unlocked = 0n;
  const have = new Set(st.outputs.map(o => o.tx));
  for (const p of st.pool?.in || []) if (!have.has(p.tx)) total += BigInt(p.amount);
  for (const o of st.outputs) {
    if (o.spent || busy.has(o.keyImage)) continue;
    const a = BigInt(o.amount);
    total += a;
    if (top != null && o.height + lock <= top) unlocked += a;
  }
  return { total, unlocked, waiting: total - unlocked };
}

/** Outputs to spend for `amount` (largest first, at most 16), or every spendable one for "Max". */
export function pickInputs(st, top, amount, { sweep = false, margin = 1000000000n, lock = LOCK_BLOCKS } = {}) {
  const busy = pendingKeys(st);
  const free = st.outputs.filter(o => !o.spent && !busy.has(o.keyImage) && o.height + lock <= top)
    .sort((a, b) => (BigInt(b.amount) > BigInt(a.amount) ? 1 : -1));
  if (sweep) return free.slice(0, 16);
  const out = []; let sum = 0n;
  for (const o of free) { if (sum >= amount + margin || out.length >= 16) break; out.push(o); sum += BigInt(o.amount); }
  return out;
}

/** Activity: one row per transaction — in (to us), out (spent by us, less the change back). */
export function historyOf(st, top) {
  const byTx = new Map();
  const row = (tx) => { if (!byTx.has(tx)) byTx.set(tx, { id: tx, inn: 0n, out: 0n, height: null }); return byTx.get(tx); };
  for (const o of st.outputs) {
    const r = row(o.tx); r.inn += BigInt(o.amount); r.height = o.height; r.time = o.time;
    if (o.spent) { const s = row(o.spent.tx); s.out += BigInt(o.amount); s.height = o.spent.height; s.time = o.spent.time; }
  }
  for (const p of st.pending) { const r = row(p.hash); if (!r.out) { r.out = BigInt(p.amount) + BigInt(p.fee || 0); r.pending = true; r.at = p.at; } }
  // Round 102: the mempool — to us, not in a block yet.
  // Round 113 — "Sent · in the mempool … −-10.66534 WOW": the CHANGE of a payment sent from here
  // (back to us, in the mempool) was counted as received against what was sent (its amount and fee):
  // a negative "sent". A pending payment's row already is what left; its change only marks it in the mempool.
  const meta = new Map(st.pending.map(p => [p.hash, p]));
  const inBlocks = new Set(st.outputs.map(o => o.tx));
  for (const p of st.pool?.in || []) {
    if (inBlocks.has(p.tx)) continue;
    const r = row(p.tx); r.mempool = true;
    if (!(meta.has(p.tx) && r.pending)) r.inn += BigInt(p.amount);
  }
  for (const h of st.pool?.out || []) if (byTx.has(h) && byTx.get(h).height == null) byTx.get(h).mempool = true;
  return [...byTx.values()].map(r => {
    const sent = r.out > 0n;
    const net = sent ? r.out - r.inn : r.inn;
    const amount = net < 0n ? -net : net;
    return {
      id: r.id, dir: sent ? 'out' : 'in', amount, height: r.height, pending: !!r.pending || r.height == null, mempool: !!r.mempool,
      confirmations: r.height != null && top != null ? Math.max(0, top - r.height) : 0,
      time: r.time || null, to: meta.get(r.id)?.to || null,
    };
  }).sort((a, b) => (b.height ?? Infinity) - (a.height ?? Infinity));
}

// ── state ─────────────────────────────────────────────────────────────────────
const mem = new Map();
const subs = new Set();
const progressOf = {};   // per network: { height, top, state: 'syncing'|'synced'|'error', error?, detail? }
export const onXmr = (f) => { subs.add(f); return () => subs.delete(f); };
const emit = (net) => subs.forEach(f => { try { f(progressOf[net], net); } catch { /* one listener */ } });
export const syncProgress = (net = 'xmr') => progressOf[net] || null;
const setProgressOf = (net, p) => { progressOf[net] = p; emit(net); };
const setProgress = setProgressOf;

export async function loadState(setId, net = 'xmr') {
  const k = keyOf(net, setId);
  if (mem.has(k)) return mem.get(k);
  let st = emptyState();
  try { const raw = await AsyncStorage.getItem(k); if (raw) st = { ...st, ...JSON.parse(raw) }; } catch { /* fresh */ }
  mem.set(k, st);
  return st;
}
export async function saveState(setId, st, net = 'xmr') {
  const k = keyOf(net, setId);
  mem.set(k, st);
  await AsyncStorage.setItem(k, JSON.stringify(st)).catch(() => {});
}

/**
 * The engine's refusal in words (round 109: "The scan stopped — bad_block"). A block that cannot be
 * read is most often a node of the OTHER network (a Wownero node set as one's Monero node). Pure — tested.
 */
export function scanErrorText(code, net = 'xmr') {
  const name = net === 'wow' ? 'Wownero' : 'Monero';
  if (code === 'no_output_index') return 'The node did not give the blocks’ output positions.';
  if (code === 'bad_block' || code === 'bad_tx' || code === 'tx_count') return `A block from the node could not be read as ${name} — is the node a ${name} node? (Wallet → … → Networks)`;
  return String(code || 'error');
}

async function keysNow(given, net = 'xmr') {
  if (given) return given;   // tests
  const all = await W.wallets();
  if (!all) throw Object.assign(new Error('no_wallet'), { code: 'no_wallet' });
  return { setId: all.setId, spend: hex(all[net].keys.spend), view: hex(all[net].keys.view) };
}
async function maxSub() {
  try { const m = JSON.parse((await AsyncStorage.getItem('vx.wallet.rooms')) || '{}'); return Math.max(50, (m.next || 1) + 50); } catch { return 50; }
}

const running = {};
const gen = {};   // round 102: a new "Scan from" makes the running scan stop (it was finishing the old one)
const lastBlock = {};   // the last block scanned, per network — the mempool scan's stand-in
/**
 * Round 130: "when we change the key set inside Monero or Wownero it should update the syncing state
 * right away" — the progress was kept per network only, so the line went on showing (and the scan went
 * on reading) the PREVIOUS key set. A switch now stops that scan, clears the line ("Starting the scan…")
 * and starts the new set's own scan, for each network that had one.
 */
let lastSet;
let watchingSets = false;
function watchSets() {
  if (watchingSets || typeof K.onKeys !== 'function') return;
  watchingSets = true;
  const look = () => K.activeSet().then((a) => {
    const id = a?.id || null;
    if (lastSet !== undefined && id !== lastSet) keySetSwitched();
    lastSet = id;
  }).catch(() => {});
  K.onKeys(look);
  look();
}
export function keySetSwitched() {
  for (const net of Object.keys(NETS)) {
    if (!(net in progressOf) && !running[net]) continue;
    gen[net] = (gen[net] || 0) + 1;
    delete running[net];
    delete lastBlock[net];
    setProgressOf(net, { state: 'syncing', height: null, top: null });
    syncChain(net).catch(() => {});
  }
}

/** Scans up to the top, for one network. One at a time per network. */
export function syncChain(net = 'xmr', opts = {}) {
  watchSets();
  // One per network — unless a new "Scan from" came since it began: then a new one starts at once and
  // the old one stops at its next step (round 104: it used to WAIT for the old one — "Starting the
  // scan…" for as long as a slow request took).
  const cur = running[net];
  if (cur && cur.gen === (gen[net] || 0)) return cur.p;
  const p = doSync(net, opts).finally(() => { if (running[net]?.p === p) delete running[net]; });
  running[net] = { p, gen: gen[net] || 0 };
  return p;
}
export const syncXmr = (opts = {}) => syncChain(opts.net || 'xmr', opts);

async function doSync(net, { transport = chainTransport({ net }), eng = null, keys = null } = {}) {
  const g = gen[net] || 0;
  const still = () => { if ((gen[net] || 0) !== g) throw Object.assign(new Error('restarted'), { code: 'restarted' }); };
  // An old scan never speaks over a new one (the line showed the old range's numbers).
  const setProgress = (n, p) => { if ((gen[n] || 0) === g) setProgressOf(n, p); };
  if (!transport) { setProgress(net, { state: 'error', error: 'no_host' }); throw Object.assign(new Error('no_host'), { code: 'no_host' }); }
  try {
    const k = await keysNow(keys, net);
    const e = eng || await engine(net);
    let st = await loadState(k.setId, net);
    const top = await transport.info();
    if (st.height == null) {
      const set = (await K.keySets()).find(s => s.id === k.setId) || {};
      st = { ...st, height: birthdayHeight({ createdAt: set.createdAt || Date.now(), fresh: !!set.fresh, from: st.from, fromHeight: st.fromHeight }, top, NETS[net].block) };
    }
    // A changed chain under the last blocks we saw: scan them again.
    const lastH = st.height - 1;
    if (st.hashes[lastH]) {
      const [b] = await transport.blocks(lastH, 1);
      if (b && b.hash !== st.hashes[lastH]) st = rollback(st, Math.max(0, st.height - REORG_DEPTH));
    }
    const max = await maxSub();
    // What is found shows at once (the balance no longer waits for the whole scan).
    st = { ...st, top: top.height };
    setProgress(net, { state: st.height < top.height ? 'syncing' : 'synced', height: st.height, top: top.height, from: st.height });
    const most = transport.kind === 'direct' ? 20 : BATCH;
    // Round 106: the host fetches whole pieces itself (and the next one while this is scanned), so
    // steps start bigger; a slow answer no longer makes them smaller (5 blocks a step, each waiting as
    // long as 200 would: "extremely slow") — only a failure does.
    let batch = transport.kind === 'direct' ? 20 : 50;
    // One batch fetched while the one before is scanned (round 104): the network and the scanning
    // overlap instead of taking turns.
    let lastStep = null;   // { n, ms, via } — the scan line shows it (why a scan is slow)
    const fetchBatch = async (from) => {
      let pending = 0;
      for (let attempt = 0; ; attempt++) {
        const t0 = Date.now();
        try {
          const n = Math.min(batch, top.height - from);
          const got = await transport.blocks(from, n);
          // What the host is doing (downloading, how much; why its last try failed) — on the line.
          if (got.host !== undefined) setProgress(net, { ...progressOf[net], host: got.host || null });
          // Round 105: right at the top, the node that answers can be a block or two behind the one that
          // gave the height — nothing more to scan now (not an error; the next pass goes on).
          if (!got.length && top.height - from <= 20) return [];
          // The host is still downloading from the node (nothing lost): ask again — not a failure.
          if (!got.length && got.pending && pending < 12) { pending++; attempt--; still(); continue; }
          lastStep = { n: got.length, ms: Date.now() - t0, via: got.via || null };
          if (got.length) { if (Date.now() - t0 < 15000) batch = Math.min(most, batch * 2); return got; }
          throw new Error('no_blocks');
        } catch (err) {
          still();
          batch = Math.max(10, Math.floor(batch / 2));
          // Said on the line (round 106): which try, and why the last one failed.
          setProgress(net, { ...progressOf[net], retry: { attempt: attempt + 1, error: String(err?.message || err).slice(0, 120) } });
          if (attempt >= 3) throw err;
          await new Promise(res => setTimeout(res, 1500 * (attempt + 1)));
        }
      }
    };
    const started = Date.now(); const startH = st.height;
    let stepAt = Date.now(); let rate = null;
    let next = st.height < top.height ? fetchBatch(st.height) : null;
    next?.catch(() => {});
    while (st.height < top.height) {
      // While the next blocks are awaited, the line counts the seconds (a slow node is seen as slow).
      setProgress(net, { ...progressOf[net], waiting: Date.now() });
      const blocks = await next;
      still();
      setProgress(net, { ...progressOf[net], waiting: null, retry: null, host: null });
      if (!blocks.length) break;
      const after = blocks[blocks.length - 1].height + 1;
      next = after < top.height ? fetchBatch(after) : null;
      next?.catch(() => {});
      const own = st.outputs.filter(o => !o.spent).map(o => o.keyImage);
      const r = await e.call({ op: 'scan', spend: k.spend, view: k.view, blocks, ownKeyImages: own, maxSubaddress: max });
      if (r.error) throw new Error(scanErrorText(r.error, net));
      still();
      lastBlock[net] = blocks[blocks.length - 1].block64 ? { b64: blocks[blocks.length - 1].block64 } : blocks[blocks.length - 1].block;
      st = mergeScan(st, r);
      const hashes = { ...st.hashes };
      for (const b of blocks) hashes[b.height] = b.hash;
      const keep = Object.keys(hashes).map(Number).sort((a, b) => b - a).slice(0, REORG_DEPTH);
      st = { ...st, height: after, hashes: Object.fromEntries(keep.map(h => [h, hashes[h]])) };
      await saveState(k.setId, st, net);
      // Blocks a minute, for "about N minutes left".
      // Blocks a minute, recent steps weighing most (the whole-run average made "93.9 h" out of one long wait).
      const stepRate = (blocks.length / Math.max(1, Date.now() - stepAt)) * 60000;
      stepAt = Date.now();
      rate = rate == null ? stepRate : rate * 0.7 + stepRate * 0.3;
      const perMin = rate || ((st.height - startH) / Math.max(1, Date.now() - started)) * 60000;
      setProgress(net, { ...progressOf[net], height: st.height, perMin, step: lastStep, from: progressOf[net]?.from ?? startH });
    }
    // Round 102: the mempool — payments not in a block yet show at once (and ours being spent).
    st = { ...st, top: top.height, at: Date.now(), pool: await poolScan(net, transport, e, k, st, max).catch(() => st.pool || null) };
    still();
    await saveState(k.setId, st, net);
    setProgress(net, { state: 'synced', height: st.height, top: top.height });
    return st;
  } catch (err) {
    if (err?.code === 'restarted') throw err;
    // The reason is kept in words for the scan line (a node that did not answer, a block it refused…).
    setProgress(net, { ...(progressOf[net] || {}), state: 'error', error: String(err?.code || err?.message || err), detail: String(err?.message || err || '').slice(0, 160) });
    throw err;
  }
}

/**
 * Round 106 — "Test the connection": the host's own test (each node; the real scan path near the top)
 * and this device's scan of the blocks it brought, timed. → a report object.
 */
export async function testChain(net = 'xmr', { transport = chainTransport({ net }), eng = null, keys = null } = {}) {
  if (!transport?.diag) throw Object.assign(new Error('no_host'), { code: 'no_host' });
  const r = await transport.diag();
  const out = { nodes: r.nodes || r, pipeline: r.pipeline || null, scan: null };
  const sample = r.pipeline?.sample || [];
  if (sample.length) {
    try {
      const k = await keysNow(keys, net);
      const e = eng || await engine(net);
      const t0 = Date.now();
      const s = await e.call({ op: 'scan', spend: k.spend, view: k.view, blocks: sample, ownKeyImages: [], maxSubaddress: await maxSub() });
      out.scan = { blocks: sample.length, ms: Date.now() - t0, error: s.error || null, found: (s.outputs || []).length };
    } catch (err) { out.scan = { error: String(err?.message || err) }; }
  }
  if (out.pipeline) delete out.pipeline.sample;
  return out;
}

/**
 * Round 110 — "still 0 wow after all scanning": is THIS transaction yours? Checked here with your
 * view key (xmr/checkPayment.js). → { mine: [{ i, mine: subaddress, amount }], total, height, … }
 */
export async function checkReceived(net, txid, { transport = chainTransport({ net }), keys = null } = {}) {
  if (!transport?.tx) throw Object.assign(new Error('no_host'), { code: 'no_host' });
  const all = keys || await W.wallets();
  if (!all) throw Object.assign(new Error('no_wallet'), { code: 'no_wallet' });
  const k = keys || all[net].keys;
  return checkPayment({ net, txid, transport, keys: { view: k.view, pubSpend: k.pubSpend }, max: await maxSub() });
}

/** The chain's height now (the "Scan from" page shows it). */
export async function chainTop(net = 'xmr', transport = chainTransport({ net })) {
  if (!transport) throw Object.assign(new Error('no_host'), { code: 'no_host' });
  return transport.info();
}

/** The pool's transactions scanned: { in: [{ tx, amount, sub }], out: [txid] } — what waits for a block. */
async function poolScan(net, transport, e, k, st, max) {
  if (!transport.pool) return null;
  const txs = await transport.pool();
  if (!txs.length) return { in: [], out: [], at: Date.now() };
  let template = lastBlock[net];
  if (!template) { const [b] = await transport.blocks(Math.max(1, st.height - 1), 1); template = b?.block64 ? { b64: b.block64 } : b?.block; }
  if (!template) return null;
  const own = st.outputs.filter(o => !o.spent).map(o => o.keyImage);
  const r = await e.call({ op: 'pool', spend: k.spend, view: k.view, ...(template.b64 ? { template64: template.b64 } : { template }), txs, ownKeyImages: own, maxSubaddress: max });
  if (r.error) return null;
  const confirmed = new Set(st.outputs.map(o => o.tx));
  return { in: (r.outputs || []).filter(o => !confirmed.has(o.tx)).map(o => ({ tx: o.tx, amount: o.amount, sub: o.sub ?? null })), out: [...new Set((r.spent || []).map(x => x.tx))], at: Date.now() };
}

/**
 * "Scan from": a day (ms) or { height } — what was seen is forgotten and scanned again. Round 102: a
 * scan already running stops first (it used to finish the old one and write over the new start).
 */
export async function rescanFrom(when, net = 'xmr', opts = {}) {
  const { setId } = await keysNow(opts.keys, net);
  gen[net] = (gen[net] || 0) + 1;
  const st = { ...emptyState(), ...(typeof when === 'object' && when && Number.isFinite(when.height) ? { fromHeight: when.height } : { from: new Date(when).getTime() }) };
  await saveState(setId, st, net);
  setProgress(net, { state: 'syncing', height: null, top: null });
  return syncChain(net, opts);
}

/** The balance as the wallet screen shows it (null until a first scan finished). */
export async function chainBalance(net = 'xmr') {
  const pub = await W.walletPublic();
  if (!pub) return null;
  const st = await loadState(pub.setId, net);
  if (st.height == null || st.top == null) return null;
  return { ...balanceOf(st, st.top, NETS[net].lock), synced: st.height >= st.top, height: st.height };
}
export const xmrBalance = () => chainBalance('xmr');
export async function chainHistory(net = 'xmr') {
  const pub = await W.walletPublic();
  if (!pub) return [];
  const st = await loadState(pub.setId, net);
  return historyOf(st, st.top);
}
export const xmrHistory = () => chainHistory('xmr');

// ── send ──────────────────────────────────────────────────────────────────────
const SPEEDS = { slow: 0, normal: 1, fast: 2 };

/** The number of outputs in a compact distribution (LEB128 per-block counts). Pure — tested. */
export function countsTotal(bytes) {
  let total = 0; let cur = 0; let mul = 1;
  for (const x of bytes || []) {
    cur += (x & 0x7f) * mul;
    if (x & 0x80) mul *= 128; else { total += cur; cur = 0; mul = 1; }
  }
  return total;
}

/** Builds and signs (nothing is broadcast). → { tx, hash, fee, keyImages, amount, speed, fees }
 *  Round 112: `onStep` hears 'chain' (the outputs list), 'fee', 'ring' (the outputs it mixes with)
 *  — the Review button says which (it "didn't react in any way"). */
export async function buildXmr({ net = 'xmr', to, amount, sweep = false, speed = 'normal', transport = chainTransport({ net }), eng = null, keys = null, onStep = null }) {
  if (!transport) throw Object.assign(new Error('no_host'), { code: 'no_host' });
  const step = (x, p = null) => { try { onStep?.(x, p); } catch { /* the screen's */ } };
  const k = await keysNow(keys, net);
  const e = eng || await engine(net);
  const st = await loadState(k.setId, net);
  step('chain');
  const d = await transport.distribution(0, (have, top) => step('chain', { have, top }));
  if (!(await e.setCounts(d.counts, d.start))) throw new Error('distribution');
  const total = countsTotal(d.counts);
  const latest = d.end - 1;
  const inputs = pickInputs(st, latest + 1, BigInt(amount || 0), { sweep, lock: NETS[net].lock });
  if (!inputs.length) throw Object.assign(new Error('funds'), { code: 'funds' });
  step('fee');
  const f = await transport.fee();
  const rate = (s) => BigInt((f.fees && f.fees[SPEEDS[s]]) || f.fee);
  const seed = hex(secureRandom(32));
  const decoys = {};
  let r = null;
  for (let round = 0; round < 12; round++) {
    r = await e.call({ op: 'send', spend: k.spend, view: k.view, seed, latest, outputs: inputs.map(o => o.out), decoys,
      destinations: [{ address: to, amount: String(amount || 1) }], sweep, feePerWeight: Number(rate(speed)), feeMask: Number(f.mask || 10000) });
    if (!r.need) break;
    step('ring');
    const want = r.need.filter(i => !(i in decoys));
    // Round 112: an output past the chain's end can only be this wallet's own record of a coin, out
    // of step with the chain (a node fails the whole request for it) — said as such.
    if (total && want.some(i => i >= total)) throw Object.assign(new Error('stale'), { code: 'stale' });
    for (let i = 0; i < want.length; i += 1000) {
      const part = want.slice(i, i + 1000);
      const outs = await transport.outs(part);
      part.forEach((idx, j) => { const o = outs[j]; decoys[idx] = o && o.unlocked !== false ? [o.key, o.mask] : null; });
    }
  }
  if (!r || r.need) throw new Error('decoys');
  if (r.error) {
    if (/NotEnoughFunds|funds/i.test(r.error)) throw Object.assign(new Error('funds'), { code: 'funds' });
    if (/bad_address/.test(r.error)) throw Object.assign(new Error('address'), { code: 'address' });
    throw new Error(r.error);
  }
  const fee = BigInt(r.fee);
  const spentIn = inputs.reduce((sum, o) => sum + BigInt(o.amount), 0n);
  // The other speeds' fees, from this one (the fee is the weight times the rate).
  const fees = Object.fromEntries(Object.keys(SPEEDS).map(x => [x, (fee * rate(x)) / rate(speed)]));
  return { ...r, net, fee, fees, speed, amount: sweep ? spentIn - fee : BigInt(amount), inputs: inputs.map(o => o.keyImage) };
}

/** Broadcasts a signed payment and marks its inputs as spending (until the scan sees it). */
export async function broadcastXmr(built, { to, net = built.net || 'xmr', transport = chainTransport({ net }), keys = null } = {}) {
  await transport.send(built.tx);
  const { setId } = await keysNow(keys, net);
  const st = await loadState(setId, net);
  await saveState(setId, { ...st, pending: [...st.pending, { hash: built.hash, keyImages: built.keyImages, amount: String(built.amount), fee: String(built.fee), to, at: Date.now() }] }, net);
  return built.hash;
}
