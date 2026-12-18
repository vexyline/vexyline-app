//! Vexyline native core: the code indexer behind project maps.
//!
//! One source buffer in → one bounded JSON index out (contract 2, see
//! `model.rs`): symbols with exact byte/line ranges, nesting, signatures and
//! doc comments; imports with the names they bind; exports; and calls /
//! references attributed to the symbol they occur in. The app turns that
//! into graph nodes and edges (src/services/map/builders/project.js).
//!
//! Ownership: this crate does not open SQLite or keep state between calls.
//! Every returned string is owned by the caller and released with
//! `vexyline_core_free_string`. Panics are caught at the boundary.

pub mod model;
pub mod js;
pub mod py;
pub mod rs;
pub mod graph;
pub mod terms;
pub mod inflate;
pub mod pdf;
pub mod chunk;
pub mod diff;
pub mod mask;
pub mod hash;

use std::ffi::{c_char, CStr, CString};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::slice;

pub const MAX_SOURCE_BYTES: usize = 4 * 1024 * 1024;
pub const VERSION: &str = "vexyline-core/0.3.0";

/// Which analyzer a path gets.
pub fn language_of(path: &str) -> &'static str {
    let lower = path.to_ascii_lowercase();
    let ext = lower.rsplit('.').next().unwrap_or("");
    match ext {
        "js" | "jsx" | "mjs" | "cjs" => "javascript",
        "ts" | "tsx" | "mts" | "cts" => "typescript",
        "py" | "pyi" => "python",
        "rs" => "rust",
        _ => "unknown",
    }
}

pub fn index(path: &str, source: &str) -> model::Index {
    let b = source.as_bytes();
    let lang = language_of(path);
    let lower = path.to_ascii_lowercase();
    let analysis = match lang {
        "javascript" => js::analyze(b, false, true),
        "typescript" => js::analyze(b, true, lower.ends_with(".tsx")),
        "python" => py::analyze(b),
        "rust" => rs::analyze(b),
        _ => model::Analysis { symbols: vec![], imports: vec![], exports: vec![], calls: vec![] },
    };
    model::finalize(path, lang, lang == "rust", analysis)
}

pub fn index_json(path: &str, source: &str) -> String { index(path, source).to_json() }

fn error_json(code: &str) -> String { format!("{{\"contract\":{},\"error\":\"{}\"}}", model::CONTRACT, code) }

fn into_c(s: String) -> *mut c_char {
    CString::new(s.replace('\0', "")).map(CString::into_raw).unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "C" fn vexyline_core_version() -> *mut c_char { into_c(VERSION.to_string()) }

#[no_mangle]
pub extern "C" fn vexyline_core_contract() -> u32 { model::CONTRACT }

/// Index one UTF-8 source buffer; the language follows the path's extension.
#[no_mangle]
pub extern "C" fn vexyline_core_index_source(path: *const c_char, source: *const u8, source_len: usize) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| {
        if path.is_null() || (source.is_null() && source_len > 0) { return error_json("invalid_input"); }
        if source_len > MAX_SOURCE_BYTES { return error_json("too_large"); }
        let path = unsafe { CStr::from_ptr(path) }.to_string_lossy();
        let bytes = if source_len == 0 { &[][..] } else { unsafe { slice::from_raw_parts(source, source_len) } };
        let text = String::from_utf8_lossy(bytes);
        index_json(&path, &text)
    })).unwrap_or_else(|_| error_json("panic"));
    into_c(out)
}

/// Notebook graph layout (graph.rs): tab-separated text in, positions out.
#[no_mangle]
pub extern "C" fn vexyline_core_graph_layout(input: *const u8, len: usize) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| {
        if input.is_null() && len > 0 { return String::new(); }
        let bytes = if len == 0 { &[][..] } else { unsafe { slice::from_raw_parts(input, len) } };
        graph::layout_text(&String::from_utf8_lossy(bytes))
    })).unwrap_or_default();
    into_c(out)
}

/// Notebook term extraction (terms.rs), batched: one call for many texts.
#[no_mangle]
pub extern "C" fn vexyline_core_prose_terms(input: *const u8, len: usize) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| {
        if input.is_null() && len > 0 { return String::new(); }
        let bytes = if len == 0 { &[][..] } else { unsafe { slice::from_raw_parts(input, len) } };
        terms::prose_terms_text(&String::from_utf8_lossy(bytes))
    })).unwrap_or_default();
    into_c(out)
}

fn text_in(input: *const u8, len: usize) -> Option<String> {
    if input.is_null() && len > 0 { return None; }
    let bytes = if len == 0 { &[][..] } else { unsafe { slice::from_raw_parts(input, len) } };
    Some(String::from_utf8_lossy(bytes).into_owned())
}

/// PDF text from a FILE (pdf.rs): the bytes never cross into JavaScript.
/// "OK\t<pages>\t<letters>\t<undecodable>\n<page>\x1e<page>…" or "ERR\t<code>".
#[no_mangle]
pub extern "C" fn vexyline_core_pdf_text_file(path: *const c_char) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| {
        if path.is_null() { return "ERR\tinvalid_input".to_string(); }
        let p = unsafe { CStr::from_ptr(path) }.to_string_lossy().into_owned();
        pdf::extract_file(&p)
    })).unwrap_or_else(|_| "ERR\tpanic".to_string());
    into_c(out)
}

/// Passages for search (chunk.rs): "max\toverlap\n<text>" → chunks.
#[no_mangle]
pub extern "C" fn vexyline_core_chunk_text(input: *const u8, len: usize) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| text_in(input, len).map(|t| chunk::chunk_text_protocol(&t)).unwrap_or_default())).unwrap_or_default();
    into_c(out)
}

/// Mask coverage and regions for many photos (mask.rs).
#[no_mangle]
pub extern "C" fn vexyline_core_mask_regions(input: *const u8, len: usize) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| text_in(input, len).map(|t| mask::mask_regions_protocol(&t)).unwrap_or_default())).unwrap_or_default();
    into_c(out)
}

/// Sync fingerprints for many files (hash.rs): "root\npath\npath…" → "path\tsha" lines.
#[no_mangle]
pub extern "C" fn vexyline_core_hash_files(input: *const u8, len: usize) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| text_in(input, len).map(|t| hash::hash_files_protocol(&t)).unwrap_or_default())).unwrap_or_default();
    into_c(out)
}

/// Line diff for the workspace journal (diff.rs): "before\0after" → ops.
#[no_mangle]
pub extern "C" fn vexyline_core_line_diff(input: *const u8, len: usize) -> *mut c_char {
    let out = catch_unwind(AssertUnwindSafe(|| text_in(input, len).map(|t| diff::diff_protocol(&t)).unwrap_or_default())).unwrap_or_default();
    into_c(out)
}

#[no_mangle]
pub extern "C" fn vexyline_core_free_string(ptr: *mut c_char) {
    if !ptr.is_null() { unsafe { drop(CString::from_raw(ptr)); } }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sym<'a>(ix: &'a model::Index, q: &str) -> &'a model::Symbol {
        ix.symbols.iter().find(|s| s.qualified == q).unwrap_or_else(|| panic!("no symbol {q}: {:?}", ix.symbols.iter().map(|s| s.qualified.clone()).collect::<Vec<_>>()))
    }
    fn pairs(v: &[(&str, &str)]) -> Vec<(String, String)> { v.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect() }

    #[test]
    fn js_ranges_methods_imports_and_calls() {
        let src = "import React, { useState as useS } from 'react';\nimport * as api from './api';\n/** Adds. */\nexport function add(a, b) {\n  const inner = () => helper(a);\n  return inner() + b;\n}\nclass Store extends Base {\n  get size() { return 1; }\n  load = async (id) => { await api.fetchUser(id); };\n  save(x) { this.load(x); }\n}\nconst helper = (x) => x * 2;\nexport default Store;\n";
        let ix = index("src/a.js", src);
        let add = sym(&ix, "add");
        assert_eq!((add.raw.line, add.raw.end_line), (4, 7));
        assert!(add.raw.exported);
        assert_eq!(add.raw.doc, "Adds.");
        assert_eq!(add.raw.signature, "export function add(a, b)");
        assert_eq!(sym(&ix, "add.inner").parent, ix.symbols.iter().position(|s| s.qualified == "add").unwrap() as i64);
        assert_eq!(sym(&ix, "Store.load").raw.kind, "method");
        assert_eq!(sym(&ix, "Store.size").raw.kind, "method");
        assert!(sym(&ix, "Store").raw.exported, "export default Store marks it");
        assert_eq!(ix.imports[0].names, pairs(&[("default", "React"), ("useState", "useS")]));
        assert_eq!(ix.imports[1].names, pairs(&[("*", "api")]));
        let inner = ix.symbols.iter().position(|s| s.qualified == "add.inner").unwrap() as i64;
        assert!(ix.calls.iter().any(|c| c.name == "helper" && c.symbol == inner && c.kind == "call"));
        assert!(ix.calls.iter().any(|c| c.name == "fetchUser" && c.receiver == "api"));
        assert!(ix.calls.iter().any(|c| c.name == "load" && c.receiver == "this"));
        assert!(ix.calls.iter().any(|c| c.name == "Base" && c.kind == "ref"), "a base class is a dependency even when external");
    }

    #[test]
    fn jsx_text_templates_and_regex_do_not_break_ranges() {
        let src = "export const Card = ({ t }) => {\n  const re = /}{'/g;\n  const s = `a ${t('x')} {`;\n  return (\n    <View style={{ a: 1 }}>\n      <Text>Don't {s}</Text>\n      <Row.Item onPress={() => go(1)} />\n    </View>\n  );\n};\nexport function after() { return 1; }\n";
        let ix = index("src/Card.js", src);
        let card = sym(&ix, "Card");
        assert_eq!((card.raw.line, card.raw.end_line), (1, 10));
        assert_eq!(sym(&ix, "after").raw.line, 11);
        assert!(ix.calls.iter().any(|c| c.name == "View" && c.kind == "jsx"));
        assert!(ix.calls.iter().any(|c| c.name == "Item" && c.receiver == "Row" && c.kind == "jsx"));
        assert!(ix.calls.iter().any(|c| c.name == "go"));
        assert!(ix.calls.iter().any(|c| c.name == "t"), "calls inside template expressions are seen");
    }

    #[test]
    fn python_indentation_imports_and_exports() {
        let src = "from .db import (connect,\n    close as shut)\nimport os.path as p\n\nLIMIT = 5\n\n@decorate\nclass Repo(Base):\n    \"\"\"Stores rows.\"\"\"\n    def get(self, k):\n        return connect(k)\n\n    def _put(self):\n        self.get(1)\n\ndef run():\n    r = Repo()\n    return r\n";
        let ix = index("app/repo.py", src);
        let repo = sym(&ix, "Repo");
        assert_eq!((repo.raw.line, repo.raw.end_line), (7, 14));
        assert_eq!(repo.raw.doc, "Stores rows.");
        assert_eq!(sym(&ix, "Repo.get").raw.kind, "method");
        assert_eq!(sym(&ix, "run").raw.end_line, 18);
        assert_eq!(ix.imports[0].source, ".db");
        assert_eq!(ix.imports[0].names, pairs(&[("connect", "connect"), ("close", "shut")]));
        assert_eq!(ix.imports[1].names, pairs(&[("*", "p")]));
        assert!(ix.exports.iter().any(|e| e.name == "LIMIT") && !ix.exports.iter().any(|e| e.name == "_put"));
        assert!(ix.calls.iter().any(|c| c.name == "decorate"));
        assert!(ix.calls.iter().any(|c| c.name == "get" && c.receiver == "self"));
    }

    #[test]
    fn rust_items_impls_and_use_trees() {
        let src = "use std::collections::{HashMap, HashSet as Set};\nuse crate::db::*;\nmod util;\n/// A store.\n#[derive(Debug)]\npub struct Store { map: HashMap<u8, u8> }\nimpl Store {\n    pub fn new() -> Self { Store { map: HashMap::new() } }\n    fn get<'a>(&'a self, c: char) -> Option<&'a u8> { let _x = 'x'; util::lookup(&self.map, c) }\n}\npub fn run() { let s = Store::new(); s.get('y'); log!(\"r#\"); }\n";
        let ix = index("src/lib.rs", src);
        let st = sym(&ix, "Store");
        assert_eq!(st.raw.doc, "A store.");
        assert_eq!(st.raw.line, 5);
        assert!(st.raw.exported);
        let new = sym(&ix, "Store::new");
        assert_eq!(new.raw.kind, "method");
        assert_eq!(new.parent, ix.symbols.iter().position(|s| s.qualified == "Store").unwrap() as i64);
        assert_eq!(ix.imports[0].names, pairs(&[("HashMap", "HashMap"), ("HashSet", "Set")]));
        assert_eq!(ix.imports[1].source, "crate::db");
        assert!(ix.imports.iter().any(|i| i.kind == "mod" && i.source == "util"));
        assert!(ix.calls.iter().any(|c| c.name == "new" && c.receiver == "Store"));
        assert!(ix.calls.iter().any(|c| c.name == "lookup" && c.receiver == "util"));
        assert!(ix.calls.iter().any(|c| c.name == "log" && c.kind == "macro"));
        assert_eq!(sym(&ix, "run").raw.line, 11);
    }

    #[test]
    fn json_is_well_formed_and_abi_round_trips() {
        let src = "export const q = \"a\\\"b\";\n// tab\there\n";
        let json = index_json("x.js", src);
        assert!(json.starts_with("{\"contract\":2,"));
        let path = CString::new("x.js").unwrap();
        let ptr = vexyline_core_index_source(path.as_ptr(), src.as_ptr(), src.len());
        let out = unsafe { CStr::from_ptr(ptr) }.to_string_lossy().into_owned();
        vexyline_core_free_string(ptr);
        assert_eq!(out, json);
    }
}

/// Round 101 — the web app runs this same core as WebAssembly: JavaScript asks for a buffer, writes
/// its UTF-8 input into it, calls a function above, reads the C string back and frees both.
#[no_mangle]
pub extern "C" fn vexyline_core_alloc(len: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(len.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}
/// # Safety
/// `ptr` / `len` must come from `vexyline_core_alloc`.
#[no_mangle]
pub unsafe extern "C" fn vexyline_core_dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() { drop(Vec::from_raw_parts(ptr, 0, len.max(1))); }
}
