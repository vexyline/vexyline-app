//! The engine checked against published vectors and the app's own derivation (round 101):
//!   - the addresses of the "abandon … about" words match the app's JavaScript derivation (which
//!     itself matches Cake Wallet's published vectors, round 98);
//!   - Monero's own key-image vectors (monero/tests/crypto/tests.txt, `generate_key_image`);
//!   - monero-oxide's scan vector: two outputs of 10000 found with the view key;
//!   - a send built end to end from those outputs, with the "need" protocol for decoys, signed.
use serde_json::{json, Value};
use vexyline_wallet::call;

fn c(v: Value) -> Value { serde_json::from_str(&call(&v.to_string())).unwrap() }

const KEYS: (&str, &str, &str, &str, &str) = ("bfafd1eb0e43da200c5c11537d355e458e7c326b3bc1b19f4546573d6bac9d0f", "b92e5bd93ac8b259bd0e08417af9d7ed45a50a1548c2907c66ed7dd3e8436500",
  "43SMrTtLZsyZL81653f6b3BWpU5u6XZ2SRdAaM1MxLCGDcTq6mKi9D11ZgN2hbmCdS9j66xu8Wz3J9wgiwkYssLnEK44756",
  "88DAExP6fh2iR45U7DJcFRP5YEQbg8T4EKhhYz7J5vg1YA17kxiQZyv6AMaMyW7yDhaKYTyDN6M5v8AAAVdtMEEB8AeZUEA",
  "89NkuRh5utq5juUBAvfAUa9opJPfUnbb2Bz2ps5TPnxV79vMYzjBwdXQDFgX7k7EyH6YEd6tovwfYSLBs3E82g7qQQUGm5H");

#[test]
fn addresses_match_the_apps_derivation() {
    let (spend, view, primary, sub1, sub7) = KEYS;
    assert_eq!(c(json!({ "op": "address", "spend": spend, "view": view, "index": 0 }))["address"], primary);
    assert_eq!(c(json!({ "op": "address", "spend": spend, "view": view, "index": 1 }))["address"], sub1);
    assert_eq!(c(json!({ "op": "address", "spend": spend, "view": view, "index": 7 }))["address"], sub7);
}

#[test]
fn key_images_are_monero_s() {
    use curve25519_dalek::{EdwardsPoint, Scalar as S};
    use monero_wallet::ed25519::Point;
    for line in include_str!("key_images.txt").lines() {
        let p: Vec<&str> = line.split(' ').collect();
        let public: [u8; 32] = hex::decode(p[1]).unwrap().try_into().unwrap();
        let secret = S::from_canonical_bytes(hex::decode(p[2]).unwrap().try_into().unwrap()).unwrap();
        let h: EdwardsPoint = Point::biased_hash(public).into();
        assert_eq!(hex::encode((h * secret).compress().to_bytes()), p[3]);
    }
}

// monero-oxide's scan vector (monero-wallet 0.2.0 src/tests/scan.rs) — Monero only.
mod monero_vector {
    use super::*;
    pub const SPEND: &str = "ccf0ea10e1ea64354f42fa710c2b318e581969cf49046d809d1f0aadb3fc7a02";
    pub const VIEW: &str = "a28b4b2085592881df94ee95da332c16b5bb773eb8bb74730208cbb236c73806";
    pub const TX: &str = "020001020003060101cf60390bb71aa15eb24037772012d59dc68cb4b6211e1c93206db09a6c346261020002ee8ca293511571c0005e1c144e49d09b8ff03046dbafb3e064a34cb9fc1994b600029e2e5cd08c8681dbcf2ce66071467e835f7e86613fbfed3c4fb170127b94e1072c01d3ce2a622c6e06ed465f81017dd6188c3a6e3d8e65a846f9c98416da0e150a82020901c553d35e54111bd001e0bbcbf289d701ce90e309ead2b487ec1d4d8af5d649543eb99a7620f6b54e532898527be29704f050e6f06de61e5967b2ddd506b4d6d36546065d6aae156ac7bec18c99580c07867fb98cb29853edbafec91af2df605c12f9aaa81a9165625afb6649f5a652012c5ba6612351140e1fb4a8463cc765d0a9bb7d999ba35750f365c5285d77230b76c7a612784f4845812a2899f2ca6a304fee61362db59b263115c27d2ce78af6b1d9e939c1f4036c7707851f41abe6458cf1c748353e593469ebf43536a939f7";
    pub const BLOCK: &str = "0202e8e28efe04db09e2fc4d57854786220bd33e0169ff692440d27ae3932b9219df9ab1d7260b00000000014101ff050580d0acf30e02704972eb1878e94686b62fa4c0202f3e7e3a263073bd6edd751990ea769494ee80c0fc82aa0202edac72ab7c5745d4acaa95f76a3b76e238a55743cd51efb586f968e09821788d80d0dbc3f40202f9b4cf3141aac4203a1aaed01f09326615544997d1b68964928d9aafd07e38e580a0e5b9c29101023405e3aa75b1b7adf04e8c7faa3c3d45616ae740a8b11fb7cc1555dd8b9e4c9180c0dfda8ee90602d2b78accfe1c2ae57bed4fe3385f7735a988f160ef3bbc1f9d7a0c911c26ffd92101d2d55b5066d247a97696be4a84bf70873e4f149687f57e606eb6682f11650e1701b74773bbea995079805398052da9b69244bda034b089b50e4d9151dedb59a12f";

    #[test]
    fn a_block_is_scanned_and_our_spends_seen() {
        let r = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "block": BLOCK, "txs": [TX], "firstOutputIndex": 100, "maxSubaddress": 5 }));
        let outs = r["outputs"].as_array().unwrap_or_else(|| panic!("{r}"));
        assert_eq!(outs.iter().map(|o| o["amount"].as_str().unwrap()).collect::<Vec<_>>(), vec!["10000", "10000"]);
        assert_eq!(outs[0]["global"], 100, "the global index comes from the block's first RingCT output");
        assert_eq!(outs[0]["sub"], Value::Null, "the primary address");
        assert_eq!(outs[0]["tx"], "b74773bbea995079805398052da9b69244bda034b089b50e4d9151dedb59a12f");
        let ki = outs[0]["keyImage"].as_str().unwrap();
        assert_eq!(ki.len(), 64);
        assert_ne!(ki, outs[1]["keyImage"].as_str().unwrap());
        // That transaction's own input is not ours; a key image we pretend is ours is seen as spent.
        let r2 = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "block": BLOCK, "txs": [TX], "firstOutputIndex": 100,
            "ownKeyImages": ["cf60390bb71aa15eb24037772012d59dc68cb4b6211e1c93206db09a6c346261"] }));
        assert_eq!(r2["spent"][0]["tx"], "b74773bbea995079805398052da9b69244bda034b089b50e4d9151dedb59a12f");
    }

    #[test]
    fn a_payment_is_built_and_signed_with_the_decoy_protocol() {
        let scanned = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "block": BLOCK, "txs": [TX], "firstOutputIndex": 100 }));
        let outs: Vec<String> = scanned["outputs"].as_array().unwrap().iter().map(|o| o["out"].as_str().unwrap().to_string()).collect();
        // A stand-in chain: 3,000 blocks, 20 outputs each.
        let latest = 3000u64;
        let dist: Vec<u8> = (0..=latest).flat_map(|b| ((b + 1) * 20).to_le_bytes()).collect();
        unsafe { vexyline_wallet::vxw_set_distribution(dist.as_ptr(), dist.len(), 0); }
        let to = c(json!({ "op": "address", "spend": SPEND, "view": VIEW, "index": 3 }))["address"].as_str().unwrap().to_string();
        let mut decoys = serde_json::Map::new();
        // The node's view of our own outputs (as get_outs answers): the same key and commitment.
        for o in scanned["outputs"].as_array().unwrap() { decoys.insert(o["global"].to_string(), json!([o["key"], o["commitment"]])); }
        let point = |i: u64| { use monero_wallet::ed25519::Point; hex::encode(Point::biased_hash([(i % 251) as u8; 32]).compress().to_bytes()) };
        let mut rounds = 0;
        let r = loop {
            rounds += 1;
            assert!(rounds < 50, "the decoy protocol converges");
            let r = c(json!({ "op": "send", "spend": SPEND, "view": VIEW, "seed": "07".repeat(32), "latest": latest, "outputs": outs,
                "destinations": [{ "address": to, "amount": "5000" }], "feePerWeight": 1, "feeMask": 1, "decoys": Value::Object(decoys.clone()) }));
            match r["need"].as_array() {
                Some(need) => for i in need { let i = i.as_u64().unwrap(); decoys.insert(i.to_string(), json!([point(i), point(i + 7)])); },
                None => break r,
            }
        };
        assert!(r["error"].is_null(), "{r}");
        assert_eq!(r["hash"].as_str().unwrap().len(), 64);
        assert!(r["tx"].as_str().unwrap().len() > 1000);
        let kis: Vec<&str> = scanned["outputs"].as_array().unwrap().iter().map(|o| o["keyImage"].as_str().unwrap()).collect();
        for k in r["keyImages"].as_array().unwrap() { assert!(kis.contains(&k.as_str().unwrap()), "the key images the scan computed are the ones spent"); }
        assert!(r["fee"].as_str().unwrap().parse::<u64>().unwrap() > 0);
    }
}

#[test]
fn many_blocks_in_one_call() {
    use monero_vector::*;
    let b = json!({ "block": BLOCK, "txs": [TX], "firstOutputIndex": 100, "height": 7 });
    let r = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "blocks": [b.clone(), b] }));
    assert_eq!(r["outputs"].as_array().unwrap().len(), 4, "{r}");
    assert_eq!(r["outputs"][0]["height"], 7);
    let bad = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "blocks": [{ "block": BLOCK, "txs": [] }] }));
    assert_eq!(bad["error"], "tx_count", "a block given without its transactions is refused, not half-scanned");
}

#[test]
fn the_compact_distribution_is_read_exactly() {
    // 3, 200, 0, 70000 per block → cumulative 3, 203, 203, 70203.
    let b = [3u8, 0xc8, 0x01, 0, 0xf0, 0xa2, 0x04];
    assert_eq!(vexyline_wallet::cumulative_from_counts(&b), Some(vec![3, 203, 203, 70203]));
    assert_eq!(vexyline_wallet::cumulative_from_counts(&[0x80]), None, "a cut-off number is refused");
}

#[test]
fn a_block_without_its_output_index_is_refused_not_skipped() {
    use monero_vector::*;
    let r = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "blocks": [{ "block": BLOCK, "txs": [TX] }] }));
    assert_eq!(r["error"], "no_output_index", "{r}");
}

#[test]
fn a_payment_in_the_mempool_is_seen() {
    use monero_vector::*;
    // The vector's transaction as if it were still in the pool; the same block stands in as template.
    let r = c(json!({ "op": "pool", "spend": SPEND, "view": VIEW, "template": BLOCK, "txs": [{ "hash": "b74773bbea995079805398052da9b69244bda034b089b50e4d9151dedb59a12f", "hex": TX }],
        "ownKeyImages": ["cf60390bb71aa15eb24037772012d59dc68cb4b6211e1c93206db09a6c346261"] }));
    let outs = r["outputs"].as_array().unwrap_or_else(|| panic!("{r}"));
    assert_eq!(outs.iter().map(|o| o["amount"].as_str().unwrap()).collect::<Vec<_>>(), vec!["10000", "10000"]);
    assert!(outs[0].get("global").is_none(), "no place on the chain yet");
    assert_eq!(r["spent"][0]["tx"], "b74773bbea995079805398052da9b69244bda034b089b50e4d9151dedb59a12f", "our own spend waiting in the pool");
}

#[test]
fn blocks_may_come_as_base64() {
    use base64::Engine as _;
    use monero_vector::*;
    let e = |h: &str| base64::engine::general_purpose::STANDARD.encode(hex::decode(h).unwrap());
    let r = c(json!({ "op": "scan", "spend": SPEND, "view": VIEW, "blocks": [{ "block64": e(BLOCK), "txs64": [e(TX)], "firstOutputIndex": 100 }] }));
    assert_eq!(r["outputs"].as_array().map(|a| a.len()), Some(2), "{r}");
}
