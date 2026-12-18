/**
 * SOLANA (round 98): the account from the 12 words (m/44'/501'/0'/0' — what Phantom, Solflare and
 * Backpack show for the same words), its balance, recent activity, and sending SOL.
 *
 * A transfer is built here byte by byte (no SDK): a legacy message — header, the three accounts (you,
 * them, the System Program), a recent blockhash, one System "transfer" instruction (index 2, u64
 * lamports) — signed with ed25519 and sent to an RPC node. The RPC node sees your address and IP
 * address, like any wallet's; it never sees a key.
 */
import { ed25519 } from '@noble/curves/ed25519';
import { base58, base64 } from '@scure/base';
import { sha256 } from '@noble/hashes/sha256';
import { slip10Ed25519, PATHS } from './hd';

export const LAMPORTS = 1_000_000_000;
// Round 99: the Solana Foundation's public endpoint refuses requests from browsers (403), so the web
// app could not reach it — PublicNode first (it answers browsers), the Foundation's as a fallback.
export const DEFAULT_RPCS = ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'];
export const DEFAULT_RPC = DEFAULT_RPCS[0];
const SYSTEM_PROGRAM = new Uint8Array(32);

/** seed (64 bytes) → { secret (32), publicKey (32), address } */
export function solanaAccount(seed, account = 0) {
  const { key } = slip10Ed25519(seed, PATHS.sol(account));
  const publicKey = ed25519.getPublicKey(key);
  return { secret: key, publicKey, address: base58.encode(publicKey) };
}

/** A Solana address: base58 of 32 bytes on the curve (a wallet; not a program-derived address). */
export function checkSolAddress(a) {
  try {
    const b = base58.decode(String(a || '').trim());
    if (b.length !== 32) return false;
    ed25519.ExtendedPoint.fromHex(b);
    return true;
  } catch { return false; }
}

/** "1.5" → 1500000000n (no float rounding). */
export function toLamports(sol) {
  const m = String(sol || '').trim().match(/^(\d+)(?:[.,](\d{0,9}))?$/);
  if (!m) return null;
  return BigInt(m[1]) * 1_000_000_000n + BigInt((m[2] || '').padEnd(9, '0') || '0');
}
export const fromLamports = (l) => {
  const n = BigInt(l || 0);
  const whole = n / 1_000_000_000n;
  const frac = (n % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
};

// compact-u16 ("shortvec")
function shortvec(n) { const out = []; let x = n; for (;;) { let b = x & 0x7f; x >>= 7; if (x) b |= 0x80; out.push(b); if (!x) break; } return out; }
const u32le = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const u64le = (big) => { const out = []; let x = BigInt(big); for (let i = 0; i < 8; i++) { out.push(Number(x & 255n)); x >>= 8n; } return out; };

/**
 * A legacy message from instructions (round 99 — tokens need more than one): accounts ordered
 * signer+writable, signer, writable, read-only (the payer first), then the instructions by index.
 *   ix = { program: Uint8Array(32), keys: [{ key, signer, writable }], data: number[] }
 */
export function compileMessage(payer, instructions, recentBlockhash) {
  const bh = typeof recentBlockhash === 'string' ? base58.decode(recentBlockhash) : recentBlockhash;
  if (bh.length !== 32) throw new Error('bad_blockhash');
  const metas = new Map();
  const note = (key, signer, writable) => {
    const id = base58.encode(key);
    const m = metas.get(id) || { key, signer: false, writable: false, order: metas.size };
    m.signer ||= signer; m.writable ||= writable;
    metas.set(id, m);
  };
  note(payer, true, true);
  for (const ix of instructions) { for (const k of ix.keys) note(k.key, !!k.signer, !!k.writable); note(ix.program, false, false); }
  const rank = (m) => (m.signer ? (m.writable ? 0 : 1) : (m.writable ? 2 : 3));
  const list = [...metas.values()].sort((a, b) => rank(a) - rank(b) || a.order - b.order);
  const at = new Map(list.map((m, i) => [base58.encode(m.key), i]));
  const signers = list.filter(m => m.signer).length;
  const roSigned = list.filter(m => m.signer && !m.writable).length;
  const roUnsigned = list.filter(m => !m.signer && !m.writable).length;
  const out = [signers, roSigned, roUnsigned, ...shortvec(list.length)];
  for (const m of list) out.push(...m.key);
  out.push(...bh, ...shortvec(instructions.length));
  for (const ix of instructions) {
    out.push(at.get(base58.encode(ix.program)), ...shortvec(ix.keys.length), ...ix.keys.map(k => at.get(base58.encode(k.key))), ...shortvec(ix.data.length), ...ix.data);
  }
  return new Uint8Array(out);
}

// Solana Pay (round 99): a payment request's `reference` keys ride along, read-only, so the payee
// finds the transaction by them (our own checkout does — cryptopay.rs).
const refKeys = (refs) => (refs || []).map(r => ({ key: typeof r === 'string' ? base58.decode(r) : r }));
const transferIx = (from, to, lamports, refs) => ({ program: SYSTEM_PROGRAM, keys: [{ key: from, signer: true, writable: true }, { key: to, writable: true }, ...refKeys(refs)], data: [...u32le(2), ...u64le(lamports)] });

// Round 100 — fee speed: a priority fee (ComputeBudget: a compute-unit limit and a price per unit,
// in micro-lamports). None at "Slow"; the network's recent median at "Normal"; more at "Fast" —
// capped (PRIORITY_CAP lamports at most), shown before signing.
export const COMPUTE_BUDGET = base58.decode('ComputeBudget111111111111111111111111111111');
export const PRIORITY_CAP = 500000n;   // 0.0005 SOL — never more priority fee than this
export function budgetIxs(budget) {
  if (!budget?.price || !budget?.limit) return [];
  const price = BigInt(budget.price); const limit = Number(budget.limit);
  return [
    { program: COMPUTE_BUDGET, keys: [], data: [2, ...u32le(limit)] },
    { program: COMPUTE_BUDGET, keys: [], data: [3, ...u64le(price)] },
  ];
}
/** The priority fee of a budget, in lamports. Pure — tested. */
export const priorityLamports = (budget) => (budget?.price && budget?.limit ? (BigInt(budget.price) * BigInt(budget.limit) + 999999n) / 1000000n : 0n);

/** The message of a SOL transfer (what is signed). Pure — tested. */
export const transferMessage = (from, to, lamports, recentBlockhash, refs = [], budget = null) => compileMessage(from, [...budgetIxs(budget), transferIx(from, to, lamports, refs)], recentBlockhash);

/** Sign a compiled message → the wire transaction (base64) and its signature. */
function signMessage(account, msg) {
  const sig = ed25519.sign(msg, account.secret);
  return { tx: base64.encode(new Uint8Array([...shortvec(1), ...sig, ...msg])), signature: base58.encode(sig) };
}

/** Sign → the wire transaction (base64). */
export function signedTransfer(account, to, lamports, recentBlockhash, refs = [], budget = null) {
  const toKey = base58.decode(to);
  if (toKey.length !== 32) throw new Error('bad_address');
  if (base58.encode(toKey) === account.address) throw new Error('same_address');
  return signMessage(account, transferMessage(account.publicKey, toKey, lamports, recentBlockhash, refs, budget));
}

// ── SPL tokens (round 99: "USDT or USDC on Solana") ───────────────────────
export const TOKEN_PROGRAM = base58.decode('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
export const ATA_PROGRAM = base58.decode('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const onCurve = (b) => { try { ed25519.ExtendedPoint.fromHex(b); return true; } catch { return false; } };
/** A program-derived address: sha256(seeds ‖ bump ‖ program ‖ "ProgramDerivedAddress"), off the curve. */
export function findProgramAddress(seeds, program) {
  const tag = new TextEncoder().encode('ProgramDerivedAddress');
  for (let bump = 255; bump >= 0; bump--) {
    const h = sha256(new Uint8Array([...seeds.flatMap(x => [...x]), bump, ...program, ...tag]));
    if (!onCurve(h)) return { address: h, bump };
  }
  throw new Error('no_pda');
}
/** The owner's token account for a mint (the "associated token account"). */
export const associatedTokenAccount = (owner, mint) => findProgramAddress([owner, TOKEN_PROGRAM, mint], ATA_PROGRAM).address;

/**
 * A token transfer: make the receiver's token account when missing (idempotent — the program itself
 * checks it is THE associated account, so a wrong one fails rather than loses anything), then
 * TransferChecked (amount and decimals both checked by the token program).
 */
export function tokenTransferMessage(owner, toOwner, mint, amount, decimals, recentBlockhash, refs = [], budget = null) {
  const from = associatedTokenAccount(owner, mint);
  const to = associatedTokenAccount(toOwner, mint);
  const createIx = { program: ATA_PROGRAM, data: [1], keys: [
    { key: owner, signer: true, writable: true }, { key: to, writable: true }, { key: toOwner }, { key: mint }, { key: SYSTEM_PROGRAM }, { key: TOKEN_PROGRAM },
  ] };
  const transferIx2 = { program: TOKEN_PROGRAM, data: [12, ...u64le(amount), decimals], keys: [
    { key: from, writable: true }, { key: mint }, { key: to, writable: true }, { key: owner, signer: true }, ...refKeys(refs),
  ] };
  return compileMessage(owner, [...budgetIxs(budget), createIx, transferIx2], recentBlockhash);
}

// ── RPC ───────────────────────────────────────────────────────────────────
let rpcUrls = DEFAULT_RPCS;
/** Your own node(s) first when set (Wallet → More → Networks); the defaults after. */
export const setSolanaRpc = (urls) => { const list = [].concat(urls || []).filter(Boolean); rpcUrls = list.length ? list : DEFAULT_RPCS; };
/**
 * Round 107 — "USDT · Solana could not be reached": the free endpoints a browser can ask often refuse
 * the token request (getTokenAccountsByOwner), and Solana's own refuses browsers. Now an endpoint that
 * refuses a READ is passed over for the next, and when none answers, your host asks them (as a server:
 * no browser limits) — `setSolanaRelay` is given the way to it. A refused SEND is final (not retried).
 */
let relay = null;
export const setSolanaRelay = (fn) => { relay = fn; };
export async function rpc(method, params, { urls = rpcUrls, fetchImpl = globalThis.fetch, via = relay } = {}) {
  let last = null;
  const send = method === 'sendTransaction';
  for (const url of urls) {
    try {
      const res = await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      if (!res.ok) { last = Object.assign(new Error(`rpc_http_${res.status}`), { status: res.status }); continue; }
      const j = await res.json();
      if (j.error) {
        const e = Object.assign(new Error(j.error.message || 'rpc_error'), { code: j.error.code, final: send });
        if (send) throw e;
        last = e; continue;
      }
      return j.result;
    } catch (e) { if (e.final) throw e; last = e; }
  }
  if (via) {
    let r = null;
    try { r = await via(method, params); } catch (e) { last = last || e; }
    if (r && r.error) throw Object.assign(new Error(r.error.message || 'rpc_error'), { code: r.error.code, final: true });
    if (r && 'result' in r) return r.result;
  }
  throw last || new Error('rpc_unreachable');
}
export async function solBalance(address) { return BigInt((await rpc('getBalance', [address, { commitment: 'confirmed' }]))?.value || 0); }
export async function solActivity(address, limit = 15, before = null) {
  const list = await rpc('getSignaturesForAddress', [address, { limit, ...(before ? { before } : {}) }]);
  return (list || []).map(x => ({ id: x.signature, at: x.blockTime ? x.blockTime * 1000 : null, ok: !x.err, err: x.err || null, memo: x.memo || null }));
}
export const solTransaction = (sig) => rpc('getTransaction', [sig, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]);
/**
 * Fee speeds (round 100): recent priority fees on the accounts a transfer writes → Slow (none),
 * Normal (the median), Fast (the 75th percentile × 2) — each capped at PRIORITY_CAP.
 */
export async function solSpeeds(accounts, limit) {
  let fees = [];
  try { fees = ((await rpc('getRecentPrioritizationFees', [accounts])) || []).map(x => Number(x.prioritizationFee || 0)).filter(x => x > 0).sort((a, b) => a - b); } catch { /* none known */ }
  const at = (q) => (fees.length ? fees[Math.min(fees.length - 1, Math.floor(q * fees.length))] : 0);
  const cap = (price) => { const max = Number((PRIORITY_CAP * 1000000n) / BigInt(limit)); return Math.min(Math.max(0, Math.round(price)), max); };
  const normal = cap(Math.max(at(0.5), 1000));
  const fast = cap(Math.max(at(0.75) * 2, normal * 2, 10000));
  return { slow: null, normal: { price: normal, limit }, fast: { price: fast, limit } };
}
/** The fee of one simple transfer, in lamports (5000 per signature today; asked, not assumed). */
export async function solFee(account, to) {
  const { value } = await rpc('getLatestBlockhash', [{ commitment: 'finalized' }]);
  const msg = transferMessage(account.publicKey, base58.decode(to), 1n, value.blockhash);
  const r = await rpc('getFeeForMessage', [base64.encode(msg), { commitment: 'confirmed' }]);
  return BigInt(r?.value ?? 5000);
}
/**
 * Token balances → { mint: { amount, decimals } }.
 * Round 108 — "USDT · Solana could not be reached": PublicNode (the first endpoint) refuses
 * getTokenAccountsByOwner ("Request blocked" — an "indexed request"). For the tokens the wallet shows,
 * their ACCOUNTS are known without asking: each is the associated token account of (you, the mint) —
 * read all at once with getMultipleAccounts, which it allows. A token not there yet reads as 0.
 * With no mints given, the old way (every token account of the owner).
 */
export async function solTokens(address, mints = [], { call = rpc } = {}) {
  const out = {};
  const add = (info) => {
    if (!info?.mint) return;
    const amt = BigInt(info.tokenAmount?.amount || 0);
    out[info.mint] = { amount: (out[info.mint]?.amount || 0n) + amt, decimals: info.tokenAmount?.decimals ?? 0 };
  };
  const list = [...new Set((mints || []).filter(Boolean))];
  if (list.length) {
    const owner = base58.decode(address);
    const atas = list.map(m => base58.encode(associatedTokenAccount(owner, base58.decode(m))));
    const r = await call('getMultipleAccounts', [atas, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
    (r?.value || []).forEach((acc, i) => {
      const info = acc?.data?.parsed?.info;
      if (info) add(info); else out[list[i]] = { amount: 0n, decimals: null };
    });
    return out;
  }
  const r = await call('getTokenAccountsByOwner', [address, { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' }, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  for (const a of r?.value || []) add(a.account?.data?.parsed?.info);
  return out;
}
export async function mintDecimals(mint) {
  const r = await rpc('getTokenSupply', [mint]);
  return r?.value?.decimals ?? null;
}
export async function sendToken(account, toOwner, mint, amount, decimals, refs = [], budget = null) {
  const { value } = await rpc('getLatestBlockhash', [{ commitment: 'finalized' }]);
  const msg = tokenTransferMessage(account.publicKey, base58.decode(toOwner), base58.decode(mint), amount, decimals, value.blockhash, refs, budget);
  const { tx, signature } = signMessage(account, msg);
  const sent = await rpc('sendTransaction', [tx, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
  return sent || signature;
}
export const solHeight = async () => Number(await rpc('getSlot', [{ commitment: 'confirmed' }]));

export async function sendSol(account, to, lamports, refs = [], budget = null) {
  const { value } = await rpc('getLatestBlockhash', [{ commitment: 'finalized' }]);
  const { tx, signature } = signedTransfer(account, to, lamports, value.blockhash, refs, budget);
  const sent = await rpc('sendTransaction', [tx, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
  return sent || signature;
}
