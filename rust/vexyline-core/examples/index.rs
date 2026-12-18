//! Index files from the command line, one JSON line per file:
//!   cargo run --release --example index -- src/App.js tools/runner.py
//! With --write, each result is saved next to its source as `<file>.json`
//! (how tests/fixtures/code-index is regenerated: `npm run rust:fixtures`).
fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let write = args.iter().any(|a| a == "--write");
    for path in args.iter().filter(|a| !a.starts_with("--")) {
        if path.ends_with(".json") { continue; }
        let text = std::fs::read(path).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default();
        let json = vexyline_core::index_json(path, &text);
        if write { std::fs::write(format!("{path}.json"), format!("{json}\n")).expect("write fixture"); } else { println!("{json}"); }
    }
}
