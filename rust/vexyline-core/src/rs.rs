//! Rust: items with attributes and visibility, impl/trait blocks (methods are
//! qualified `Type::name`), `use` trees, macros, raw strings, lifetimes vs
//! char literals, nested block comments.
use std::collections::{HashMap, HashSet};
use crate::model::*;

#[derive(Clone, Copy, PartialEq)]
pub enum K { Ident, Punct, Str, Num, Life }

#[derive(Clone, Copy)]
pub struct Tok { pub k: K, pub s: usize, pub e: usize, pub line: u32 }

const SKIP_CALL: &[&str] = &["if", "while", "match", "for", "loop", "return", "fn", "Some", "Ok", "Err", "move", "in", "as", "unsafe", "where", "impl", "dyn"];
const STD_MACROS: &[&str] = &["println", "print", "eprintln", "eprint", "format", "vec", "assert", "assert_eq", "assert_ne", "debug_assert", "debug_assert_eq", "debug_assert_ne", "panic", "write", "writeln", "todo", "unimplemented", "unreachable", "matches", "include_str", "include_bytes", "concat", "stringify", "env", "cfg", "dbg", "format_args", "line", "file", "column", "module_path", "macro_rules"];
const ITEM_MODS: &[&str] = &["pub", "const", "async", "unsafe", "extern", "default"];

fn id_start(c: u8) -> bool { c.is_ascii_alphabetic() || c == b'_' || c >= 0x80 }
fn id_char(c: u8) -> bool { id_start(c) || c.is_ascii_digit() }
fn utf8_len(c: u8) -> usize { if c < 0x80 { 1 } else if c >= 0xF0 { 4 } else if c >= 0xE0 { 3 } else { 2 } }

fn scan_quoted(b: &[u8], mut k: usize, line: &mut u32) -> usize {
    let n = b.len();
    k += 1;
    while k < n {
        let c = b[k];
        if c == b'\\' { if k + 1 < n && b[k + 1] == b'\n' { *line += 1; } k += 2; continue; }
        if c == b'\n' { *line += 1; }
        if c == b'"' { return k + 1; }
        k += 1;
    }
    n
}

/// `r"…"`, `r#"…"#`, `br"…"` starting at `i` (the `r`/`b`), if one starts here.
fn raw_string(b: &[u8], i: usize, line: &mut u32) -> Option<usize> {
    let n = b.len();
    let mut j = i;
    if b[j] == b'b' { j += 1; }
    if j >= n || b[j] != b'r' { return None; }
    j += 1;
    let mut hashes = 0;
    while j < n && b[j] == b'#' { hashes += 1; j += 1; }
    if j >= n || b[j] != b'"' { return None; }
    j += 1;
    while j < n {
        if b[j] == b'\n' { *line += 1; }
        if b[j] == b'"' && (0..hashes).all(|h| j + 1 + h < n && b[j + 1 + h] == b'#') { return Some(j + 1 + hashes); }
        j += 1;
    }
    Some(n)
}

fn punct_len(b: &[u8], i: usize) -> usize {
    let n = b.len();
    let at = |k: usize| if i + k < n { b[i + k] } else { 0 };
    let three = [at(0), at(1), at(2)];
    for p in [b"..=", b"..."] { if &three == p { return 3; } }
    let two = [at(0), at(1)];
    for p in [b"::", b"->", b"=>", b"==", b"!=", b"<=", b">=", b"&&", b"||", b"..", b"+=", b"-=", b"*=", b"/=", b"%=", b"^=", b"&=", b"|="] { if &two == p { return 2; } }
    1
}

pub fn lex(b: &[u8]) -> (Vec<Tok>, Vec<Comment>) {
    let n = b.len();
    let mut toks = Vec::new();
    let mut comments = Vec::new();
    let mut i = if b.starts_with(&[0xEF, 0xBB, 0xBF]) { 3 } else { 0 };
    let mut line: u32 = 1;
    while i < n {
        let c = b[i];
        if c == b'\n' { line += 1; i += 1; continue; }
        if c == b' ' || c == b'\t' || c == b'\r' || c == 0x0b || c == 0x0c { i += 1; continue; }
        if c == b'/' && i + 1 < n && b[i + 1] == b'/' {
            let s = i;
            while i < n && b[i] != b'\n' { i += 1; }
            comments.push(Comment { s, e: i, line, end_line: line, block: false });
            continue;
        }
        if c == b'/' && i + 1 < n && b[i + 1] == b'*' {
            let (s, sl) = (i, line);
            let mut depth = 0;
            while i < n {
                if b[i] == b'/' && i + 1 < n && b[i + 1] == b'*' { depth += 1; i += 2; continue; }
                if b[i] == b'*' && i + 1 < n && b[i + 1] == b'/' { depth -= 1; i += 2; if depth == 0 { break; } continue; }
                if b[i] == b'\n' { line += 1; }
                i += 1;
            }
            comments.push(Comment { s, e: i.min(n), line: sl, end_line: line, block: true });
            continue;
        }
        let (s, sl) = (i, line);
        if c == b'"' { i = scan_quoted(b, i, &mut line); toks.push(Tok { k: K::Str, s, e: i, line: sl }); continue; }
        if c == b'b' && i + 1 < n && b[i + 1] == b'"' { i = scan_quoted(b, i + 1, &mut line); toks.push(Tok { k: K::Str, s, e: i, line: sl }); continue; }
        if (c == b'r' || c == b'b') && i + 1 < n {
            if let Some(e) = raw_string(b, i, &mut line) { i = e; toks.push(Tok { k: K::Str, s, e: i, line: sl }); continue; }
        }
        if c == b'\'' || (c == b'b' && i + 1 < n && b[i + 1] == b'\'') {
            let q = if c == b'b' { i + 1 } else { i };
            let is_char = q + 1 < n && (b[q + 1] == b'\\' || { let l = utf8_len(b[q + 1]); q + 1 + l < n && b[q + 1 + l] == b'\'' });
            if is_char {
                let mut k = q + 1;
                while k < n && b[k] != b'\'' && b[k] != b'\n' { if b[k] == b'\\' { k += 1; } k += 1; }
                i = (k + 1).min(n);
                toks.push(Tok { k: K::Str, s, e: i, line: sl });
                continue;
            }
            if c == b'\'' {
                let mut k = i + 1;
                while k < n && id_char(b[k]) { k += 1; }
                i = k.max(i + 1);
                toks.push(Tok { k: K::Life, s, e: i, line: sl });
                continue;
            }
        }
        if c == b'r' && i + 2 < n && b[i + 1] == b'#' && id_start(b[i + 2]) {
            let mut k = i + 2;
            while k < n && id_char(b[k]) { k += 1; }
            i = k;
            toks.push(Tok { k: K::Ident, s, e: i, line: sl });
            continue;
        }
        if id_start(c) {
            let mut k = i + 1;
            while k < n && id_char(b[k]) { k += 1; }
            i = k;
            toks.push(Tok { k: K::Ident, s, e: i, line: sl });
            continue;
        }
        if c.is_ascii_digit() {
            let mut k = i + 1;
            while k < n && (id_char(b[k]) || (b[k] == b'.' && k + 1 < n && b[k + 1].is_ascii_digit())) { k += 1; }
            i = k;
            toks.push(Tok { k: K::Num, s, e: i, line: sl });
            continue;
        }
        let l = punct_len(b, i);
        i += l;
        toks.push(Tok { k: K::Punct, s, e: i, line: sl });
    }
    (toks, comments)
}

pub fn analyze(b: &[u8]) -> Analysis {
    let (t, comments) = lex(b);
    let n = t.len();
    let tx = |i: usize| -> &[u8] { if i < n { &b[t[i].s..t[i].e] } else { b"" } };
    let s = |i: usize| text(b, t[i].s, t[i].e);
    let p = |i: usize, v: &str| i < n && t[i].k == K::Punct && tx(i) == v.as_bytes();
    let id = |i: usize| i < n && t[i].k == K::Ident;
    let kw = |i: usize, v: &str| id(i) && tx(i) == v.as_bytes();
    let kw_in = |i: usize, set: &[&str]| id(i) && set.iter().any(|k| k.as_bytes() == tx(i));
    let is_open = |i: usize| t[i].k == K::Punct && matches!(tx(i), b"(" | b"[" | b"{");
    let is_close = |i: usize| t[i].k == K::Punct && matches!(tx(i), b")" | b"]" | b"}");
    let (mates, encl) = brackets(&is_open, &is_close, n);
    let mate = |i: usize| -> Option<usize> { let m = *mates.get(i)?; if m == usize::MAX { None } else { Some(m) } };
    let end_line = |k: usize| t[k].line + b[t[k].s..t[k].e].iter().filter(|&&x| x == b'\n').count() as u32;
    let skip_angle = |j: usize| -> usize {
        let mut depth = 0i32;
        let mut k = j;
        while k < n {
            if p(k, "<") { depth += 1; }
            else if p(k, ">") { depth -= 1; if depth <= 0 { return k + 1; } }
            else if p(k, ";") || p(k, "{") { return k; }
            else if is_open(k) { if let Some(m) = mate(k) { k = m + 1; continue; } }
            k += 1;
        }
        n
    };
    // (attributes start, modifiers start)
    let item_start = |i: usize| -> (usize, usize) {
        let mut j = i;
        loop {
            if j > 0 && kw_in(j - 1, ITEM_MODS) { j -= 1; continue; }
            if j > 1 && t[j - 1].k == K::Str && kw(j - 2, "extern") { j -= 2; continue; }
            if j > 0 && p(j - 1, ")") { if let Some(m) = mate(j - 1) { if m > 0 && kw(m - 1, "pub") { j = m - 1; continue; } } }
            break;
        }
        let ms = j;
        while j > 0 && p(j - 1, "]") {
            match mate(j - 1) { Some(m) if m > 0 && p(m - 1, "#") => j = m - 1, _ => break }
        }
        (j, ms)
    };
    let scan_to = |mut k: usize, stops: &[&str]| -> usize {
        while k < n {
            if stops.iter().any(|x| p(k, x)) { return k; }
            if is_open(k) { match mate(k) { Some(m) => { k = m + 1; continue; } None => return n - 1 } }
            k += 1;
        }
        n.saturating_sub(1)
    };

    let mut symbols: Vec<RawSymbol> = Vec::new();
    let mut tops: Vec<bool> = Vec::new();
    let mut imports: Vec<Import> = Vec::new();
    let mut exports: Vec<Export> = Vec::new();
    let mut decl_names: HashSet<usize> = HashSet::new();
    let mut skips: Vec<(usize, usize)> = Vec::new();
    let mut bodies: HashMap<usize, String> = HashMap::new();

    let push = |symbols: &mut Vec<RawSymbol>, tops: &mut Vec<bool>, name: String, kind: &'static str, i: usize, end: usize, sig_end: usize, impl_type: Option<String>| {
        let (a, m) = item_start(i);
        let exported = (m..i).any(|k| kw(k, "pub"));
        let pe = if a > 0 { t[a - 1].e } else { 0 };
        let doc = doc_before(b, &comments, pe, t[a].s, t[a].line, true);
        let sig = collapse_cap(&text(b, t[m].s, sig_end), SIG_CHARS);
        symbols.push(RawSymbol { name, kind, s: t[a].s, e: t[end].e, line: t[a].line, end_line: end_line(end), signature: sig, doc, exported, impl_type });
        tops.push(encl[i] == usize::MAX);
    };

    let mut i = 0;
    while i < n {
        if t[i].k != K::Ident { i += 1; continue; }
        let word = tx(i).to_vec();
        let prev_dot = i > 0 && p(i - 1, ".");
        match &word[..] {
            b"fn" if !prev_dot && id(i + 1) => {
                let mut j = i + 2;
                if p(j, "<") { j = skip_angle(j); }
                if p(j, "(") {
                    if let Some(close) = mate(j) {
                        let k = scan_to(close + 1, &["{", ";"]);
                        let end = if p(k, "{") { mate(k).unwrap_or(k) } else { k };
                        let owner = if encl[i] != usize::MAX { bodies.get(&encl[i]).cloned() } else { None };
                        let kind = if owner.is_some() { "method" } else { "function" };
                        decl_names.insert(i + 1);
                        push(&mut symbols, &mut tops, s(i + 1), kind, i, end, t[k].s, owner);
                    }
                }
            }
            b"struct" | b"enum" | b"union" | b"trait" if !prev_dot && id(i + 1) && (word != b"union" || p(i + 2, "{") || p(i + 2, "<")) => {
                let mut j = i + 2;
                if p(j, "<") { j = skip_angle(j); }
                let k = scan_to(j, &["{", ";", "("]);
                let (end, sig_end) = if p(k, "{") {
                    if word == b"trait" { bodies.insert(k, s(i + 1)); }
                    (mate(k).unwrap_or(k), t[k].s)
                } else if p(k, "(") {
                    let m = mate(k).unwrap_or(k);
                    let e = if p(m + 1, ";") { m + 1 } else { m };
                    (e, t[e].s)
                } else { (k, t[k].s) };
                decl_names.insert(i + 1);
                push(&mut symbols, &mut tops, s(i + 1), "class", i, end, sig_end, None);
            }
            b"impl" if !(i > 0 && (p(i - 1, ":") || p(i - 1, "->") || p(i - 1, "(") || p(i - 1, ",") || p(i - 1, "&") || p(i - 1, "<") || p(i - 1, "="))) => {
                let mut j = i + 1;
                if p(j, "<") { j = skip_angle(j); }
                let k = scan_to(j, &["{", ";"]);
                if p(k, "{") {
                    let from = (j..k).find(|&q| kw(q, "for")).map(|q| q + 1).unwrap_or(j);
                    let mut depth = 0i32;
                    let mut ty = String::new();
                    for q in from..k {
                        if kw(q, "where") { break; }
                        if p(q, "<") { depth += 1; } else if p(q, ">") { depth -= 1; }
                        else if depth == 0 && id(q) && !kw(q, "dyn") && !kw(q, "mut") { ty = s(q); }
                    }
                    if !ty.is_empty() { bodies.insert(k, ty); }
                }
            }
            b"mod" if !prev_dot && id(i + 1) => {
                if p(i + 2, "{") {
                    let end = mate(i + 2).unwrap_or(i + 2);
                    decl_names.insert(i + 1);
                    push(&mut symbols, &mut tops, s(i + 1), "module", i, end, t[i + 2].s, None);
                } else if p(i + 2, ";") {
                    decl_names.insert(i + 1);
                    push(&mut symbols, &mut tops, s(i + 1), "module", i, i + 2, t[i + 2].s, None);
                    imports.push(Import { source: s(i + 1), kind: "mod", line: t[i].line, names: vec![] });
                }
            }
            b"type" if !prev_dot && id(i + 1) && (p(i + 2, "=") || p(i + 2, "<")) => {
                let k = scan_to(i + 2, &[";"]);
                decl_names.insert(i + 1);
                push(&mut symbols, &mut tops, s(i + 1), "type", i, k, t[k].s, None);
            }
            b"const" | b"static" if !prev_dot => {
                let mut j = i + 1;
                if kw(j, "mut") { j += 1; }
                if id(j) && p(j + 1, ":") && !kw(j, "_") {
                    let k = scan_to(j + 1, &[";"]);
                    decl_names.insert(j);
                    push(&mut symbols, &mut tops, s(j), "variable", i, k, t[k].s, None);
                }
            }
            b"macro_rules" if p(i + 1, "!") && id(i + 2) && (p(i + 3, "{") || p(i + 3, "(")) => {
                let m = mate(i + 3).unwrap_or(i + 3);
                let end = if p(m + 1, ";") { m + 1 } else { m };
                decl_names.insert(i + 2);
                push(&mut symbols, &mut tops, s(i + 2), "macro", i, end, t[i + 3].s, None);
            }
            b"use" if !prev_dot => {
                let semi = scan_to(i + 1, &[";"]);
                let mut leaves: Vec<(String, String, String)> = Vec::new();
                parse_use(&|q| p(q, "::"), &|q| p(q, "{"), &|q| p(q, ","), &|q| p(q, "*"), &|q| id(q), &|q| kw(q, "as"), &s, &mate, i + 1, semi, Vec::new(), &mut leaves);
                let (_, m) = item_start(i);
                let public = (m..i).any(|k| kw(k, "pub"));
                let mut groups: Vec<(String, Vec<(String, String)>)> = Vec::new();
                for (src, imp, loc) in leaves {
                    if public { exports.push(Export { name: if loc == "*" { "*".into() } else { loc.clone() }, local: imp.clone(), line: t[i].line, source: Some(src.clone()) }); }
                    match groups.iter_mut().find(|g| g.0 == src) { Some(g) => g.1.push((imp, loc)), None => groups.push((src, vec![(imp, loc)])) }
                }
                for (src, names) in groups { imports.push(Import { source: src, kind: if public { "reexport" } else { "use" }, line: t[i].line, names }); }
                skips.push((i, semi));
            }
            _ => {}
        }
        i += 1;
    }

    for (k, sym) in symbols.iter().enumerate() {
        if sym.exported && tops[k] { exports.push(Export { name: sym.name.clone(), local: sym.name.clone(), line: sym.line, source: None }); }
    }
    let mut known: HashSet<String> = HashSet::new();
    for im in &imports { for (_, l) in &im.names { if l != "*" { known.insert(l.clone()); } } }
    for sym in &symbols { if sym.kind != "method" { known.insert(sym.name.clone()); } }

    let mut calls: Vec<RawCall> = Vec::new();
    skips.sort();
    let mut sk = 0usize;
    for i in 0..n {
        while sk < skips.len() && skips[sk].1 < i { sk += 1; }
        if sk < skips.len() && skips[sk].0 <= i && i <= skips[sk].1 { continue; }
        if t[i].k != K::Ident || decl_names.contains(&i) { continue; }
        let name = s(i);
        if p(i + 1, "!") && (p(i + 2, "(") || p(i + 2, "[") || p(i + 2, "{")) {
            if !STD_MACROS.iter().any(|m| *m == name) { calls.push(RawCall { name, receiver: String::new(), kind: "macro", pos: t[i].s, line: t[i].line }); }
            continue;
        }
        let turbofish = p(i + 1, "::") && p(i + 2, "<") && p(skip_angle(i + 2), "(");
        let is_call = p(i + 1, "(") || turbofish;
        if i > 0 && p(i - 1, ".") {
            let recv = if i >= 2 && id(i - 2) { s(i - 2) } else { String::new() };
            if is_call { calls.push(RawCall { name, receiver: recv, kind: "call", pos: t[i].s, line: t[i].line }); }
            continue;
        }
        let recv = if i >= 2 && p(i - 1, "::") && id(i - 2) { s(i - 2) } else { String::new() };
        if is_call {
            if SKIP_CALL.iter().any(|k| *k == name) { continue; }
            calls.push(RawCall { name, receiver: recv, kind: "call", pos: t[i].s, line: t[i].line });
        } else if known.contains(&name) {
            if p(i + 1, ":") && i > 0 && (p(i - 1, "{") || p(i - 1, ",")) { continue; }
            calls.push(RawCall { name, receiver: recv, kind: "ref", pos: t[i].s, line: t[i].line });
        }
    }
    Analysis { symbols, imports, exports, calls }
}

/// A `use` tree → (source path, imported name, local name) leaves.
#[allow(clippy::too_many_arguments)]
fn parse_use(
    pp: &dyn Fn(usize) -> bool, brace: &dyn Fn(usize) -> bool, comma: &dyn Fn(usize) -> bool, star: &dyn Fn(usize) -> bool,
    id: &dyn Fn(usize) -> bool, as_kw: &dyn Fn(usize) -> bool, s: &dyn Fn(usize) -> String, mate: &dyn Fn(usize) -> Option<usize>,
    mut k: usize, end: usize, prefix: Vec<String>, out: &mut Vec<(String, String, String)>,
) -> usize {
    let mut segs = prefix;
    if pp(k) { k += 1; }
    while k < end && id(k) && pp(k + 1) { segs.push(s(k)); k += 2; }
    if k >= end { return end; }
    if brace(k) {
        let m = mate(k).unwrap_or(end).min(end);
        let mut q = k + 1;
        while q < m {
            let before = q;
            q = parse_use(pp, brace, comma, star, id, as_kw, s, mate, q, m, segs.clone(), out);
            if q < m && comma(q) { q += 1; }
            if q == before { q += 1; }
        }
        return m + 1;
    }
    if star(k) { out.push((segs.join("::"), "*".into(), "*".into())); return k + 1; }
    if id(k) {
        let name = s(k);
        k += 1;
        let alias = if k < end && as_kw(k) && id(k + 1) { k += 2; Some(s(k - 1)) } else { None };
        if name == "self" {
            let last = segs.last().cloned().unwrap_or_default();
            out.push((segs.join("::"), "*".into(), alias.unwrap_or(last)));
        } else if segs.is_empty() {
            out.push((name.clone(), "*".into(), alias.unwrap_or(name)));
        } else {
            out.push((segs.join("::"), name.clone(), alias.unwrap_or(name)));
        }
        return k;
    }
    k + 1
}
