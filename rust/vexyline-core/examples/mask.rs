//! Mask regions from stdin (mask.rs protocol) — conformance checks against the JS port.
use std::io::Read;
fn main() {
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).unwrap();
    print!("{}", vexyline_core::mask::mask_regions_protocol(&s));
}
