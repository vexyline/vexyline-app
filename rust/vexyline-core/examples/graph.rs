//! Graph layout from stdin (graph.rs text format) to stdout — for conformance checks.
use std::io::Read;
fn main() {
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).unwrap();
    print!("{}", vexyline_core::graph::layout_text(&s));
}
