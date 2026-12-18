//! Batched term extraction from stdin (terms.rs text format) — conformance checks.
use std::io::Read;
fn main() {
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).unwrap();
    print!("{}", vexyline_core::terms::prose_terms_text(&s));
}
