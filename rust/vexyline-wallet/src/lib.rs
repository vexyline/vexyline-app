//! VEXYLINE WALLET ENGINE (round 101) — Monero and Wownero in the app: "actually be able to send and
//! receive Wownero and Monero inside Vexyline … careful with build size … use Rust implementations".
//!
//! The cryptography is `monero-wallet` (monero-oxide, MIT),
//! never hand-written: scanning with the view key, key images, decoy selection, CLSAG signatures,
//! Bulletproofs+. This crate is only the glue, as plain functions with JSON in and out, so the SAME
//! WebAssembly file runs in the web app and, inside a hidden WebView, on phones (no native library
//! per processor in the app). Monero today; Wownero needs the library adapted to its rules (see
//! Cargo.toml).
//!
//! It never talks to the network. The app fetches blocks, outputs and fees from the node, hands them
//! in, and broadcasts what comes out:
//!   scan    a block + its transactions (+ the global index of its first RingCT output) →
//!           our outputs (amount, subaddress, key image, the output kept for spending) and which of
//!           our key images the block spends
//!   send    our outputs + destinations + fee rate + the node's output distribution (set once,
//!           `vxw_set_distribution`) + the decoy outputs fetched so far → either
//!           { need: [indexes] } (fetch those outputs, call again with the SAME seed — the decoy
//!           choice is then the same and goes one step further) or the signed transaction
//!   address the address of (account 0, index n) — to check against the app's own derivation
//! Every random choice comes from the 32-byte seed the app passes (its secure generator).

include!("engine.rs");
