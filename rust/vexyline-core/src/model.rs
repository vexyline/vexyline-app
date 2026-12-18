//! The index contract shared by every language analyzer, and the steps that
//! are the same for all of them: ordering, parents, qualified names, which
//! symbol encloses each call, de-duplication, caps, and JSON output.
//!
//! `src/services/core/codeIndex/` is a line-for-line JavaScript port of this
//! crate (the fallback while the native module is not linked). Both are
//! checked against `tests/fixtures/code-index/*` — change them together.

pub const CONTRACT: u32 = 2;
pub const MAX_SYMBOLS: usize = 5000;
pub const MAX_CALLS: usize = 20000;
pub const MAX_IMPORTS: usize = 2000;
pub const MAX_EXPORTS: usize = 2000;
pub const SIG_CHARS: usize = 160;
pub const DOC_CHARS: usize = 200;

/// A symbol as an analyzer finds it (byte offsets into the source).
pub struct RawSymbol {
    pub name: String,
    pub kind: &'static str,
    pub s: usize,
    pub e: usize,
    pub line: u32,
    pub end_line: u32,
    pub signature: String,
    pub doc: String,
    pub exported: bool,
    /// Rust: the type of the enclosing `impl`/`trait` block.
    pub impl_type: Option<String>,
}

pub struct Import {
    pub source: String,
    pub kind: &'static str,
    pub line: u32,
    pub names: Vec<(String, String)>,
}

pub struct Export {
    pub name: String,
    pub local: String,
    pub line: u32,
    pub source: Option<String>,
}

pub struct RawCall {
    pub name: String,
    pub receiver: String,
    pub kind: &'static str,
    pub pos: usize,
    pub line: u32,
}

pub struct Analysis {
    pub symbols: Vec<RawSymbol>,
    pub imports: Vec<Import>,
    pub exports: Vec<Export>,
    pub calls: Vec<RawCall>,
}

pub struct Symbol {
    pub raw: RawSymbol,
    pub qualified: String,
    pub parent: i64,
}

pub struct Call {
    pub name: String,
    pub receiver: String,
    pub kind: &'static str,
    pub line: u32,
    pub symbol: i64,
}

pub struct Index {
    pub path: String,
    pub language: &'static str,
    pub symbols: Vec<Symbol>,
    pub imports: Vec<Import>,
    pub exports: Vec<Export>,
    pub calls: Vec<Call>,
    pub truncated: bool,
}

// ── Text helpers ────────────────────────────────────────────────────────────

pub fn is_ws(c: char) -> bool {
    matches!(c, ' ' | '\t' | '\r' | '\n' | '\u{0b}' | '\u{0c}')
}

/// Whitespace runs → one space, trimmed, at most `cap` characters ('…' marks a cut).
pub fn collapse_cap(s: &str, cap: usize) -> String {
    let mut out = String::new();
    let mut pending = false;
    for c in s.chars() {
        if is_ws(c) {
            pending = !out.is_empty();
        } else {
            if pending { out.push(' '); pending = false; }
            out.push(c);
        }
    }
    let count = out.chars().count();
    if count > cap {
        let mut cut: String = out.chars().take(cap - 1).collect();
        cut.push('…');
        cut
    } else {
        out
    }
}

/// A comment's text without its markers (`/** */`, `*`, `///`, `//!`, `//`).
pub fn clean_comment(raw: &str) -> String {
    let mut s = raw;
    if let Some(r) = s.strip_prefix("/**") { s = r; } else if let Some(r) = s.strip_prefix("/*") { s = r; }
    if let Some(r) = s.strip_suffix("*/") { s = r; }
    let mut parts: Vec<&str> = Vec::new();
    for line in s.split('\n') {
        let l = line.trim_start_matches(is_ws);
        let l = if let Some(r) = l.strip_prefix("///") { r }
            else if let Some(r) = l.strip_prefix("//!") { r }
            else if let Some(r) = l.strip_prefix("//") { r }
            else if let Some(r) = l.strip_prefix('*') { r }
            else { l };
        parts.push(l);
    }
    collapse_cap(&parts.join(" "), DOC_CHARS)
}

/// A string literal's content: prefix letters and quotes removed.
pub fn unquote(raw: &str) -> String {
    let s = raw.trim_start_matches(|c: char| c.is_ascii_alphabetic());
    for q in ["\"\"\"", "'''"] {
        if s.len() >= 6 && s.starts_with(q) && s.ends_with(q) { return s[3..s.len() - 3].to_string(); }
    }
    let b = s.as_bytes();
    if b.len() >= 2 && (b[0] == b'"' || b[0] == b'\'' || b[0] == b'`') && b[b.len() - 1] == b[0] {
        return s[1..s.len() - 1].to_string();
    }
    if !b.is_empty() && (b[0] == b'"' || b[0] == b'\'' || b[0] == b'`') { return s[1..].to_string(); }
    s.to_string()
}

pub fn text(b: &[u8], s: usize, e: usize) -> String {
    String::from_utf8_lossy(&b[s.min(b.len())..e.min(b.len())]).into_owned()
}

/// The first line of [s, e) (a declaration's head when there is no body).
pub fn first_line(b: &[u8], s: usize, e: usize) -> String {
    let e = e.min(b.len());
    let mut end = s;
    while end < e && b[end] != b'\n' { end += 1; }
    collapse_cap(&text(b, s, end), SIG_CHARS)
}

// ── Finalize ────────────────────────────────────────────────────────────────

pub fn finalize(path: &str, language: &'static str, rust_paths: bool, mut a: Analysis) -> Index {
    let mut truncated = false;
    // Stable sort by start: equal starts keep discovery order.
    a.symbols.sort_by(|x, y| x.s.cmp(&y.s));
    if a.symbols.len() > MAX_SYMBOLS { a.symbols.truncate(MAX_SYMBOLS); truncated = true; }
    if a.imports.len() > MAX_IMPORTS { a.imports.truncate(MAX_IMPORTS); truncated = true; }
    if a.exports.len() > MAX_EXPORTS { a.exports.truncate(MAX_EXPORTS); truncated = true; }

    // Exported by a separate `export { x }` / `module.exports = x`.
    for ex in &a.exports {
        if ex.source.is_some() || ex.local.is_empty() { continue; }
        for s in a.symbols.iter_mut() {
            if s.name == ex.local && s.kind != "method" { s.exported = true; }
        }
    }

    // Parents by containment (innermost enclosing range).
    let n = a.symbols.len();
    let mut parents: Vec<i64> = vec![-1; n];
    let mut stack: Vec<usize> = Vec::new();
    for i in 0..n {
        let (s, e) = (a.symbols[i].s, a.symbols[i].e);
        while let Some(&top) = stack.last() {
            if a.symbols[top].s <= s && e <= a.symbols[top].e { break; }
            stack.pop();
        }
        parents[i] = stack.last().map(|&t| t as i64).unwrap_or(-1);
        stack.push(i);
    }
    // Rust: a method's parent is the type its impl block is for, when that
    // type is declared in this file.
    if rust_paths {
        for i in 0..n {
            if let Some(t) = a.symbols[i].impl_type.clone() {
                if let Some(j) = (0..n).find(|&j| a.symbols[j].name == t && a.symbols[j].kind == "class") {
                    parents[i] = j as i64;
                }
            }
        }
    }
    // A function directly inside a class is a method.
    for i in 0..n {
        if parents[i] >= 0 && a.symbols[i].kind == "function" && a.symbols[parents[i] as usize].kind == "class" {
            a.symbols[i].kind = "method";
        }
    }
    let mut qualified: Vec<String> = Vec::with_capacity(n);
    for i in 0..n {
        let name = a.symbols[i].name.clone();
        let q = if rust_paths {
            if let Some(t) = &a.symbols[i].impl_type { format!("{}::{}", t, name) }
            else if parents[i] >= 0 && (parents[i] as usize) < i { format!("{}::{}", qualified[parents[i] as usize], name) }
            else { name }
        } else if parents[i] >= 0 && (parents[i] as usize) < i {
            format!("{}.{}", qualified[parents[i] as usize], name)
        } else { name };
        qualified.push(q);
    }

    // Which symbol encloses each call (calls arrive in source order).
    let mut calls: Vec<Call> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut stack: Vec<usize> = Vec::new();
    let mut next = 0usize;
    for c in a.calls.iter() {
        while next < n && a.symbols[next].s <= c.pos { stack.push(next); next += 1; }
        while let Some(&top) = stack.last() {
            if c.pos < a.symbols[top].e { break; }
            stack.pop();
        }
        // The innermost symbol that really contains the position.
        let sym = stack.iter().rev().find(|&&k| a.symbols[k].s <= c.pos && c.pos < a.symbols[k].e)
            .map(|&k| k as i64).unwrap_or(-1);
        let key = (sym, c.kind, c.receiver.clone(), c.name.clone());
        if seen.contains(&key) { continue; }
        seen.insert(key);
        if calls.len() >= MAX_CALLS { truncated = true; break; }
        calls.push(Call { name: c.name.clone(), receiver: c.receiver.clone(), kind: c.kind, line: c.line, symbol: sym });
    }

    let symbols = a.symbols.into_iter().zip(parents).zip(qualified)
        .map(|((raw, parent), qualified)| Symbol { raw, parent, qualified }).collect();
    Index { path: path.to_string(), language, symbols, imports: a.imports, exports: a.exports, calls, truncated }
}

// ── JSON ────────────────────────────────────────────────────────────────────

pub fn js(out: &mut String, s: &str) {
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
}

impl Index {
    pub fn to_json(&self) -> String {
        let mut o = String::with_capacity(4096);
        o.push_str(&format!("{{\"contract\":{},\"path\":", CONTRACT));
        js(&mut o, &self.path);
        o.push_str(",\"language\":");
        js(&mut o, self.language);
        o.push_str(",\"symbols\":[");
        for (i, s) in self.symbols.iter().enumerate() {
            if i > 0 { o.push(','); }
            o.push_str("{\"name\":"); js(&mut o, &s.raw.name);
            o.push_str(",\"qualified\":"); js(&mut o, &s.qualified);
            o.push_str(",\"kind\":"); js(&mut o, s.raw.kind);
            o.push_str(&format!(",\"parent\":{},\"line\":{},\"endLine\":{},\"fromByte\":{},\"toByte\":{}",
                s.parent, s.raw.line, s.raw.end_line, s.raw.s, s.raw.e));
            o.push_str(",\"signature\":"); js(&mut o, &s.raw.signature);
            o.push_str(&format!(",\"exported\":{}", s.raw.exported));
            o.push_str(",\"doc\":"); js(&mut o, &s.raw.doc);
            o.push('}');
        }
        o.push_str("],\"imports\":[");
        for (i, im) in self.imports.iter().enumerate() {
            if i > 0 { o.push(','); }
            o.push_str("{\"source\":"); js(&mut o, &im.source);
            o.push_str(",\"kind\":"); js(&mut o, im.kind);
            o.push_str(&format!(",\"line\":{},\"names\":[", im.line));
            for (k, (imp, loc)) in im.names.iter().enumerate() {
                if k > 0 { o.push(','); }
                o.push_str("{\"imported\":"); js(&mut o, imp);
                o.push_str(",\"local\":"); js(&mut o, loc);
                o.push('}');
            }
            o.push_str("]}");
        }
        o.push_str("],\"exports\":[");
        for (i, ex) in self.exports.iter().enumerate() {
            if i > 0 { o.push(','); }
            o.push_str("{\"name\":"); js(&mut o, &ex.name);
            o.push_str(",\"local\":"); js(&mut o, &ex.local);
            o.push_str(&format!(",\"line\":{},\"source\":", ex.line));
            match &ex.source { Some(s) => js(&mut o, s), None => o.push_str("null") }
            o.push('}');
        }
        o.push_str("],\"calls\":[");
        for (i, c) in self.calls.iter().enumerate() {
            if i > 0 { o.push(','); }
            o.push_str("{\"name\":"); js(&mut o, &c.name);
            o.push_str(",\"receiver\":"); js(&mut o, &c.receiver);
            o.push_str(",\"kind\":"); js(&mut o, c.kind);
            o.push_str(&format!(",\"line\":{},\"symbol\":{}}}", c.line, c.symbol));
        }
        o.push_str(&format!("],\"truncated\":{}}}", self.truncated));
        o
    }
}

/// Bracket partners and the innermost open bracket around each token.
pub fn brackets(is_open: &dyn Fn(usize) -> bool, is_close: &dyn Fn(usize) -> bool, n: usize) -> (Vec<usize>, Vec<usize>) {
    let mut mates = vec![usize::MAX; n];
    let mut encl = vec![usize::MAX; n];
    let mut stack: Vec<usize> = Vec::new();
    for i in 0..n {
        if is_close(i) {
            if let Some(o) = stack.pop() { mates[o] = i; mates[i] = o; }
            encl[i] = *stack.last().unwrap_or(&usize::MAX);
        } else {
            encl[i] = *stack.last().unwrap_or(&usize::MAX);
            if is_open(i) { stack.push(i); }
        }
    }
    (mates, encl)
}

/// Comments are [start, end, line, end_line, block].
pub struct Comment { pub s: usize, pub e: usize, pub line: u32, pub end_line: u32, pub block: bool }

/// The doc comment directly above a declaration starting at `start` (line
/// `line`), with nothing but whitespace between it and the previous token
/// ending at `prev_end`. `rust`: only `///` and `/** */` count.
pub fn doc_before(b: &[u8], comments: &[Comment], prev_end: usize, start: usize, line: u32, rust: bool) -> String {
    let from = comments.partition_point(|c| c.s < prev_end);
    let to = comments.partition_point(|c| c.s < start);
    if from >= to { return String::new(); }
    let last = &comments[to - 1];
    if last.block {
        let t = text(b, last.s, last.e);
        if t.starts_with("/**") && t != "/**/" && last.end_line + 1 >= line { return clean_comment(&t); }
        return String::new();
    }
    let is_doc_line = |c: &Comment| -> bool {
        if c.block { return false; }
        if !rust { return true; }
        let t = &b[c.s..c.e];
        t.starts_with(b"///") && !t.starts_with(b"////")
    };
    if !is_doc_line(last) || last.line + 1 < line { return String::new(); }
    let mut k = to - 1;
    while k > from && is_doc_line(&comments[k - 1]) && comments[k - 1].line + 1 == comments[k].line { k -= 1; }
    let raw: Vec<String> = (k..to).map(|i| text(b, comments[i].s, comments[i].e)).collect();
    clean_comment(&raw.join("\n"))
}
