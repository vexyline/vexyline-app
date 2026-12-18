/**
 * "CHECK A PAYMENT" (round 110) — "still 0 wow after all scanning". Given a transaction (its ID), this
 * device works out with ITS OWN view key whether any of its outputs are this wallet's — the same
 * CryptoNote rules a scan applies, written out so each step can be told:
 *   derivation       D = 8·v·R          (R: the transaction's public key, or its additional key i)
 *   output scalar    s = Hs(D ‖ varint(i))
 *   view tag         keccak("view_tag" ‖ D ‖ varint(i))[0]   (the scan's quick filter)
 *   whose output     K − s·G = the spend key of the main address or of a subaddress (0, j)
 *   amount           ecdh ⊕ keccak("amount" ‖ s)[0..8]
 * Nothing leaves the device; the answer says which outputs are yours, their amounts and the block —
 * and the wallet scans that block again. Monero and Wownero (whose RingCT types are Monero's + 2).
 */
import { ed25519 } from '@noble/curves/ed25519';
import { keccak_256 } from '@noble/hashes/sha3';
import { unhex, hex } from '../cryptonote';

const L = ed25519.CURVE.n;
const G = ed25519.ExtendedPoint.BASE;
const leToBig = (b) => { let x = 0n; for (let i = b.length - 1; i >= 0; i--) x = (x << 8n) + BigInt(b[i]); return x; };
const bigToLe = (x, n = 32) => { const out = new Uint8Array(n); for (let i = 0; i < n; i++) { out[i] = Number(x & 255n); x >>= 8n; } return out; };
const varint = (n) => { const out = []; let x = n; while (x >= 0x80) { out.push((x & 0x7f) | 0x80); x >>>= 7; } out.push(x); return out; };
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0); const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
const TEXT = (s) => new TextEncoder().encode(s);

/** A byte reader. */
function reader(b) {
  let i = 0;
  const r = {
    get pos() { return i; },
    byte() { if (i >= b.length) throw new Error('short'); return b[i++]; },
    bytes(n) { if (i + n > b.length) throw new Error('short'); const o = b.slice(i, i + n); i += n; return o; },
    varint() { let x = 0n, sh = 0n; for (;;) { const c = r.byte(); x |= BigInt(c & 0x7f) << sh; if (!(c & 0x80)) return x; sh += 7n; } },
  };
  return r;
}

/**
 * A transaction's bytes (pruned or whole) → what checking needs: { version, outputs: [{ key, tag }],
 * extra, rctType, ecdh: [8 bytes] }. Pure — tested. `wow`: Wownero's RingCT type numbers.
 */
export function readTx(bytes, { wow = false } = {}) {
  const r = reader(bytes);
  const version = Number(r.varint());
  r.varint();   // unlock time
  const nIn = Number(r.varint());
  for (let k = 0; k < nIn; k++) {
    const t = r.byte();
    if (t === 0xff) { r.varint(); continue; }               // coinbase: the height
    if (t !== 0x02) throw new Error('input');
    r.varint();                                              // amount
    const n = Number(r.varint()); for (let j = 0; j < n; j++) r.varint();
    r.bytes(32);                                             // key image
  }
  const nOut = Number(r.varint());
  const outputs = [];
  for (let k = 0; k < nOut; k++) {
    const amount = r.varint();
    const t = r.byte();
    if (t === 0x02) outputs.push({ key: r.bytes(32), tag: null, amount });
    else if (t === 0x03) { const key = r.bytes(32); outputs.push({ key, tag: r.byte(), amount }); } else throw new Error('output');
  }
  const extra = r.bytes(Number(r.varint()));
  let rctType = 0; const ecdh = [];
  if (version === 2 && r.pos < bytes.length) {
    rctType = r.byte();
    const t = wow && rctType >= 2 ? rctType - 2 : rctType;   // Wownero: Monero's numbers + 2
    if (rctType !== 0) {
      r.varint();   // fee
      // Compact amounts (8 bytes) since Bulletproofs 2 (type 4); before, mask and amount (64 bytes).
      for (let k = 0; k < nOut; k++) ecdh.push(t >= 4 ? r.bytes(8) : r.bytes(64));
    }
  }
  return { version, outputs, extra, rctType, ecdh };
}

/** The public keys in a transaction's extra → { main: [R…], additional: [Ri…] }. Pure — tested. */
export function txKeys(extra) {
  const r = reader(extra);
  const main = []; let additional = [];
  try {
    while (r.pos < extra.length) {
      const tag = r.byte();
      if (tag === 0x01) main.push(r.bytes(32));
      else if (tag === 0x02) r.bytes(Number(r.varint()));                       // nonce (payment id)
      else if (tag === 0x04) { const n = Number(r.varint()); additional = Array.from({ length: n }, () => r.bytes(32)); }
      else if (tag === 0x00) break;                                             // padding
      else if (tag === 0xde) r.bytes(Number(r.varint()));                       // merge-mining
      else break;                                                               // unknown: stop
    }
  } catch { /* a short extra: what was read */ }
  return { main, additional };
}

const scalarOf = (b) => leToBig(b) % L;
/** The spend keys of the main address and of subaddresses (0, 1…max) → Map(hex → index). */
export function spendKeys(keys, max = 50) {
  const m = new Map([[hex(keys.pubSpend), 0]]);
  const B = ed25519.ExtendedPoint.fromHex(keys.pubSpend);
  for (let j = 1; j <= max; j++) {
    const s = scalarOf(keccak_256(cat(TEXT('SubAddr\0'), keys.view, new Uint8Array([0, 0, 0, 0]), new Uint8Array([j & 255, (j >>> 8) & 255, (j >>> 16) & 255, (j >>> 24) & 255]))));
    m.set(hex(B.add(G.multiply(s)).toRawBytes()), j);
  }
  return m;
}

/**
 * Which outputs of a transaction are this wallet's → { outputs: [{ i, tag, mine: null | j, amount }],
 * mine: [...], total }. `keys`: { view (32 bytes), pubSpend (32 bytes) }. Pure — tested.
 */
export function checkTx(tx, keys, { max = 50, table = null } = {}) {
  const { main, additional } = txKeys(tx.extra);
  const ours = table || spendKeys(keys, max);
  const v = scalarOf(keys.view);
  const derive = (R) => { try { return ed25519.ExtendedPoint.fromHex(R).multiply(v).multiply(8n).toRawBytes(); } catch { return null; } };
  const ds = main.map(derive).filter(Boolean);
  const out = tx.outputs.map((o, i) => {
    const cands = [...ds, ...(additional[i] ? [derive(additional[i])].filter(Boolean) : [])];
    let best = { i, tag: o.tag == null ? 'none' : 'other', mine: null, amount: null };
    for (const D of cands) {
      const sBytes = bigToLe(scalarOf(keccak_256(cat(D, new Uint8Array(varint(i))))));
      const tag = keccak_256(cat(TEXT('view_tag'), D, new Uint8Array(varint(i))))[0];
      const tagOk = o.tag == null || o.tag === tag;
      if (tagOk && best.tag !== 'ours') best = { ...best, tag: o.tag == null ? 'none' : 'ours' };
      let rest;
      try { rest = ed25519.ExtendedPoint.fromHex(o.key).subtract(G.multiply(scalarOf(sBytes))).toRawBytes(); } catch { continue; }
      const j = ours.get(hex(rest));
      if (j == null) continue;
      let amount = o.amount || 0n;
      if (tx.ecdh[i]?.length === 8) {
        // Compact (Bulletproofs 2 on): amount ⊕ keccak("amount" ‖ s)[0..8].
        const mask = keccak_256(cat(TEXT('amount'), sBytes)).slice(0, 8);
        amount = leToBig(tx.ecdh[i].map((x, k) => x ^ mask[k]));
      } else if (tx.ecdh[i]?.length === 64) {
        // The first RingCT types: amount + Hs(Hs(s)), a scalar.
        const h1 = bigToLe(scalarOf(keccak_256(sBytes)));
        const h2 = scalarOf(keccak_256(h1));
        amount = ((leToBig(tx.ecdh[i].slice(32, 64)) - h2) % L + L) % L;
      }
      best = { i, tag: o.tag == null ? 'none' : 'ours', mine: j, amount };
      break;
    }
    return best;
  });
  const mine = out.filter(o => o.mine != null);
  return { outputs: out, mine, total: mine.reduce((s, o) => s + (o.amount || 0n), 0n) };
}

/** The whole check for a transaction ID: fetched (host or node), read, checked. */
export async function checkPayment({ net, txid, transport, keys, max = 50 }) {
  const id = String(txid || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(id)) throw Object.assign(new Error('bad_id'), { code: 'bad_id' });
  const r = await transport.tx(id);
  if (!r?.hex) throw Object.assign(new Error('not_found'), { code: 'not_found' });
  const tx = readTx(unhex(r.hex), { wow: net === 'wow' });
  return { ...checkTx(tx, keys, { max }), height: r.height ?? null, inPool: !!r.inPool, outputsCount: tx.outputs.length };
}
