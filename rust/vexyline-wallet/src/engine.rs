use std::{collections::HashMap, future::Future, pin::pin, sync::Mutex, task::{Context, Poll, Waker}};

use curve25519_dalek::{constants::ED25519_BASEPOINT_POINT, EdwardsPoint};
use rand_chacha::ChaCha20Rng;
use rand_core::{RngCore, SeedableRng};
use serde_json::{json, Value};
use zeroize::Zeroizing;

use monero_wallet as mw;

use mw::{
    address::{MoneroAddress, Network, SubaddressIndex},
    block::Block,
    ed25519::{CompressedPoint, Point, Scalar},
    interface::{EvaluateUnlocked, FeeRate, InterfaceError, ProvidesBlockchainMeta, ProvidesUnvalidatedDecoys, ScannableBlock, TransactionsError},
    ringct::RctType,
    send::{Change, SignableTransaction},
    transaction::{Input, Pruned, Transaction},
    OutputWithDecoys, Scanner, ViewPair, WalletOutput,
};

#[cfg(not(feature = "wow"))]
pub const RING_LEN: u8 = 16;
/// Wownero: rings of 22 (`HF_VERSION_MIN_MIXIN_21`).
#[cfg(feature = "wow")]
pub const RING_LEN: u8 = 22;
pub const NET: &str = if cfg!(feature = "wow") { "wow" } else { "xmr" };

// ── addresses as text ──
// Monero: monero-address. Wownero: the same keys, its own prefixes (4146 / 6810 integrated / 12208
// subaddress, varint-encoded — two bytes each, which monero-address cannot write), Monero's base58
// with the Keccak checksum. Inside the engine a Wownero address is a MoneroAddress with the same
// keys and kind: only the text differs.
#[cfg(not(feature = "wow"))]
fn addr_text(a: &MoneroAddress) -> String { a.to_string() }
#[cfg(not(feature = "wow"))]
fn addr_parse(s: &str) -> Option<MoneroAddress> { MoneroAddress::from_str(Network::Mainnet, s).ok() }
#[cfg(feature = "wow")]
mod wow_address {
    use super::*;
    use mw::address::AddressType;
    const LEGACY: u64 = 4146;
    const INTEGRATED: u64 = 6810;
    const SUBADDRESS: u64 = 12208;
    fn varint(mut x: u64, out: &mut Vec<u8>) {
        loop { let b = (x & 0x7f) as u8; x >>= 7; if x == 0 { out.push(b); break; } out.push(b | 0x80); }
    }
    pub fn text(a: &MoneroAddress) -> String {
        let (tag, id) = match a.kind() {
            AddressType::LegacyIntegrated(id) => (INTEGRATED, Some(*id)),
            AddressType::Subaddress => (SUBADDRESS, None),
            _ => (LEGACY, None),
        };
        let mut v = Vec::with_capacity(73);
        varint(tag, &mut v);
        v.extend(a.spend().compress().to_bytes());
        v.extend(a.view().compress().to_bytes());
        if let Some(id) = id { v.extend(id); }
        monero_base58::encode_check(v)
    }
    pub fn parse(s: &str) -> Option<MoneroAddress> {
        let b = monero_base58::decode_check(s)?;
        let (mut tag, mut shift, mut i) = (0u64, 0u32, 0usize);
        loop { let x = *b.get(i)?; i += 1; tag |= u64::from(x & 0x7f) << shift; if x & 0x80 == 0 { break; } shift += 7; if shift > 63 { return None; } }
        let key = |at: usize| -> Option<Point> { CompressedPoint::from(<[u8; 32]>::try_from(b.get(at..at + 32)?).ok()?).decompress() };
        let (spend, view) = (key(i)?, key(i + 32)?);
        let rest = &b[i + 64..];
        let kind = match (tag, rest.len()) {
            (LEGACY, 0) => AddressType::Legacy,
            (SUBADDRESS, 0) => AddressType::Subaddress,
            (INTEGRATED, 8) => AddressType::LegacyIntegrated(rest.try_into().ok()?),
            _ => return None,
        };
        Some(MoneroAddress::new(Network::Mainnet, kind, spend, view))
    }
}
#[cfg(feature = "wow")]
fn addr_text(a: &MoneroAddress) -> String { wow_address::text(a) }
#[cfg(feature = "wow")]
fn addr_parse(s: &str) -> Option<MoneroAddress> { wow_address::parse(s) }

// ── keys ──
fn scalar(hex_str: &str) -> Result<Scalar, String> {
    let b = hex::decode(hex_str).map_err(|_| "bad_key".to_string())?;
    Scalar::read(&mut b.as_slice()).map_err(|_| "bad_key".to_string())
}
fn dalek(s: &Scalar) -> curve25519_dalek::Scalar { (*s).into() }
/// The view pair from the private spend and view keys (hex).
fn pair(spend: &str, view: &str) -> Result<(ViewPair, Zeroizing<Scalar>), String> {
    let spend = Zeroizing::new(scalar(spend)?);
    let view = Zeroizing::new(scalar(view)?);
    let spend_pub = Point::from(ED25519_BASEPOINT_POINT * dalek(&spend));
    Ok((ViewPair::new(spend_pub, view).map_err(|e| format!("{e:?}"))?, spend))
}
fn key_image(spend: &Scalar, out: &WalletOutput) -> String {
    let x = Zeroizing::new(dalek(spend) + dalek(&out.key_offset()));
    let h: EdwardsPoint = Point::biased_hash(out.key().compress().to_bytes()).into();
    let ki = Point::from(h * *x);
    hex::encode(ki.compress().to_bytes())
}

/// The address of (account 0, index n); n = 0 is the primary address.
pub fn address(spend: &str, view: &str, index: u32) -> Result<String, String> {
    let (p, _) = pair(spend, view)?;
    Ok(match SubaddressIndex::new(0, index) {
        None => addr_text(&p.legacy_address(Network::Mainnet)),
        Some(i) => addr_text(&p.subaddress(Network::Mainnet, i)),
    })
}

// ── scan ──
/// One block → our outputs and our spends.
pub fn scan(v: &Value) -> Result<Value, String> {
    let (p, spend) = pair(s(v, "spend")?, s(v, "view")?)?;
    // One block ({ block, txs, firstOutputIndex }) or many ({ blocks: [...] }) — many is cheaper: the
    // subaddress table is made once per call.
    let one = [v.clone()];
    let blocks: &[Value] = match v["blocks"].as_array() { Some(a) => a, None => &one };
    let mut own: std::collections::HashSet<String> = v["ownKeyImages"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_lowercase)).collect()).unwrap_or_default();
    let mut scanner = Scanner::new(p);
    let max = v["maxSubaddress"].as_u64().unwrap_or(200).min(100_000) as u32;
    for i in 1..=max { if let Some(si) = SubaddressIndex::new(0, i) { scanner.register_subaddress(si); } }
    let (mut outputs, mut spent) = (Vec::new(), Vec::new());
    for b in blocks {
        let block = Block::read(&mut blob(b, "block")?.as_slice()).map_err(|_| "bad_block")?;
        let (height, time) = (b["height"].clone(), b["time"].clone());
        let mut txs = Vec::new();
        for raw in blobs(b, "txs")? {
            txs.push(Transaction::<Pruned>::read(&mut raw.as_slice()).map_err(|_| "bad_tx")?);
        }
        if txs.len() != block.transactions.len() { return Err("tx_count".into()); }
        // Our spends: inputs whose key image is one of ours (the block's own list gives the hashes).
        for (tx, hash) in txs.iter().zip(block.transactions.iter()) {
            for input in &tx.prefix().inputs {
                if let Input::ToKey { key_image, .. } = input {
                    let k = hex::encode(key_image.to_bytes());
                    if own.contains(&k) { spent.push(json!({ "keyImage": k, "tx": hex::encode(hash), "height": height, "time": time })); }
                }
            }
        }
        // Round 102 lesson: without this index the library finds NOTHING in the block, in silence —
        // a block is refused instead (the wallet then says why, rather than showing 0).
        let first = Some(b["firstOutputIndex"].as_u64().ok_or("no_output_index")?);
        let found = scanner.scan(ScannableBlock { block, transactions: txs, output_index_for_first_ringct_output: first })
            .map_err(|e| format!("scan:{e:?}"))?
            .ignore_additional_timelock();
        // Found here and spent in a later block of the same call: seen too.
        for o in found.iter() { own.insert(key_image(&spend, o)); }
        outputs.extend(found.iter().map(|o| json!({
            "tx": hex::encode(o.transaction()), "i": o.index_in_transaction(), "global": o.index_on_blockchain(), "height": height, "time": time,
            "amount": o.commitment().amount.to_string(), "sub": o.subaddress().map(|x| x.address()),
            "keyImage": key_image(&spend, o), "out": hex::encode(o.serialize()),
            // What the node answers for this output (the library checks the node agrees before spending it).
            "key": hex::encode(o.key().compress().to_bytes()), "commitment": hex::encode(o.commitment().commit().compress().to_bytes()),
        })));
    }
    Ok(json!({ "outputs": outputs, "spent": spent }))
}

// ── bytes in: hex ("block") or, a third smaller than hex, base64 ("block64") — round 104 ──
fn b64(x: &str) -> Result<Vec<u8>, String> {
    use base64::Engine as _;
    base64::engine::general_purpose::STANDARD.decode(x).map_err(|_| "bad_base64".to_string())
}
fn blob(v: &Value, key: &str) -> Result<Vec<u8>, String> {
    if let Some(x) = v[format!("{key}64")].as_str() { return b64(x); }
    hex::decode(s(v, key)?).map_err(|_| format!("bad_{key}"))
}
fn blobs(v: &Value, key: &str) -> Result<Vec<Vec<u8>>, String> {
    if let Some(a) = v[format!("{key}64")].as_array() { return a.iter().map(|x| b64(x.as_str().unwrap_or_default())).collect(); }
    v[key].as_array().cloned().unwrap_or_default().iter().map(|x| hex::decode(x.as_str().unwrap_or_default()).map_err(|_| "bad_tx".to_string())).collect()
}

// ── the mempool (round 102) ──
/// Payments not yet in a block: transactions from the node's pool, scanned against a block we already
/// scanned (`template` — its header and miner transaction stand in; they are not ours). Found outputs
/// have no place on the chain yet (no global index): shown as arriving, never spent from.
pub fn pool(v: &Value) -> Result<Value, String> {
    let (p, spend) = pair(s(v, "spend")?, s(v, "view")?)?;
    let own: std::collections::HashSet<String> = v["ownKeyImages"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_lowercase)).collect()).unwrap_or_default();
    let mut block = Block::read(&mut blob(v, "template")?.as_slice()).map_err(|_| "bad_block")?;
    let mut hashes = Vec::new();
    let mut txs = Vec::new();
    for t in v["txs"].as_array().cloned().unwrap_or_default() {
        let h: [u8; 32] = hex::decode(t["hash"].as_str().unwrap_or_default()).ok().and_then(|b| b.try_into().ok()).ok_or("bad_tx")?;
        let raw = hex::decode(t["hex"].as_str().unwrap_or_default()).map_err(|_| "bad_tx")?;
        // A broken or unknown pool transaction is skipped (the pool is not consensus yet).
        if let Ok(tx) = Transaction::<Pruned>::read(&mut raw.as_slice()) { hashes.push(h); txs.push(tx); }
    }
    let mut spent = Vec::new();
    for (tx, hash) in txs.iter().zip(hashes.iter()) {
        for input in &tx.prefix().inputs {
            if let Input::ToKey { key_image, .. } = input {
                let k = hex::encode(key_image.to_bytes());
                if own.contains(&k) { spent.push(json!({ "keyImage": k, "tx": hex::encode(hash) })); }
            }
        }
    }
    block.transactions = hashes;
    let mut scanner = Scanner::new(p);
    let max = v["maxSubaddress"].as_u64().unwrap_or(200).min(100_000) as u32;
    for i in 1..=max { if let Some(si) = SubaddressIndex::new(0, i) { scanner.register_subaddress(si); } }
    let found = scanner.scan(ScannableBlock { block, transactions: txs, output_index_for_first_ringct_output: Some(0) })
        .map_err(|e| format!("scan:{e:?}"))?
        .ignore_additional_timelock();
    let outputs: Vec<Value> = found.iter().filter(|o| hashes_contains(&v["txs"], &hex::encode(o.transaction())))
        .map(|o| json!({ "tx": hex::encode(o.transaction()), "i": o.index_in_transaction(), "amount": o.commitment().amount.to_string(),
            "sub": o.subaddress().map(|x| x.address()), "keyImage": key_image(&spend, o) })).collect();
    Ok(json!({ "outputs": outputs, "spent": spent }))
}
fn hashes_contains(txs: &Value, h: &str) -> bool { txs.as_array().is_some_and(|a| a.iter().any(|t| t["hash"].as_str() == Some(h))) }

// ── send ──
static DIST: Mutex<Vec<u64>> = Mutex::new(Vec::new());

struct Provider { latest: usize, outs: HashMap<u64, Option<[Point; 2]>>, missing: Mutex<Vec<u64>> }
impl ProvidesBlockchainMeta for Provider {
    fn latest_block_number(&self) -> impl Send + Future<Output = Result<usize, InterfaceError>> { std::future::ready(Ok(self.latest)) }
}
impl ProvidesUnvalidatedDecoys for Provider {
    fn ringct_output_distribution(&self, range: impl Send + std::ops::RangeBounds<usize>) -> impl Send + Future<Output = Result<Vec<u64>, InterfaceError>> {
        // The distribution as the node gave it (cumulative, from the first RingCT block), cut at the end of the range.
        let d = DIST.lock().unwrap();
        let end = match range.end_bound() { std::ops::Bound::Included(n) => Some(*n + 1), std::ops::Bound::Excluded(n) => Some(*n), std::ops::Bound::Unbounded => None };
        let start_h = START.lock().map(|x| *x).unwrap_or(0) as usize;
        let cut = end.map(|e| e.saturating_sub(start_h).min(d.len())).unwrap_or(d.len());
        std::future::ready(Ok(d[..cut].to_vec()))
    }
    fn unlocked_ringct_outputs(&self, indexes: &[u64], _e: EvaluateUnlocked) -> impl Send + Future<Output = Result<Vec<Option<[Point; 2]>>, TransactionsError>> {
        let mut out = Vec::with_capacity(indexes.len());
        let mut missing = vec![];
        for i in indexes { match self.outs.get(i) { Some(x) => out.push(*x), None => missing.push(*i) } }
        let r = if missing.is_empty() { Ok(out) } else {
            self.missing.lock().unwrap().extend(missing);
            Err(TransactionsError::from(InterfaceError::InternalError("need outputs".into())))
        };
        std::future::ready(r)
    }
}
static START: Mutex<u64> = Mutex::new(0);

/// Every future here is ready at once (no network): one poll finishes it.
fn now<F: Future>(f: F) -> F::Output {
    let mut f = pin!(f);
    let mut cx = Context::from_waker(Waker::noop());
    loop { if let Poll::Ready(v) = f.as_mut().poll(&mut cx) { return v; } }
}

fn point(hex_str: &str) -> Option<Point> {
    let b: [u8; 32] = hex::decode(hex_str).ok()?.try_into().ok()?;
    CompressedPoint::from(b).decompress()
}

/// Build and sign. → { need: [..] } | { tx, hash, fee, keyImages }
pub fn send(v: &Value) -> Result<Value, String> {
    let (p, spend) = pair(s(v, "spend")?, s(v, "view")?)?;
    let seed: [u8; 32] = hex::decode(s(v, "seed")?).ok().and_then(|b| b.try_into().ok()).ok_or("bad_seed")?;
    let mut rng = ChaCha20Rng::from_seed(seed);
    let latest = v["latest"].as_u64().ok_or("no_height")? as usize;
    let mut outs = HashMap::new();
    for (k, x) in v["decoys"].as_object().cloned().unwrap_or_default() {
        let idx: u64 = k.parse().map_err(|_| "bad_decoy")?;
        outs.insert(idx, if x.is_null() { None } else { Some([point(x[0].as_str().unwrap_or_default()).ok_or("bad_decoy")?, point(x[1].as_str().unwrap_or_default()).ok_or("bad_decoy")?]) });
    }
    let provider = Provider { latest, outs, missing: Mutex::new(vec![]) };
    let mut inputs = Vec::new();
    for o in v["outputs"].as_array().cloned().unwrap_or_default() {
        let raw = hex::decode(o.as_str().unwrap_or_default()).map_err(|_| "bad_output")?;
        let wo = WalletOutput::read(&mut raw.as_slice()).map_err(|_| "bad_output")?;
        match now(OutputWithDecoys::new(&mut rng, &provider, RING_LEN, latest, wo)) {
            Ok(x) => inputs.push(x),
            Err(e) => {
                let need = std::mem::take(&mut *provider.missing.lock().unwrap());
                if !need.is_empty() { return Ok(json!({ "need": need })); }
                return Err(format!("decoys:{e:?}"));
            }
        }
    }
    let total: u64 = inputs.iter().map(|i| i.commitment().amount).sum();
    let fee_rate = FeeRate::new(v["feePerWeight"].as_u64().ok_or("no_fee")?, v["feeMask"].as_u64().unwrap_or(10_000)).ok_or("bad_fee")?;
    let mut ovk = Zeroizing::new([0u8; 32]);
    rng.fill_bytes(ovk.as_mut());
    let dests = v["destinations"].as_array().cloned().unwrap_or_default();
    let mut payments = Vec::new();
    for d in &dests {
        let a = addr_parse(d["address"].as_str().unwrap_or_default()).ok_or("bad_address")?;
        payments.push((a, d["amount"].as_str().and_then(|x| x.parse::<u64>().ok()).ok_or("bad_amount")?));
    }
    // "Max": the one payment gets everything less the fee (worked out on a first try).
    if v["sweep"].as_bool() == Some(true) && payments.len() == 1 {
        let trial = SignableTransaction::new(RctType::ClsagBulletproofPlus, ovk.clone(), inputs.clone(), vec![(payments[0].0, 1)], Change::new(p.clone(), None), vec![], fee_rate)
            .map_err(|e| format!("build:{e:?}"))?;
        let fee = trial.necessary_fee();
        payments[0].1 = total.checked_sub(fee).filter(|x| *x > 0).ok_or("funds")?;
    }
    let tx = SignableTransaction::new(RctType::ClsagBulletproofPlus, ovk, inputs.clone(), payments, Change::new(p, None), vec![], fee_rate)
        .map_err(|e| format!("build:{e:?}"))?;
    let fee = tx.necessary_fee();
    let signed = tx.sign(&mut rng, &spend).map_err(|e| format!("sign:{e:?}"))?;
    let kis: Vec<String> = signed.prefix().inputs.iter().filter_map(|i| if let Input::ToKey { key_image, .. } = i { Some(hex::encode(key_image.to_bytes())) } else { None }).collect();
    Ok(json!({ "tx": hex::encode(signed.serialize()), "hash": hex::encode(signed.hash()), "fee": fee.to_string(), "keyImages": kis }))
}

fn s<'a>(v: &'a Value, k: &str) -> Result<&'a str, String> { v[k].as_str().ok_or_else(|| format!("missing_{k}")) }

/// One entry point: { op, … } → JSON (errors as { error }).
pub fn call(input: &str) -> String {
    let v: Value = match serde_json::from_str(input) { Ok(v) => v, Err(_) => return json!({ "error": "bad_json" }).to_string() };
    let r = match v["op"].as_str().unwrap_or_default() {
        "address" => address(s(&v, "spend").unwrap_or_default(), s(&v, "view").unwrap_or_default(), v["index"].as_u64().unwrap_or(0) as u32).map(|a| json!({ "address": a })),
        "scan" => scan(&v),
        "send" => send(&v),
        "pool" => pool(&v),
        "info" => Ok(json!({ "ring": RING_LEN, "version": env!("CARGO_PKG_VERSION"), "net": NET })),
        _ => Err("unknown_op".into()),
    };
    match r { Ok(v) => v.to_string(), Err(e) => json!({ "error": e }).to_string() }
}

// ── the C ABI the app's loader uses (WebAssembly) ──
#[no_mangle]
pub extern "C" fn vxw_alloc(len: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(len.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}
/// # Safety
/// `ptr` / `len` must come from `vxw_alloc`.
#[no_mangle]
pub unsafe extern "C" fn vxw_free(ptr: *mut u8, len: usize) { drop(Vec::from_raw_parts(ptr, 0, len.max(1))); }
/// The node's cumulative RingCT output distribution (little-endian u64s) from `start` (its first block).
/// # Safety
/// `ptr` / `len` must be a readable buffer of `len` bytes.
#[no_mangle]
pub unsafe extern "C" fn vxw_set_distribution(ptr: *const u8, len: usize, start: u64) {
    let b = std::slice::from_raw_parts(ptr, len);
    *DIST.lock().unwrap() = b.chunks_exact(8).map(|c| u64::from_le_bytes(c.try_into().unwrap())).collect();
    *START.lock().unwrap() = start;
}
/// The same, compact: per-block counts as LEB128 varints from `start` (the host and the app keep it
/// this way — about 2.5 MB for Monero's whole RingCT history instead of 18). Returns the number of
/// blocks read (0 if the buffer is malformed — nothing is changed then).
/// # Safety
/// `ptr` / `len` must be a readable buffer of `len` bytes.
#[no_mangle]
pub unsafe extern "C" fn vxw_set_distribution_counts(ptr: *const u8, len: usize, start: u64) -> u32 {
    match cumulative_from_counts(std::slice::from_raw_parts(ptr, len)) {
        Some(d) => { let n = d.len() as u32; *DIST.lock().unwrap() = d; *START.lock().unwrap() = start; n }
        None => 0,
    }
}
/// LEB128 per-block counts → the cumulative distribution.
pub fn cumulative_from_counts(b: &[u8]) -> Option<Vec<u64>> {
    let (mut out, mut total, mut cur, mut shift) = (Vec::with_capacity(b.len()), 0u64, 0u64, 0u32);
    for &x in b {
        if shift > 56 { return None; }
        cur |= u64::from(x & 0x7f) << shift;
        if x & 0x80 == 0 { total = total.checked_add(cur)?; out.push(total); cur = 0; shift = 0; } else { shift += 7; }
    }
    if shift != 0 { return None; }
    Some(out)
}

/// JSON in (UTF-8) → JSON out: a pointer to [len: u32 LE][bytes]; free with `vxw_free(ptr, len + 4)`.
/// # Safety
/// `ptr` / `len` must be a readable buffer of `len` bytes.
#[no_mangle]
pub unsafe extern "C" fn vxw_call(ptr: *const u8, len: usize) -> *mut u8 {
    let input = String::from_utf8_lossy(std::slice::from_raw_parts(ptr, len)).into_owned();
    let out = call(&input).into_bytes();
    let total = out.len() + 4;
    let p = vxw_alloc(total);
    std::ptr::copy_nonoverlapping((out.len() as u32).to_le_bytes().as_ptr(), p, 4);
    std::ptr::copy_nonoverlapping(out.as_ptr(), p.add(4), out.len());
    p
}

#[cfg(target_arch = "wasm32")]
fn no_os_random(_: &mut [u8]) -> Result<(), getrandom::Error> { Err(getrandom::Error::UNSUPPORTED) }
#[cfg(target_arch = "wasm32")]
getrandom::register_custom_getrandom!(no_os_random);
