//! PDF text from a file (pdf.rs protocol) — conformance checks against the JS port.
fn main() {
    let path = std::env::args().nth(1).expect("a .pdf path");
    print!("{}", vexyline_core::pdf::extract_file(&path));
}
