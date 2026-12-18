//! JavaScript / TypeScript / JSX.
//!
//! The lexer understands what breaks naive scanners: template literals with
//! `${}` expressions, regex literals (by the previous token), and JSX text
//! (`<Text>Don't</Text>` must not open a string). Only CODE braces are
//! emitted as tokens, so `{`/`}` balance and give exact symbol ranges.
use std::collections::{HashMap, HashSet};
use crate::model::*;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum K { Ident, Punct, Str, Num, Regex, Jsx, JsxEnd }

#[derive(Clone, Copy)]
pub struct Tok { pub k: K, pub s: usize, pub e: usize, pub line: u32, pub nl: bool }

#[derive(Clone, Copy, PartialEq)]
enum Mode { Code(u32, u8), Template, JsxTag, JsxChildren }

const BEFORE_EXPR: &[&str] = &["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"];
const SKIP_CALL: &[&str] = &["if", "for", "while", "switch", "catch", "function", "return", "typeof", "super", "import", "require", "with", "do", "else", "in", "of", "new", "delete", "void", "await", "async", "case", "yield"];
const MODIFIERS: &[&str] = &["export", "default", "async", "declare", "abstract"];
const MEMBER_MODS: &[&str] = &["static", "async", "get", "set", "public", "private", "protected", "readonly", "override", "abstract", "declare"];
const WRAPPERS: &[&str] = &["memo", "forwardRef", "useCallback", "useMemo", "observer"];
const STMT_KW: &[&str] = &["const", "let", "var", "function", "class", "export", "import", "return", "if", "for", "while", "switch", "throw", "try"];
const BINARY_KW: &[&str] = &["in", "instanceof", "of", "as", "satisfies"];

fn id_start(c: u8) -> bool { c.is_ascii_alphabetic() || c == b'_' || c == b'$' || c >= 0x80 }
fn id_char(c: u8) -> bool { id_start(c) || c.is_ascii_digit() }

fn regex_ok(b: &[u8], prev: Option<&Tok>) -> bool {
    match prev {
        None => true,
        Some(t) => match t.k {
            K::Punct => { let s = &b[t.s..t.e]; s != b")" && s != b"]" && s != b"}" }
            K::Ident => BEFORE_EXPR.iter().any(|k| k.as_bytes() == &b[t.s..t.e]),
            _ => false,
        },
    }
}

fn skip_string(b: &[u8], mut i: usize, q: u8, line: &mut u32) -> usize {
    let n = b.len();
    i += 1;
    while i < n {
        let c = b[i];
        if c == b'\\' { if i + 1 < n && b[i + 1] == b'\n' { *line += 1; } i += 2; continue; }
        if c == q { return i + 1; }
        if c == b'\n' { return i; }
        i += 1;
    }
    n
}

fn scan_regex(b: &[u8], i: usize) -> Option<usize> {
    let n = b.len();
    let mut j = i + 1;
    let mut class = false;
    while j < n {
        let c = b[j];
        if c == b'\n' { return None; }
        if c == b'\\' { j += 2; continue; }
        if class { if c == b']' { class = false; } }
        else if c == b'[' { class = true; }
        else if c == b'/' { j += 1; while j < n && id_char(b[j]) { j += 1; } return Some(j); }
        j += 1;
    }
    None
}

fn punct_len(b: &[u8], i: usize) -> usize {
    let n = b.len();
    let at = |k: usize| if i + k < n { b[i + k] } else { 0 };
    let three = [at(0), at(1), at(2)];
    for p in [b"===", b"!==", b"...", b"&&=", b"||=", b"??=", b"**="] {
        if &three == p { return 3; }
    }
    let two = [at(0), at(1)];
    if &two == b"?." { return if at(2).is_ascii_digit() { 1 } else { 2 }; }
    for p in [b"=>", b"==", b"!=", b"<=", b">=", b"&&", b"||", b"??", b"++", b"--", b"+=", b"-=", b"*=", b"/=", b"%=", b"&=", b"|=", b"^=", b"**"] {
        if &two == p { return 2; }
    }
    1
}

fn jsx_open(b: &[u8], i: usize, toks: &mut Vec<Tok>, line: u32) -> usize {
    let n = b.len();
    let mut j = i + 1;
    let s = j;
    while j < n && (id_char(b[j]) || b[j] == b'.' || b[j] == b'-' || b[j] == b':') { j += 1; }
    toks.push(Tok { k: K::Jsx, s, e: j, line, nl: false });
    j
}

pub fn lex(b: &[u8], jsx: bool) -> (Vec<Tok>, Vec<Comment>) {
    let n = b.len();
    let mut toks: Vec<Tok> = Vec::new();
    let mut comments: Vec<Comment> = Vec::new();
    let mut modes: Vec<Mode> = vec![Mode::Code(0, 0)];
    let mut i = if b.starts_with(&[0xEF, 0xBB, 0xBF]) { 3 } else { 0 };
    let mut line: u32 = 1;
    let mut nl = false;
    macro_rules! push { ($k:expr, $s:expr, $e:expr) => {{ toks.push(Tok { k: $k, s: $s, e: $e, line, nl }); nl = false; }}; }
    // Leaving a JSX element back into code: an expression ended there.
    macro_rules! jsx_done { () => {{ if let Some(Mode::Code(..)) = modes.last() { toks.push(Tok { k: K::JsxEnd, s: i, e: i, line, nl: false }); } }}; }
    while i < n {
        let mode = *modes.last().unwrap_or(&Mode::Code(0, 0));
        match mode {
            Mode::Template => {
                let c = b[i];
                if c == b'`' { push!(K::Str, i, i + 1); i += 1; modes.pop(); }
                else if c == b'\\' { if i + 1 < n && b[i + 1] == b'\n' { line += 1; } i += 2; }
                else if c == b'$' && i + 1 < n && b[i + 1] == b'{' { modes.push(Mode::Code(0, 1)); i += 2; }
                else { if c == b'\n' { line += 1; } i += 1; }
            }
            Mode::JsxTag => {
                let c = b[i];
                if c == b'\n' { line += 1; i += 1; }
                else if c == b'/' && i + 1 < n && b[i + 1] == b'>' { i += 2; modes.pop(); jsx_done!(); }
                else if c == b'>' { i += 1; if let Some(m) = modes.last_mut() { *m = Mode::JsxChildren; } }
                else if c == b'{' { i += 1; modes.push(Mode::Code(0, 2)); }
                else if c == b'"' || c == b'\'' { i = skip_string(b, i, c, &mut line); }
                else { i += 1; }
            }
            Mode::JsxChildren => {
                let c = b[i];
                if c == b'\n' { line += 1; i += 1; }
                else if c == b'{' { i += 1; modes.push(Mode::Code(0, 2)); }
                else if c == b'<' && i + 1 < n && b[i + 1] == b'/' {
                    i += 2;
                    while i < n && b[i] != b'>' { if b[i] == b'\n' { line += 1; } i += 1; }
                    i = (i + 1).min(n);
                    modes.pop();
                    jsx_done!();
                }
                else if c == b'<' && i + 1 < n && (id_start(b[i + 1]) || b[i + 1] == b'>') {
                    i = jsx_open(b, i, &mut toks, line);
                    modes.push(Mode::JsxTag);
                }
                else { i += 1; }
            }
            Mode::Code(braces, kind) => {
                let c = b[i];
                if c == b'\n' { line += 1; nl = true; i += 1; continue; }
                if c == b' ' || c == b'\t' || c == b'\r' || c == 0x0b || c == 0x0c { i += 1; continue; }
                if c == b'/' && i + 1 < n && b[i + 1] == b'/' {
                    let s = i;
                    while i < n && b[i] != b'\n' { i += 1; }
                    comments.push(Comment { s, e: i, line, end_line: line, block: false });
                    continue;
                }
                if c == b'/' && i + 1 < n && b[i + 1] == b'*' {
                    let (s, sl) = (i, line);
                    i += 2;
                    while i < n && !(b[i] == b'*' && i + 1 < n && b[i + 1] == b'/') { if b[i] == b'\n' { line += 1; nl = true; } i += 1; }
                    i = (i + 2).min(n);
                    comments.push(Comment { s, e: i, line: sl, end_line: line, block: true });
                    continue;
                }
                let ok_expr = regex_ok(b, toks.last());
                if c == b'/' {
                    if ok_expr { if let Some(e) = scan_regex(b, i) { push!(K::Regex, i, e); i = e; continue; } }
                    let l = punct_len(b, i); push!(K::Punct, i, i + l); i += l; continue;
                }
                if c == b'"' || c == b'\'' { let s = i; i = skip_string(b, i, c, &mut line); push!(K::Str, s, i); continue; }
                if c == b'`' { push!(K::Str, i, i + 1); i += 1; modes.push(Mode::Template); continue; }
                if c.is_ascii_digit() || (c == b'.' && i + 1 < n && b[i + 1].is_ascii_digit()) {
                    let s = i; i += 1;
                    while i < n && (id_char(b[i]) || b[i] == b'.') { i += 1; }
                    push!(K::Num, s, i); continue;
                }
                if id_start(c) || (c == b'#' && i + 1 < n && id_start(b[i + 1])) {
                    let s = i; i += 1;
                    while i < n && id_char(b[i]) { i += 1; }
                    push!(K::Ident, s, i); continue;
                }
                if c == b'{' { if let Some(m) = modes.last_mut() { *m = Mode::Code(braces + 1, kind); } push!(K::Punct, i, i + 1); i += 1; continue; }
                if c == b'}' {
                    if braces == 0 && kind != 0 { modes.pop(); i += 1; continue; }
                    if let Some(m) = modes.last_mut() { *m = Mode::Code(braces.saturating_sub(1), kind); }
                    push!(K::Punct, i, i + 1); i += 1; continue;
                }
                if c == b'<' && jsx && ok_expr && i + 1 < n && (id_start(b[i + 1]) || b[i + 1] == b'>') {
                    i = jsx_open(b, i, &mut toks, line);
                    nl = false;
                    modes.push(Mode::JsxTag);
                    continue;
                }
                let l = punct_len(b, i); push!(K::Punct, i, i + l); i += l;
            }
        }
    }
    (toks, comments)
}

struct Cx<'a> { b: &'a [u8], t: Vec<Tok>, mates: Vec<usize>, encl: Vec<usize> }

impl<'a> Cx<'a> {
    fn n(&self) -> usize { self.t.len() }
    fn tx(&self, i: usize) -> &[u8] { if i < self.n() { &self.b[self.t[i].s..self.t[i].e] } else { b"" } }
    fn s(&self, i: usize) -> String { text(self.b, self.t[i].s, self.t[i].e) }
    fn p(&self, i: usize, v: &str) -> bool { i < self.n() && self.t[i].k == K::Punct && self.tx(i) == v.as_bytes() }
    fn id(&self, i: usize) -> bool { i < self.n() && self.t[i].k == K::Ident }
    fn kw(&self, i: usize, v: &str) -> bool { self.id(i) && self.tx(i) == v.as_bytes() }
    fn kw_in(&self, i: usize, set: &[&str]) -> bool { self.id(i) && set.iter().any(|k| k.as_bytes() == self.tx(i)) }
    fn st(&self, i: usize) -> bool { i < self.n() && self.t[i].k == K::Str }
    fn opener(&self, i: usize) -> bool { self.p(i, "(") || self.p(i, "[") || self.p(i, "{") }
    fn mate(&self, i: usize) -> Option<usize> { let m = *self.mates.get(i)?; if m == usize::MAX { None } else { Some(m) } }

    /// The `{` of a body after a parameter list (TS return types allowed).
    fn find_body(&self, mut k: usize) -> Option<usize> {
        let limit = k + 64;
        while k < self.n() && k < limit {
            if self.p(k, "{") { return Some(k); }
            if self.p(k, ";") || self.p(k, "=>") || self.p(k, "}") { return None; }
            if self.p(k, "(") || self.p(k, "[") { k = self.mate(k)? + 1; continue; }
            k += 1;
        }
        None
    }

    /// Scan to a `{` (class heritage clauses may hold calls).
    fn find_brace(&self, mut k: usize, limit: usize) -> Option<usize> {
        let end = k + limit;
        while k < self.n() && k < end {
            if self.p(k, "{") { return Some(k); }
            if self.p(k, ";") { return None; }
            if self.p(k, "(") || self.p(k, "[") { k = self.mate(k)? + 1; continue; }
            k += 1;
        }
        None
    }

    fn expr_end_tok(&self, i: usize) -> bool {
        match self.t[i].k {
            K::Ident | K::Num | K::Str | K::Regex | K::JsxEnd => true,
            K::Punct => self.p(i, ")") || self.p(i, "]") || self.p(i, "}"),
            K::Jsx => false,
        }
    }

    /// Last token of the statement/expression that starts at `from`.
    fn stmt_end(&self, from: usize) -> usize {
        let n = self.n();
        let mut k = from;
        while k < n {
            if self.opener(k) { match self.mate(k) { Some(m) => { k = m + 1; continue; } None => return n - 1 } }
            if self.p(k, ";") { return k; }
            if self.p(k, ")") || self.p(k, "]") || self.p(k, "}") || self.p(k, ",") { return k.saturating_sub(1).max(from.min(k)); }
            if k > from && self.t[k].nl && self.expr_end_tok(k - 1) {
                let starts = match self.t[k].k {
                    K::Ident => !self.kw_in(k, BINARY_KW),
                    K::Str | K::Num | K::Regex | K::Jsx => true,
                    _ => false,
                };
                if starts || self.kw_in(k, STMT_KW) { return k - 1; }
            }
            k += 1;
        }
        n.saturating_sub(1)
    }

    fn decl_start(&self, i: usize) -> usize {
        let mut j = i;
        while j > 0 && self.kw_in(j - 1, MODIFIERS) { j -= 1; }
        j
    }

    fn skip_angle(&self, j: usize) -> usize {
        let mut depth = 0i32;
        let mut k = j;
        while k < self.n() && k < j + 40 {
            if self.p(k, "<") { depth += 1; }
            else if self.p(k, ">") { depth -= 1; if depth <= 0 { return k + 1; } }
            else if self.p(k, ">=") || self.p(k, ";") || self.p(k, "{") { return j; }
            k += 1;
        }
        j
    }

    /// `[async] (params)[: T] =>` or `[async] x =>` at `v` → index of `=>`.
    fn arrow_at(&self, v: usize) -> Option<usize> {
        let mut a = v;
        if self.kw(a, "async") && (self.p(a + 1, "(") || (self.id(a + 1) && self.p(a + 2, "=>"))) { a += 1; }
        if self.p(a, "<") { let after = self.skip_angle(a); if after == a { return None; } a = after; }
        if self.p(a, "(") {
            let m = self.mate(a)?;
            let mut after = m + 1;
            if self.p(after, ":") {
                let mut k = after + 1;
                while k < self.n() && k < after + 30 && !self.p(k, "=>") {
                    if self.p(k, "{") || self.p(k, ";") { return None; }
                    if self.opener(k) { k = self.mate(k)? + 1; continue; }
                    k += 1;
                }
                after = k;
            }
            return if self.p(after, "=>") { Some(after) } else { None };
        }
        if self.id(a) && self.p(a + 1, "=>") { return Some(a + 1); }
        None
    }

    fn line_of_last(&self, k: usize) -> u32 {
        let t = &self.t[k];
        let mut line = t.line;
        for &c in &self.b[t.s..t.e] { if c == b'\n' { line += 1; } }
        line
    }

    fn stmt_start(&self, i: usize) -> bool {
        i == 0 || self.t[i].nl || self.p(i - 1, ";") || self.p(i - 1, "{") || self.p(i - 1, "}") || self.kw_in(i - 1, &["export", "declare"])
    }
}

pub fn analyze(b: &[u8], ts: bool, jsx: bool) -> Analysis {
    let (toks, comments) = lex(b, jsx);
    let n = toks.len();
    let is_open = |i: usize| toks[i].k == K::Punct && matches!(&b[toks[i].s..toks[i].e], b"(" | b"[" | b"{");
    let is_close = |i: usize| toks[i].k == K::Punct && matches!(&b[toks[i].s..toks[i].e], b")" | b"]" | b"}");
    let (mates, encl) = brackets(&is_open, &is_close, n);
    let cx = Cx { b, t: toks, mates, encl };

    let mut symbols: Vec<RawSymbol> = Vec::new();
    let mut imports: Vec<Import> = Vec::new();
    let mut exports: Vec<Export> = Vec::new();
    let mut decl_names: HashSet<usize> = HashSet::new();
    let mut class_bodies: HashMap<usize, ()> = HashMap::new();
    let mut skips: Vec<(usize, usize)> = Vec::new();
    let mut known: HashSet<String> = HashSet::new();

    let doc_of = |start: usize| -> String {
        let pe = if start > 0 { cx.t[start - 1].e } else { 0 };
        doc_before(b, &comments, pe, cx.t[start].s, cx.t[start].line, false)
    };
    let add = |symbols: &mut Vec<RawSymbol>, exports: &mut Vec<Export>, name: String, kind: &'static str, start: usize, end: usize, sig: String, exported: bool, default: bool| {
        if exported { exports.push(Export { name: if default { "default".into() } else { name.clone() }, local: name.clone(), line: cx.t[start].line, source: None }); }
        symbols.push(RawSymbol {
            name, kind, s: cx.t[start].s, e: cx.t[end].e, line: cx.t[start].line, end_line: cx.line_of_last(end),
            signature: sig, doc: doc_of(start), exported, impl_type: None,
        });
    };
    let mods = |start: usize, i: usize| -> (bool, bool) {
        ((start..i).any(|k| cx.kw(k, "export")), (start..i).any(|k| cx.kw(k, "default")))
    };

    let mut i = 0;
    while i < n {
        if cx.t[i].k != K::Ident { i += 1; continue; }
        let prev_dot = i > 0 && (cx.p(i - 1, ".") || cx.p(i - 1, "?."));
        let word = cx.tx(i).to_vec();

        // Class members: directly inside a class body.
        let in_class = cx.encl[i] != usize::MAX && class_bodies.contains_key(&cx.encl[i]);
        if in_class && !prev_dot && (cx.p(i - 1, "{") || cx.p(i - 1, ";") || cx.p(i - 1, "}") || cx.t[i].nl) {
            let mut j = i;
            while cx.kw_in(j, MEMBER_MODS) && !(cx.p(j + 1, "(") || cx.p(j + 1, "=") || cx.p(j + 1, ";") || cx.p(j + 1, ":")) { j += 1; }
            if cx.p(j, "*") { j += 1; }
            if cx.id(j) || cx.st(j) {
                let name = if cx.st(j) { unquote(&cx.s(j)) } else { cx.s(j) };
                let mut k = j + 1;
                if cx.p(k, "<") { k = cx.skip_angle(k); }
                if cx.p(k, "(") {
                    if let Some(close) = cx.mate(k) {
                        if let Some(body) = cx.find_body(close + 1) {
                            if let Some(end) = cx.mate(body) {
                                let sig = collapse_cap(&text(b, cx.t[i].s, cx.t[body].s), SIG_CHARS);
                                decl_names.insert(j);
                                add(&mut symbols, &mut exports, name, "method", i, end, sig, false, false);
                            }
                        }
                    }
                } else if cx.p(k, "=") || cx.p(k, ":") {
                    let mut v = k;
                    if cx.p(v, ":") { while v < n && v < k + 30 && !cx.p(v, "=") && !cx.p(v, ";") { v += 1; } }
                    if cx.p(v, "=") {
                        if let Some(arrow) = cx.arrow_at(v + 1) {
                            let end = if cx.p(arrow + 1, "{") { cx.mate(arrow + 1) } else { Some(cx.stmt_end(arrow + 1)) };
                            if let Some(end) = end {
                                let sig = collapse_cap(&text(b, cx.t[i].s, cx.t[arrow].e), SIG_CHARS);
                                decl_names.insert(j);
                                add(&mut symbols, &mut exports, name, "method", i, end, sig, false, false);
                            }
                        }
                    }
                }
            }
        }

        match &word[..] {
            b"function" if !prev_dot && !(i > 0 && cx.p(i - 1, "=")) => {
                let mut j = i + 1;
                if cx.p(j, "*") { j += 1; }
                let name_tok = if cx.id(j) { j += 1; Some(j - 1) } else { None };
                if cx.p(j, "(") {
                    if let Some(close) = cx.mate(j) {
                        if let Some(body) = cx.find_body(close + 1) {
                            let start = cx.decl_start(i);
                            let (exported, default) = mods(start, i);
                            let name = match name_tok { Some(t) => Some(cx.s(t)), None if default => Some("default".to_string()), None => None };
                            if let (Some(name), Some(end)) = (name, cx.mate(body)) {
                                if let Some(t) = name_tok { decl_names.insert(t); }
                                let sig = collapse_cap(&text(b, cx.t[start].s, cx.t[body].s), SIG_CHARS);
                                add(&mut symbols, &mut exports, name, "function", start, end, sig, exported, default);
                            }
                        }
                    }
                }
            }
            b"class" if !prev_dot && !(i > 0 && cx.p(i - 1, "=")) => {
                let mut j = i + 1;
                let name_tok = if cx.id(j) && !cx.kw(j, "extends") && !cx.kw(j, "implements") { j += 1; Some(j - 1) } else { None };
                if let Some(body) = cx.find_brace(j, 200) {
                    let start = cx.decl_start(i);
                    let (exported, default) = mods(start, i);
                    let name = match name_tok { Some(t) => Some(cx.s(t)), None if default => Some("default".to_string()), None => None };
                    if let (Some(name), Some(end)) = (name, cx.mate(body)) {
                        if let Some(t) = name_tok { decl_names.insert(t); }
                        class_bodies.insert(body, ());
                        let sig = collapse_cap(&text(b, cx.t[start].s, cx.t[body].s), SIG_CHARS);
                        add(&mut symbols, &mut exports, name, "class", start, end, sig, exported, default);
                    }
                }
            }
            b"const" | b"let" | b"var" if !prev_dot && cx.id(i + 1) => {
                let name_t = i + 1;
                let mut k = i + 2;
                if cx.p(k, ":") {
                    while k < n && k < i + 40 && !cx.p(k, "=") && !cx.p(k, ";") {
                        if cx.opener(k) { match cx.mate(k) { Some(m) => { k = m + 1; continue; } None => break } }
                        k += 1;
                    }
                }
                if cx.p(k, "=") {
                    decl_names.insert(name_t);
                    let v = k + 1;
                    let start = cx.decl_start(i);
                    let (exported, _) = mods(start, i);
                    let name = cx.s(name_t);
                    let top = cx.encl[i] == usize::MAX;
                    let mut done = false;
                    if let Some(arrow) = cx.arrow_at(v) {
                        let end = if cx.p(arrow + 1, "{") { cx.mate(arrow + 1) } else { Some(cx.stmt_end(arrow + 1)) };
                        if let Some(end) = end {
                            let sig = collapse_cap(&text(b, cx.t[start].s, cx.t[arrow].e), SIG_CHARS);
                            add(&mut symbols, &mut exports, name.clone(), "function", start, end, sig, exported, false);
                        }
                        done = true;
                    }
                    if !done {
                        let mut a = v;
                        if cx.kw(a, "async") { a += 1; }
                        if cx.kw(a, "function") {
                            let mut j = a + 1;
                            if cx.p(j, "*") { j += 1; }
                            if cx.id(j) { decl_names.insert(j); j += 1; }
                            if cx.p(j, "(") {
                                if let Some(close) = cx.mate(j) {
                                    if let Some(body) = cx.find_body(close + 1) {
                                        if let Some(end) = cx.mate(body) {
                                            let sig = collapse_cap(&text(b, cx.t[start].s, cx.t[body].s), SIG_CHARS);
                                            add(&mut symbols, &mut exports, name.clone(), "function", start, end, sig, exported, false);
                                        }
                                    }
                                }
                            }
                            done = true;
                        }
                    }
                    if !done && cx.kw(v, "class") {
                        if let Some(body) = cx.find_brace(v + 1, 200) {
                            if let Some(end) = cx.mate(body) {
                                class_bodies.insert(body, ());
                                let sig = collapse_cap(&text(b, cx.t[start].s, cx.t[body].s), SIG_CHARS);
                                add(&mut symbols, &mut exports, name.clone(), "class", start, end, sig, exported, false);
                            }
                        }
                        done = true;
                    }
                    if !done {
                        let mut a = v;
                        while cx.id(a) && cx.p(a + 1, ".") && cx.id(a + 2) { a += 2; }
                        if cx.kw_in(a, WRAPPERS) && cx.p(a + 1, "(") {
                            if let Some(end) = cx.mate(a + 1) {
                                let sig = first_line(b, cx.t[start].s, cx.t[end].e);
                                add(&mut symbols, &mut exports, name.clone(), "function", start, end, sig, exported, false);
                            }
                            done = true;
                        }
                    }
                    if !done && top && !(cx.kw(v, "require") && cx.p(v + 1, "(")) {
                        let end = cx.stmt_end(v);
                        let sig = first_line(b, cx.t[start].s, cx.t[end].e);
                        add(&mut symbols, &mut exports, name, "variable", start, end, sig, exported, false);
                    }
                }
            }
            b"interface" | b"enum" if ts && cx.id(i + 1) && cx.stmt_start(i) => {
                if let Some(body) = cx.find_brace(i + 2, 100) {
                    if let Some(end) = cx.mate(body) {
                        let start = cx.decl_start(i);
                        let (exported, _) = mods(start, i);
                        decl_names.insert(i + 1);
                        let sig = collapse_cap(&text(b, cx.t[start].s, cx.t[body].s), SIG_CHARS);
                        add(&mut symbols, &mut exports, cx.s(i + 1), "type", start, end, sig, exported, false);
                    }
                }
            }
            b"type" if ts && cx.id(i + 1) && (cx.p(i + 2, "=") || cx.p(i + 2, "<")) && cx.stmt_start(i) => {
                let start = cx.decl_start(i);
                let (exported, _) = mods(start, i);
                let end = cx.stmt_end(i + 2);
                decl_names.insert(i + 1);
                let sig = first_line(b, cx.t[start].s, cx.t[end].e);
                add(&mut symbols, &mut exports, cx.s(i + 1), "type", start, end, sig, exported, false);
            }
            b"import" if !prev_dot => {
                if cx.p(i + 1, "(") {
                    if cx.st(i + 2) && cx.p(i + 3, ")") {
                        imports.push(Import { source: unquote(&cx.s(i + 2)), kind: "dynamic", line: cx.t[i].line, names: vec![] });
                    }
                } else if !cx.p(i + 1, ".") {
                    let mut j = i + 1;
                    let mut names: Vec<(String, String)> = Vec::new();
                    if cx.kw(j, "type") && (cx.p(j + 1, "{") || (cx.id(j + 1) && !cx.kw(j + 1, "from")) || cx.p(j + 1, "*")) { j += 1; }
                    let mut source = None;
                    while j < n && j < i + 400 {
                        if cx.st(j) { source = Some(j); break; }
                        if cx.p(j, "{") {
                            let m = match cx.mate(j) { Some(m) => m, None => break };
                            let mut k = j + 1;
                            while k < m {
                                if cx.kw(k, "type") && (cx.id(k + 1) || cx.st(k + 1)) { k += 1; }
                                if !(cx.id(k) || cx.st(k)) { k += 1; continue; }
                                let imported = if cx.st(k) { unquote(&cx.s(k)) } else { cx.s(k) };
                                let local = if cx.kw(k + 1, "as") && k + 2 < m { let l = cx.s(k + 2); k += 3; l } else { k += 1; imported.clone() };
                                names.push((imported, local));
                                if cx.p(k, ",") { k += 1; }
                            }
                            j = m + 1;
                            continue;
                        }
                        if cx.p(j, "*") && cx.kw(j + 1, "as") && cx.id(j + 2) { names.push(("*".into(), cx.s(j + 2))); j += 3; continue; }
                        if cx.kw(j, "from") { j += 1; continue; }
                        if cx.id(j) { names.push(("default".into(), cx.s(j))); j += 1; continue; }
                        if cx.p(j, ",") { j += 1; continue; }
                        break;
                    }
                    if let Some(sj) = source {
                        imports.push(Import { source: unquote(&cx.s(sj)), kind: "static", line: cx.t[i].line, names });
                        skips.push((i, sj));
                    }
                }
            }
            b"export" if !prev_dot => {
                let line = cx.t[i].line;
                if cx.p(i + 1, "{") {
                    if let Some(m) = cx.mate(i + 1) {
                        let mut pairs: Vec<(String, String)> = Vec::new();
                        let mut k = i + 2;
                        while k < m {
                            if !(cx.id(k) || cx.st(k)) { k += 1; continue; }
                            let local = if cx.st(k) { unquote(&cx.s(k)) } else { cx.s(k) };
                            let name = if cx.kw(k + 1, "as") && k + 2 < m { let x = if cx.st(k + 2) { unquote(&cx.s(k + 2)) } else { cx.s(k + 2) }; k += 3; x } else { k += 1; local.clone() };
                            pairs.push((local, name));
                            if cx.p(k, ",") { k += 1; }
                        }
                        if cx.kw(m + 1, "from") && cx.st(m + 2) {
                            let source = unquote(&cx.s(m + 2));
                            for (l, nm) in &pairs { exports.push(Export { name: nm.clone(), local: l.clone(), line, source: Some(source.clone()) }); }
                            imports.push(Import { source, kind: "reexport", line, names: pairs });
                            skips.push((i, m + 2));
                        } else {
                            for (l, nm) in pairs { exports.push(Export { name: nm, local: l, line, source: None }); }
                            skips.push((i, m));
                        }
                    }
                } else if cx.p(i + 1, "*") {
                    let (ns, f) = if cx.kw(i + 2, "as") { (Some(if cx.st(i + 3) { unquote(&cx.s(i + 3)) } else { cx.s(i + 3) }), i + 4) } else { (None, i + 2) };
                    if cx.kw(f, "from") && cx.st(f + 1) {
                        let source = unquote(&cx.s(f + 1));
                        let ns_name = ns.clone().unwrap_or_else(|| "*".into());
                        exports.push(Export { name: ns_name.clone(), local: "*".into(), line, source: Some(source.clone()) });
                        imports.push(Import { source, kind: "reexport", line, names: vec![("*".into(), ns_name)] });
                        skips.push((i, f + 1));
                    }
                } else if cx.kw(i + 1, "default") {
                    let k = i + 2;
                    if cx.kw_in(k, &["function", "class", "async"]) {
                    } else if cx.id(k) && (k + 1 >= n || cx.p(k + 1, ";") || cx.t[k + 1].nl || cx.p(k + 1, "}")) {
                        exports.push(Export { name: "default".into(), local: cx.s(k), line, source: None });
                    } else {
                        exports.push(Export { name: "default".into(), local: String::new(), line, source: None });
                    }
                }
            }
            b"require" if !prev_dot && cx.p(i + 1, "(") && cx.st(i + 2) && cx.p(i + 3, ")") => {
                let mut names: Vec<(String, String)> = Vec::new();
                if i >= 3 && cx.p(i - 1, "=") && cx.id(i - 2) && cx.kw_in(i - 3, &["const", "let", "var"]) {
                    names.push(("*".into(), cx.s(i - 2)));
                } else if i >= 2 && cx.p(i - 1, "=") && cx.p(i - 2, "}") {
                    if let Some(open) = cx.mate(i - 2) {
                        let mut k = open + 1;
                        while k < i - 2 {
                            if cx.id(k) {
                                if cx.p(k + 1, ":") && cx.id(k + 2) { names.push((cx.s(k), cx.s(k + 2))); decl_names.insert(k + 2); k += 3; }
                                else { names.push((cx.s(k), cx.s(k))); decl_names.insert(k); k += 1; }
                            } else { k += 1; }
                        }
                    }
                }
                imports.push(Import { source: unquote(&cx.s(i + 2)), kind: "require", line: cx.t[i].line, names });
            }
            b"module" | b"exports" if !prev_dot => {
                let line = cx.t[i].line;
                let base = if word == b"module" { if cx.p(i + 1, ".") && cx.kw(i + 2, "exports") { Some(i + 3) } else { None } } else { Some(i + 1) };
                if let Some(k) = base {
                    let short_ident = |v: usize| cx.id(v) && (v + 1 >= n || cx.p(v + 1, ";") || cx.t[v + 1].nl);
                    if word == b"module" && cx.p(k, "=") {
                        let v = k + 1;
                        if short_ident(v) { exports.push(Export { name: "default".into(), local: cx.s(v), line, source: None }); }
                        else if cx.p(v, "{") {
                            if let Some(m) = cx.mate(v) {
                                let mut q = v + 1;
                                while q < m {
                                    if cx.id(q) && (cx.p(q + 1, ",") || q + 1 == m) { exports.push(Export { name: cx.s(q), local: cx.s(q), line, source: None }); q += 2; continue; }
                                    if cx.id(q) && cx.p(q + 1, ":") {
                                        let local = if cx.id(q + 2) && (cx.p(q + 3, ",") || q + 3 == m) { cx.s(q + 2) } else { String::new() };
                                        exports.push(Export { name: cx.s(q), local, line, source: None });
                                        let mut r = q + 2;
                                        while r < m && !cx.p(r, ",") { if cx.opener(r) { r = cx.mate(r).unwrap_or(m); } r += 1; }
                                        q = r + 1;
                                        continue;
                                    }
                                    q += 1;
                                }
                            }
                        } else { exports.push(Export { name: "default".into(), local: String::new(), line, source: None }); }
                    } else if cx.p(k, ".") && cx.id(k + 1) && cx.p(k + 2, "=") {
                        let local = if short_ident(k + 3) { cx.s(k + 3) } else { String::new() };
                        exports.push(Export { name: cx.s(k + 1), local, line, source: None });
                    }
                }
            }
            _ => {}
        }
        i += 1;
    }

    for im in &imports { for (_, l) in &im.names { if l != "*" && !l.is_empty() { known.insert(l.clone()); } } }
    for s in &symbols { if s.kind != "method" { known.insert(s.name.clone()); } }

    skips.sort();
    let mut calls: Vec<RawCall> = Vec::new();
    let mut sk = 0usize;
    for i in 0..n {
        while sk < skips.len() && skips[sk].1 < i { sk += 1; }
        if sk < skips.len() && skips[sk].0 <= i && i <= skips[sk].1 { continue; }
        let t = cx.t[i];
        if t.k == K::Jsx {
            let full = cx.s(i);
            if full.is_empty() { continue; }
            let (receiver, name) = match full.rfind('.') { Some(d) => (full[..d].to_string(), full[d + 1..].to_string()), None => (String::new(), full.clone()) };
            if receiver.is_empty() && !full.as_bytes()[0].is_ascii_uppercase() { continue; }
            calls.push(RawCall { name, receiver, kind: "jsx", pos: t.s, line: t.line });
            continue;
        }
        if t.k != K::Ident || decl_names.contains(&i) { continue; }
        let name = cx.s(i);
        let member = i > 0 && (cx.p(i - 1, ".") || cx.p(i - 1, "?."));
        if member {
            let recv = if i >= 2 && cx.id(i - 2) { cx.s(i - 2) } else { String::new() };
            if cx.p(i + 1, "(") { calls.push(RawCall { name, receiver: recv, kind: "call", pos: t.s, line: t.line }); }
            else if !recv.is_empty() && known.contains(&recv) { calls.push(RawCall { name, receiver: recv, kind: "ref", pos: t.s, line: t.line }); }
            continue;
        }
        let after_new = i > 0 && cx.kw(i - 1, "new");
        if i > 0 && cx.kw_in(i - 1, &["extends", "implements"]) {
            calls.push(RawCall { name, receiver: String::new(), kind: "ref", pos: t.s, line: t.line });
            continue;
        }
        if cx.p(i + 1, "(") {
            if SKIP_CALL.iter().any(|k| *k == name) { continue; }
            if i > 0 && (cx.p(i - 1, "{") || cx.p(i - 1, ",")) {
                if let Some(m) = cx.mate(i + 1) { if cx.p(m + 1, "{") { continue; } }
            }
            calls.push(RawCall { name, receiver: String::new(), kind: if after_new { "new" } else { "call" }, pos: t.s, line: t.line });
        } else if known.contains(&name) {
            if cx.p(i + 1, ":") && i > 0 && (cx.p(i - 1, "{") || cx.p(i - 1, ",")) { continue; }
            calls.push(RawCall { name, receiver: String::new(), kind: if after_new { "new" } else { "ref" }, pos: t.s, line: t.line });
        }
    }

    Analysis { symbols, imports, exports, calls }
}
