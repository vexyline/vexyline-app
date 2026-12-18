//! Python: indentation decides where a def/class ends. The lexer marks the
//! first token of every logical line (brackets and `\` continue a line) and
//! its indent; strings include prefixes and triple quotes.
use std::collections::HashSet;
use crate::model::*;

#[derive(Clone, Copy, PartialEq)]
pub enum K { Ident, Punct, Str, Num }

#[derive(Clone, Copy)]
pub struct Tok { pub k: K, pub s: usize, pub e: usize, pub line: u32, pub first: bool, pub indent: u32 }

const SKIP_CALL: &[&str] = &["if", "elif", "while", "for", "return", "not", "and", "or", "in", "is", "lambda", "yield", "await", "assert", "del", "with", "except", "raise", "print", "len", "str", "int", "float", "bool", "list", "dict", "set", "tuple", "range", "enumerate", "zip", "isinstance", "issubclass", "hasattr", "getattr", "setattr", "super", "type", "min", "max", "sum", "sorted", "reversed", "map", "filter", "any", "all", "abs", "round", "repr", "id", "iter", "next", "format", "vars", "dir", "callable", "hash", "ord", "chr", "bytes", "bytearray", "object", "open"];

fn id_start(c: u8) -> bool { c.is_ascii_alphabetic() || c == b'_' || c >= 0x80 }
fn id_char(c: u8) -> bool { id_start(c) || c.is_ascii_digit() }

fn string_start(b: &[u8], i: usize) -> Option<usize> {
    let n = b.len();
    let mut j = i;
    while j < n && j < i + 2 && matches!(b[j], b'r' | b'R' | b'b' | b'B' | b'u' | b'U' | b'f' | b'F') { j += 1; }
    if j < n && (b[j] == b'"' || b[j] == b'\'') { Some(j) } else { None }
}

fn scan_string(b: &[u8], j: usize, line: &mut u32) -> usize {
    let n = b.len();
    let q = b[j];
    let triple = j + 2 < n && b[j + 1] == q && b[j + 2] == q;
    let mut k = if triple { j + 3 } else { j + 1 };
    while k < n {
        let c = b[k];
        if c == b'\\' { if k + 1 < n && b[k + 1] == b'\n' { *line += 1; } k += 2; continue; }
        if triple {
            if c == q && k + 2 < n && b[k + 1] == q && b[k + 2] == q { return k + 3; }
            if c == b'\n' { *line += 1; }
        } else {
            if c == q { return k + 1; }
            if c == b'\n' { return k; }
        }
        k += 1;
    }
    n
}

fn punct_len(b: &[u8], i: usize) -> usize {
    let n = b.len();
    let at = |k: usize| if i + k < n { b[i + k] } else { 0 };
    let three = [at(0), at(1), at(2)];
    for p in [b"**=", b"//=", b">>=", b"<<=", b"..."] { if &three == p { return 3; } }
    let two = [at(0), at(1)];
    for p in [b"->", b"==", b"!=", b"<=", b">=", b":=", b"**", b"//", b"<<", b">>", b"+=", b"-=", b"*=", b"/=", b"%=", b"&=", b"|=", b"^=", b"@="] { if &two == p { return 2; } }
    1
}

pub fn lex(b: &[u8]) -> Vec<Tok> {
    let n = b.len();
    let mut toks: Vec<Tok> = Vec::new();
    let mut i = if b.starts_with(&[0xEF, 0xBB, 0xBF]) { 3 } else { 0 };
    let mut line: u32 = 1;
    let mut depth: u32 = 0;
    let mut at_start = true;
    let mut pending: Option<u32> = None;
    let mut cur_indent: u32 = 0;
    while i < n {
        if at_start {
            at_start = false;
            let mut col = 0u32;
            while i < n && (b[i] == b' ' || b[i] == b'\t' || b[i] == 0x0c) { col = if b[i] == b'\t' { col + 8 - col % 8 } else { col + 1 }; i += 1; }
            if i < n && b[i] != b'\n' && b[i] != b'\r' && b[i] != b'#' { pending = Some(col); }
            continue;
        }
        let c = b[i];
        if c == b'\n' { line += 1; i += 1; if depth == 0 { at_start = true; } continue; }
        if c == b'\\' && i + 1 < n && (b[i + 1] == b'\n' || b[i + 1] == b'\r') {
            i += 1;
            if b[i] == b'\r' { i += 1; }
            if i < n && b[i] == b'\n' { i += 1; }
            line += 1;
            continue;
        }
        if c == b' ' || c == b'\t' || c == b'\r' || c == 0x0c { i += 1; continue; }
        if c == b'#' { while i < n && b[i] != b'\n' { i += 1; } continue; }
        let s = i;
        let (k, e) = if let Some(j) = if id_start(c) { string_start(b, i) } else if c == b'"' || c == b'\'' { Some(i) } else { None } {
            (K::Str, scan_string(b, j, &mut line))
        } else if id_start(c) {
            let mut j = i + 1;
            while j < n && id_char(b[j]) { j += 1; }
            (K::Ident, j)
        } else if c.is_ascii_digit() || (c == b'.' && i + 1 < n && b[i + 1].is_ascii_digit()) {
            let mut j = i + 1;
            while j < n && (id_char(b[j]) || b[j] == b'.') { j += 1; }
            (K::Num, j)
        } else {
            let l = punct_len(b, i);
            match c { b'(' | b'[' | b'{' => depth += 1, b')' | b']' | b'}' => depth = depth.saturating_sub(1), _ => {} }
            (K::Punct, i + l)
        };
        let first = pending.is_some();
        if let Some(p) = pending.take() { cur_indent = p; }
        // A string token's line is where it starts.
        let start_line = if k == K::Str { line - b[s..e].iter().filter(|&&x| x == b'\n').count() as u32 } else { line };
        toks.push(Tok { k, s, e, line: start_line, first, indent: cur_indent });
        i = e;
    }
    toks
}

pub fn analyze(b: &[u8]) -> Analysis {
    let t = lex(b);
    let n = t.len();
    let tx = |i: usize| -> &[u8] { if i < n { &b[t[i].s..t[i].e] } else { b"" } };
    let s = |i: usize| text(b, t[i].s, t[i].e);
    let p = |i: usize, v: &str| i < n && t[i].k == K::Punct && tx(i) == v.as_bytes();
    let id = |i: usize| i < n && t[i].k == K::Ident;
    let kw = |i: usize, v: &str| id(i) && tx(i) == v.as_bytes();
    let is_open = |i: usize| t[i].k == K::Punct && matches!(tx(i), b"(" | b"[" | b"{");
    let is_close = |i: usize| t[i].k == K::Punct && matches!(tx(i), b")" | b"]" | b"}");
    let (mates, _) = brackets(&is_open, &is_close, n);
    let mate = |i: usize| -> Option<usize> { let m = *mates.get(i)?; if m == usize::MAX { None } else { Some(m) } };
    // Last token of each logical line.
    let mut le = vec![0usize; n];
    let mut start = 0usize;
    for i in 1..=n {
        if i == n || t[i].first { for k in start..i { le[k] = i - 1; } start = i; }
    }
    let end_line = |k: usize| t[k].line + b[t[k].s..t[k].e].iter().filter(|&&x| x == b'\n').count() as u32;

    let mut symbols: Vec<RawSymbol> = Vec::new();
    let mut tops: Vec<bool> = Vec::new();
    let mut imports: Vec<Import> = Vec::new();
    let mut decl_names: HashSet<usize> = HashSet::new();
    let mut skips: Vec<(usize, usize)> = Vec::new();
    let mut all_names: Vec<String> = Vec::new();
    let mut has_all = false;
    let mut deco: Option<usize> = None;

    let mut i = 0;
    while i < n {
        if !t[i].first { i += 1; continue; }
        if p(i, "@") { if deco.is_none() { deco = Some(i); } i = le[i] + 1; continue; }
        let d = deco.take();
        let (kw_i, head) = if kw(i, "async") && kw(i + 1, "def") { (i + 1, i) } else { (i, i) };
        if (kw(kw_i, "def") || kw(kw_i, "class")) && id(kw_i + 1) {
            let is_def = kw(kw_i, "def");
            let mut j = kw_i + 2;
            let mut ok = true;
            if p(j, "[") { j = mate(j).map(|m| m + 1).unwrap_or(j); }
            if p(j, "(") { match mate(j) { Some(m) => j = m + 1, None => ok = false } } else if is_def { ok = false; }
            let lend = le[kw_i];
            let mut colon = None;
            if ok {
                let mut k = j;
                while k <= lend {
                    if p(k, ":") { colon = Some(k); break; }
                    if is_open(k) { match mate(k) { Some(m) => { k = m + 1; continue; } None => break } }
                    k += 1;
                }
            }
            if let Some(c) = colon {
                let indent = t[i].indent;
                let mut end = lend;
                if c == lend {
                    let mut m = lend + 1;
                    while m < n && t[m].indent > indent { end = le[m]; m = le[m] + 1; }
                }
                let start = d.unwrap_or(head);
                let doc = if c + 1 < n && t[c + 1].k == K::Str && (c + 1 <= lend || t[c + 1].first) && le[c + 1] == c + 1 {
                    collapse_cap(&unquote(&s(c + 1)), DOC_CHARS)
                } else { String::new() };
                decl_names.insert(kw_i + 1);
                symbols.push(RawSymbol {
                    name: s(kw_i + 1), kind: if is_def { "function" } else { "class" },
                    s: t[start].s, e: t[end].e, line: t[start].line, end_line: end_line(end),
                    signature: collapse_cap(&text(b, t[head].s, t[c].s), SIG_CHARS), doc, exported: false, impl_type: None,
                });
                tops.push(indent == 0);
            }
        } else if kw(i, "import") {
            let mut k = i + 1;
            let lend = le[i];
            while k <= lend && id(k) {
                let mut src = s(k);
                let first = src.clone();
                k += 1;
                while p(k, ".") && id(k + 1) { src.push('.'); src.push_str(&s(k + 1)); k += 2; }
                let local = if kw(k, "as") && id(k + 1) { k += 2; s(k - 1) } else { first };
                imports.push(Import { source: src, kind: "static", line: t[i].line, names: vec![("*".into(), local)] });
                if p(k, ",") { k += 1; } else { break; }
            }
            skips.push((i, lend));
        } else if kw(i, "from") {
            let lend = le[i];
            let mut k = i + 1;
            let mut src = String::new();
            while p(k, ".") || p(k, "...") { src.push_str(&s(k)); k += 1; }
            if id(k) && !kw(k, "import") {
                src.push_str(&s(k)); k += 1;
                while p(k, ".") && id(k + 1) { src.push('.'); src.push_str(&s(k + 1)); k += 2; }
            }
            if kw(k, "import") {
                k += 1;
                let mut names: Vec<(String, String)> = Vec::new();
                if p(k, "*") { names.push(("*".into(), "*".into())); }
                else {
                    if p(k, "(") { k += 1; }
                    while k <= lend && id(k) {
                        let name = s(k);
                        k += 1;
                        let local = if kw(k, "as") && id(k + 1) { k += 2; s(k - 1) } else { name.clone() };
                        names.push((name, local));
                        if p(k, ",") { k += 1; } else { break; }
                    }
                }
                imports.push(Import { source: src, kind: "static", line: t[i].line, names });
            }
            skips.push((i, lend));
        } else if t[i].indent == 0 && id(i) && (p(i + 1, "=") || p(i + 1, "+=") || p(i + 1, ":")) {
            let lend = le[i];
            if kw(i, "__all__") {
                has_all = true;
                for k in i + 1..=lend { if t[k].k == K::Str { all_names.push(unquote(&s(k))); } }
            } else {
                let has_eq = p(i + 1, "=") || (p(i + 1, ":") && (i + 2..=lend).any(|k| p(k, "=")));
                if has_eq {
                    decl_names.insert(i);
                    symbols.push(RawSymbol {
                        name: s(i), kind: "variable", s: t[i].s, e: t[lend].e, line: t[i].line, end_line: end_line(lend),
                        signature: collapse_cap(&text(b, t[i].s, t[lend].e), SIG_CHARS), doc: String::new(), exported: false, impl_type: None,
                    });
                    tops.push(true);
                }
            }
        }
        i += 1;
    }

    let mut exports: Vec<Export> = Vec::new();
    if has_all {
        for nm in &all_names { exports.push(Export { name: nm.clone(), local: nm.clone(), line: 0, source: None }); }
    } else {
        for (k, sym) in symbols.iter_mut().enumerate() {
            if tops[k] && !sym.name.starts_with('_') {
                sym.exported = true;
                exports.push(Export { name: sym.name.clone(), local: sym.name.clone(), line: sym.line, source: None });
            }
        }
    }
    if has_all {
        for e in exports.iter_mut() {
            if let Some(sym) = symbols.iter().find(|x| x.name == e.local) { e.line = sym.line; }
        }
    }

    let mut known: HashSet<String> = HashSet::new();
    for im in &imports { for (_, l) in &im.names { if l != "*" { known.insert(l.clone()); } } }
    for s in &symbols { known.insert(s.name.clone()); }

    let mut calls: Vec<RawCall> = Vec::new();
    let mut sk = 0usize;
    for i in 0..n {
        while sk < skips.len() && skips[sk].1 < i { sk += 1; }
        if sk < skips.len() && skips[sk].0 <= i && i <= skips[sk].1 { continue; }
        if t[i].k != K::Ident || decl_names.contains(&i) { continue; }
        let name = s(i);
        if i > 0 && p(i - 1, ".") {
            let recv = if i >= 2 && id(i - 2) { s(i - 2) } else { String::new() };
            if p(i + 1, "(") { calls.push(RawCall { name, receiver: recv, kind: "call", pos: t[i].s, line: t[i].line }); }
            else if !recv.is_empty() && known.contains(&recv) { calls.push(RawCall { name, receiver: recv, kind: "ref", pos: t[i].s, line: t[i].line }); }
            continue;
        }
        if i > 0 && p(i - 1, "@") {
            calls.push(RawCall { name, receiver: String::new(), kind: "call", pos: t[i].s, line: t[i].line });
            continue;
        }
        if p(i + 1, "(") {
            if SKIP_CALL.iter().any(|k| *k == name) { continue; }
            calls.push(RawCall { name, receiver: String::new(), kind: "call", pos: t[i].s, line: t[i].line });
        } else if known.contains(&name) {
            if p(i + 1, "=") && i > 0 && (p(i - 1, "(") || p(i - 1, ",")) { continue; }
            calls.push(RawCall { name, receiver: String::new(), kind: "ref", pos: t[i].s, line: t[i].line });
        }
    }
    Analysis { symbols, imports, exports, calls }
}
