//! The Wownero engine (round 102), checked against:
//!   - the addresses the app already gives out for the "abandon … about" words (round 98's
//!     derivation, matching Cake Wallet): Wo… primary, WW… subaddresses;
//!   - Wownero's block header from hard fork 18 (miner signature + vote) — the published monero-oxide
//!     block rewritten that way still scans to the same two outputs;
//!   - a payment built and signed: rings of 22, RingCT type byte 8 (Wownero's Bulletproofs+).
use serde_json::{json, Value};
use vexyline_wallet_wow::call;

fn c(v: Value) -> Value { serde_json::from_str(&call(&v.to_string())).unwrap() }

const SPEND_W: &str = "3274cf8af2560e885a6596e42c25fc49f976acc85119f03734b702f3545fcc0d";
const VIEW_W: &str = "04f363ec8361465815fe9277e326ef8fba320fbdc0a1ffae489216a4c7d1860c";

#[test]
fn wownero_addresses_match_the_app() {
    let a = |i: u32| c(json!({ "op": "address", "spend": SPEND_W, "view": VIEW_W, "index": i }))["address"].as_str().unwrap().to_string();
    assert_eq!(a(0), "Wo4PzxuYvJV2nPfQz7Vg1EiNJvTGR7zpFA6HJyqReyAQFNbvvQUkJwPHjMqdwCkWyQJFrACMUbms9gFBxtv3okiG1SfPZiabB");
    assert_eq!(a(1), "WW4255dnsLmPgtZSFx37cg3XQMesPFzEHijzJQe9DzeBiFwwFJQsFWFgVDW7uJ8zhtQDocATnNN4whd4EoT42KRB226vZvq5o");
    assert_eq!(a(7), "WW48Dh8S616Zi8jUPYA5FwKQXeTdNpcyHUDLgiasDih3jGSo5GKEmGj1iVFLLYX8y8QDYK7pwVvHcYLqtAkADqz82CXj8YJbC");
    let info = c(json!({ "op": "info" }));
    assert_eq!(info["ring"], 22);
    assert_eq!(info["net"], "wow");
}

    pub const SPEND: &str = "ccf0ea10e1ea64354f42fa710c2b318e581969cf49046d809d1f0aadb3fc7a02";
    pub const VIEW: &str = "a28b4b2085592881df94ee95da332c16b5bb773eb8bb74730208cbb236c73806";
    pub const TX: &str = "020001020003060101cf60390bb71aa15eb24037772012d59dc68cb4b6211e1c93206db09a6c346261020002ee8ca293511571c0005e1c144e49d09b8ff03046dbafb3e064a34cb9fc1994b600029e2e5cd08c8681dbcf2ce66071467e835f7e86613fbfed3c4fb170127b94e1072c01d3ce2a622c6e06ed465f81017dd6188c3a6e3d8e65a846f9c98416da0e150a82020901c553d35e54111bd001e0bbcbf289d701ce90e309ead2b487ec1d4d8af5d649543eb99a7620f6b54e532898527be29704f050e6f06de61e5967b2ddd506b4d6d36546065d6aae156ac7bec18c99580c07867fb98cb29853edbafec91af2df605c12f9aaa81a9165625afb6649f5a652012c5ba6612351140e1fb4a8463cc765d0a9bb7d999ba35750f365c5285d77230b76c7a612784f4845812a2899f2ca6a304fee61362db59b263115c27d2ce78af6b1d9e939c1f4036c7707851f41abe6458cf1c748353e593469ebf43536a939f7";
    pub const BLOCK: &str = "0202e8e28efe04db09e2fc4d57854786220bd33e0169ff692440d27ae3932b9219df9ab1d7260b00000000014101ff050580d0acf30e02704972eb1878e94686b62fa4c0202f3e7e3a263073bd6edd751990ea769494ee80c0fc82aa0202edac72ab7c5745d4acaa95f76a3b76e238a55743cd51efb586f968e09821788d80d0dbc3f40202f9b4cf3141aac4203a1aaed01f09326615544997d1b68964928d9aafd07e38e580a0e5b9c29101023405e3aa75b1b7adf04e8c7faa3c3d45616ae740a8b11fb7cc1555dd8b9e4c9180c0dfda8ee90602d2b78accfe1c2ae57bed4fe3385f7735a988f160ef3bbc1f9d7a0c911c26ffd92101d2d55b5066d247a97696be4a84bf70873e4f149687f57e606eb6682f11650e1701b74773bbea995079805398052da9b69244bda034b089b50e4d9151dedb59a12f";

/// The vector block with a Wownero hard-fork-20 header: major version 20, then after the nonce a
/// 64-byte miner signature and a 2-byte vote.
fn wownero_block() -> String {
    let b = hex::decode(BLOCK).unwrap();
    // major (1) minor (1) timestamp varint (5: e8e28efe04) previous (32) nonce (4) = 43 bytes
    let mut w = vec![20u8];
    w.extend(&b[1..43]);
    w.extend([0x5au8; 64]);
    w.extend(7u16.to_le_bytes());
    w.extend(&b[43..]);
    hex::encode(w)
}

#[test]
fn a_hard_fork_20_block_is_read_and_scanned() {
    let r = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "blocks": [{ "block": wownero_block(), "txs": [TX], "firstOutputIndex": 100, "height": 600000 }] }));
    let outs = r["outputs"].as_array().unwrap_or_else(|| panic!("{r}"));
    assert_eq!(outs.iter().map(|o| o["amount"].as_str().unwrap()).collect::<Vec<_>>(), vec!["10000", "10000"]);
    // A Monero-shaped header (no signature) at version 20 is refused, not misread.
    let bad = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "blocks": [{ "block": format!("14{}", &BLOCK[2..]), "txs": [TX] }] }));
    assert!(bad["error"].is_string(), "{bad}");
}

#[test]
fn a_wownero_payment_has_rings_of_22_and_type_8() {
    let scanned = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "block": wownero_block(), "txs": [TX], "firstOutputIndex": 100 }));
    let outs: Vec<String> = scanned["outputs"].as_array().unwrap().iter().map(|o| o["out"].as_str().unwrap().to_string()).collect();
    let latest = 3000u64;
    let dist: Vec<u8> = (0..=latest).flat_map(|b| ((b + 1) * 20).to_le_bytes()).collect();
    unsafe { vexyline_wallet_wow::vxw_set_distribution(dist.as_ptr(), dist.len(), 0); }
    let to = c(json!({ "op": "address", "spend": SPEND, "view": VIEW, "index": 3 }))["address"].as_str().unwrap().to_string();
    assert!(to.starts_with("WW"), "{to}");
    let mut decoys = serde_json::Map::new();
    for o in scanned["outputs"].as_array().unwrap() { decoys.insert(o["global"].to_string(), json!([o["key"], o["commitment"]])); }
    let point = |i: u64| { use monero_wallet::ed25519::Point; hex::encode(Point::biased_hash([(i % 251) as u8; 32]).compress().to_bytes()) };
    let mut rounds = 0;
    let r = loop {
        rounds += 1;
        assert!(rounds < 50);
        let r = c(json!({ "op": "send", "spend": SPEND, "view": VIEW, "seed": "09".repeat(32), "latest": latest, "outputs": outs,
            "destinations": [{ "address": to, "amount": "5000" }], "feePerWeight": 1, "feeMask": 1, "decoys": Value::Object(decoys.clone()) }));
        match r["need"].as_array() {
            Some(need) => for i in need { let i = i.as_u64().unwrap(); decoys.insert(i.to_string(), json!([point(i), point(i + 7)])); },
            None => break r,
        }
    };
    assert!(r["error"].is_null(), "{r}");
    let raw = hex::decode(r["tx"].as_str().unwrap()).unwrap();
    use monero_wallet::transaction::Transaction;
    let tx = Transaction::<monero_wallet::transaction::NotPruned>::read(&mut raw.as_slice()).unwrap();
    assert_eq!(raw[rct_type_at(&raw)], 8, "Wownero's Bulletproofs+ type byte");
    match tx.prefix().inputs[0] {
        monero_wallet::transaction::Input::ToKey { ref key_offsets, .. } => assert_eq!(key_offsets.len(), 22, "rings of 22"),
        _ => panic!("not a ring input"),
    }
}

/// Where a v2 transaction's RingCT type byte is (walking the prefix: inputs, tagged outputs, extra).
fn rct_type_at(t: &[u8]) -> usize {
    let mut i = 0usize;
    let mut vi = |i: &mut usize| { let (mut r, mut s) = (0u64, 0); loop { let b = t[*i]; *i += 1; r |= u64::from(b & 0x7f) << s; s += 7; if b < 0x80 { return r; } } };
    vi(&mut i); vi(&mut i);
    for _ in 0..vi(&mut i) { i += 1; vi(&mut i); let k = vi(&mut i); for _ in 0..k { vi(&mut i); } i += 32; }
    for _ in 0..vi(&mut i) { vi(&mut i); let tag = t[i]; i += 1; i += 32 + usize::from(tag == 3); }
    let e = vi(&mut i) as usize;
    i + e
}
