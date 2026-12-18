//! Sync fingerprints: root then paths on stdin (hash.rs protocol).
use std::io::Read;
fn main() {
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).unwrap();
    print!("{}", vexyline_core::hash::hash_files_protocol(&s));
}
