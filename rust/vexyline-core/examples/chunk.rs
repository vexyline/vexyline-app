//! Passages from stdin (chunk.rs protocol) — conformance checks against the JS port.
use std::io::Read;
fn main() {
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).unwrap();
    print!("{}", vexyline_core::chunk::chunk_text_protocol(&s));
}
