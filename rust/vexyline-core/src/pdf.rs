//! PDF → text, a port of src/services/documents/extract/pdf.js (keep the two
//! in step: tests/fixtures/pdf/*.out is the shared expected output).
//!
//! Reads the file natively (the bytes never cross into JavaScript), indexes
//! every "n g obj" by scanning, unpacks object streams, walks the pages and
//! interprets content streams just enough for text, decoding per font
//! (ToUnicode CMaps, simple encodings with /Differences, TeX's OT1).
//!
//! Text is built as UTF-16 code units, like the JS original, so CMap ranges
//! that step the last code unit come out identical.

use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::rc::Rc;

use crate::inflate::inflate;

pub const MAX_BYTES: usize = 60 * 1024 * 1024;

// ── Values ──────────────────────────────────────────────────────────────────

#[derive(Clone, Debug)]
pub enum V {
    Null,
    Bool(bool),
    Num(f64),
    Str(Rc<Vec<u8>>),
    Name(Rc<Vec<u8>>),
    Arr(Rc<Vec<V>>),
    Dict(Rc<Dict>),
    Ref(u32),
    Op(Rc<Vec<u8>>),
    Stream(Rc<Stream>),
}

#[derive(Debug, Default)]
pub struct Dict(Vec<(Vec<u8>, V)>);

impl Dict {
    /// The last definition of a key wins (a JS object assignment).
    pub fn get(&self, k: &[u8]) -> Option<&V> { self.0.iter().rev().find(|(x, _)| x == k).map(|(_, v)| v) }
}

#[derive(Debug)]
pub struct Stream { dict: Rc<Dict>, start: usize, end: usize }

impl V {
    fn name(&self) -> Option<&[u8]> { if let V::Name(n) = self { Some(n) } else { None } }
    fn num(&self) -> Option<f64> { if let V::Num(n) = self { Some(*n) } else { None } }
}

// ── Lexer ───────────────────────────────────────────────────────────────────

#[inline] fn is_ws(c: u8) -> bool { matches!(c, 0x00 | 0x09 | 0x0A | 0x0C | 0x0D | 0x20) }
#[inline] fn is_delim(c: u8) -> bool { matches!(c, b'(' | b')' | b'<' | b'>' | b'[' | b']' | b'{' | b'}' | b'/' | b'%') }
/// JavaScript's \s on a latin-1 character.
#[inline] fn js_space(c: u8) -> bool { matches!(c, 0x09..=0x0D | 0x20 | 0xA0) }
#[inline] fn hexv(c: u8) -> Option<u32> { (c as char).to_digit(16) }

fn is_number(t: &[u8]) -> bool {
    let t = if !t.is_empty() && (t[0] == b'+' || t[0] == b'-') { &t[1..] } else { t };
    if t.is_empty() { return false; }
    if t[0] == b'.' { return t.len() > 1 && t[1..].iter().all(u8::is_ascii_digit); }
    let mut i = 0;
    while i < t.len() && t[i].is_ascii_digit() { i += 1; }
    if i == 0 { return false; }
    if i == t.len() { return true; }
    if t[i] != b'.' { return false; }
    t[i + 1..].iter().all(u8::is_ascii_digit)
}

fn parse_f64(t: &[u8]) -> f64 {
    let s = std::str::from_utf8(t).unwrap_or("0");
    let s = s.strip_prefix('+').unwrap_or(s);
    let fixed = if s.ends_with('.') { format!("{s}0") } else if s.starts_with('.') { format!("0{s}") } else if s.starts_with("-.") { format!("-0{}", &s[1..]) } else { s.to_string() };
    fixed.parse().unwrap_or(0.0)
}

struct Lexer<'a> { s: &'a [u8], p: usize }

impl<'a> Lexer<'a> {
    fn new(s: &'a [u8], p: usize) -> Self { Lexer { s, p } }
    fn at(&self, i: usize) -> Option<u8> { self.s.get(i).copied() }

    fn skip(&mut self) {
        loop {
            match self.at(self.p) {
                Some(c) if is_ws(c) => self.p += 1,
                Some(b'%') => { while self.p < self.s.len() && self.s[self.p] != b'\n' && self.s[self.p] != b'\r' { self.p += 1; } }
                _ => return,
            }
        }
    }

    fn literal(&mut self) -> Vec<u8> {
        let s = self.s;
        let mut depth = 1;
        let mut out = Vec::new();
        self.p += 1;
        while self.p < s.len() {
            let ch = s[self.p]; self.p += 1;
            if ch == b'\\' {
                let Some(n) = self.at(self.p) else { break };
                self.p += 1;
                match n {
                    b'n' => out.push(b'\n'), b'r' => out.push(b'\r'), b't' => out.push(b'\t'),
                    b'b' => out.push(8), b'f' => out.push(12),
                    b'(' | b')' | b'\\' => out.push(n),
                    b'\r' => { if self.at(self.p) == Some(b'\n') { self.p += 1; } }
                    b'\n' => {}
                    b'0'..=b'7' => {
                        let mut v = (n - b'0') as u32; let mut k = 1;
                        while k < 3 { match self.at(self.p) { Some(d @ b'0'..=b'7') => { v = v * 8 + (d - b'0') as u32; self.p += 1; k += 1; } _ => break } }
                        out.push((v & 0xFF) as u8);
                    }
                    _ => out.push(n),
                }
            } else if ch == b'(' { depth += 1; out.push(ch); }
            else if ch == b')' { depth -= 1; if depth == 0 { break; } out.push(ch); }
            else { out.push(ch); }
        }
        out
    }

    fn hex(&mut self) -> Vec<u8> {
        self.p += 1;
        let mut digits = Vec::new();
        while self.p < self.s.len() && self.s[self.p] != b'>' {
            if let Some(v) = hexv(self.s[self.p]) { digits.push(v as u8); }
            self.p += 1;
        }
        self.p += 1;
        if digits.len() % 2 == 1 { digits.push(0); }
        digits.chunks(2).map(|d| d[0] * 16 + d[1]).collect()
    }

    fn name(&mut self) -> V {
        self.p += 1;
        let mut out = Vec::new();
        while self.p < self.s.len() {
            let c = self.s[self.p];
            if is_ws(c) || is_delim(c) { break; }
            if c == b'#' {
                if let (Some(a), Some(b)) = (self.at(self.p + 1).and_then(hexv), self.at(self.p + 2).and_then(hexv)) {
                    out.push((a * 16 + b) as u8); self.p += 3; continue;
                }
            }
            out.push(c); self.p += 1;
        }
        V::Name(Rc::new(out))
    }

    fn token(&mut self) -> &'a [u8] {
        let start = self.p;
        while self.p < self.s.len() { let c = self.s[self.p]; if is_ws(c) || is_delim(c) { break; } self.p += 1; }
        if self.p == start { self.p += 1; }
        &self.s[start..self.p.min(self.s.len())]
    }

    fn value(&mut self) -> Option<V> {
        self.skip();
        let c = self.at(self.p)?;
        match c {
            b'/' => return Some(self.name()),
            b'(' => return Some(V::Str(Rc::new(self.literal()))),
            b'<' => {
                if self.at(self.p + 1) == Some(b'<') { self.p += 2; return Some(V::Dict(Rc::new(self.dict()))); }
                return Some(V::Str(Rc::new(self.hex())));
            }
            b'[' => { self.p += 1; return Some(V::Arr(Rc::new(self.array()))); }
            b']' => { self.p += 1; return Some(V::Op(Rc::new(b"]".to_vec()))); }
            b'>' => { self.p += if self.at(self.p + 1) == Some(b'>') { 2 } else { 1 }; return Some(V::Op(Rc::new(b">>".to_vec()))); }
            _ => {}
        }
        let t = self.token();
        if is_number(t) {
            if t.iter().all(u8::is_ascii_digit) {
                let save = self.p;
                self.skip();
                let t2 = self.token();
                if !t2.is_empty() && t2.iter().all(u8::is_ascii_digit) {
                    self.skip();
                    if self.at(self.p) == Some(b'R') && self.at(self.p + 1).map_or(true, |n| is_ws(n) || is_delim(n)) {
                        self.p += 1;
                        let n = std::str::from_utf8(t).ok().and_then(|x| x.parse::<u64>().ok()).unwrap_or(u64::MAX).min(u32::MAX as u64) as u32;
                        return Some(V::Ref(n));
                    }
                }
                self.p = save;
            }
            return Some(V::Num(parse_f64(t)));
        }
        Some(match t {
            b"true" => V::Bool(true),
            b"false" => V::Bool(false),
            b"null" => V::Null,
            _ => V::Op(Rc::new(t.to_vec())),
        })
    }

    fn array(&mut self) -> Vec<V> {
        let mut out = Vec::new();
        for _ in 0..1_000_000 {
            self.skip();
            if self.p >= self.s.len() { break; }
            if self.s[self.p] == b']' { self.p += 1; break; }
            match self.value() {
                Some(V::Op(o)) if o.as_slice() == b"]" => break,
                Some(v) => out.push(v),
                None => break,
            }
        }
        out
    }

    fn dict(&mut self) -> Dict {
        let mut out = Vec::new();
        for _ in 0..100_000 {
            self.skip();
            if self.p >= self.s.len() { break; }
            if self.s[self.p..].starts_with(b">>") { self.p += 2; break; }
            match self.value() {
                Some(V::Name(k)) => { if let Some(v) = self.value() { out.push((k.as_ref().clone(), v)); } }
                Some(V::Op(o)) if o.as_slice() == b">>" => break,
                _ => continue,
            }
        }
        Dict(out)
    }
}

// ── Streams ─────────────────────────────────────────────────────────────────

fn unpredict(data: Vec<u8>, parms: Option<&Dict>) -> Vec<u8> {
    let get = |k: &[u8], d: f64| -> f64 { parms.and_then(|p| p.get(k)).and_then(V::num).filter(|v| *v != 0.0).unwrap_or(d) };
    let predictor = get(b"Predictor", 1.0);
    if predictor < 10.0 { return data; }
    let colors = get(b"Colors", 1.0); let bpc = get(b"BitsPerComponent", 8.0); let columns = get(b"Columns", 1.0);
    let bpp = ((colors * bpc) / 8.0).ceil().max(1.0) as usize;
    let row_len = ((colors * bpc * columns) / 8.0).ceil() as usize;
    if row_len == 0 { return Vec::new(); }
    let rows = data.len() / (row_len + 1);
    let mut out = vec![0u8; rows * row_len];
    let mut prev = vec![0u8; row_len];
    for r in 0..rows {
        let kind = data[r * (row_len + 1)];
        let line = &data[r * (row_len + 1) + 1..(r + 1) * (row_len + 1)];
        let base = r * row_len;
        for i in 0..row_len {
            let a = if i >= bpp { out[base + i - bpp] as i32 } else { 0 };
            let b = prev[i] as i32;
            let c = if i >= bpp { prev[i - bpp] as i32 } else { 0 };
            let mut v = line[i] as i32;
            match kind {
                1 => v += a,
                2 => v += b,
                3 => v += (a + b) >> 1,
                4 => {
                    let p = a + b - c;
                    let (pa, pb, pc) = ((p - a).abs(), (p - b).abs(), (p - c).abs());
                    v += if pa <= pb && pa <= pc { a } else if pb <= pc { b } else { c };
                }
                _ => {}
            }
            out[base + i] = (v & 0xFF) as u8;
        }
        prev.copy_from_slice(&out[base..base + row_len]);
    }
    out
}

fn ascii_hex(bytes: &[u8]) -> Vec<u8> {
    let s: Vec<u8> = bytes.iter().copied().filter(|c| c.is_ascii_hexdigit() || *c == b'>').collect();
    let hex = match s.iter().position(|c| *c == b'>') { Some(e) => &s[..e], None => &s[..] };
    hex.chunks(2).map(|p| (hexv(p[0]).unwrap() * 16 + p.get(1).and_then(|c| hexv(*c)).unwrap_or(0)) as u8).collect()
}

fn ascii85(bytes: &[u8]) -> Vec<u8> {
    let mut s: Vec<u8> = bytes.iter().copied().filter(|c| !js_space(*c)).collect();
    if s.starts_with(b"<~") { s.drain(..2); }
    if let Some(e) = s.windows(2).position(|w| w == b"~>") { s.truncate(e); }
    let mut out = Vec::new();
    let mut group: Vec<i64> = Vec::new();
    for &ch in &s {
        if ch == b'z' && group.is_empty() { out.extend_from_slice(&[0, 0, 0, 0]); continue; }
        group.push(ch as i64 - 33);
        if group.len() == 5 {
            let n = group.iter().fold(0i64, |n, d| n * 85 + d) as u32;
            out.extend_from_slice(&n.to_be_bytes());
            group.clear();
        }
    }
    if !group.is_empty() {
        let len = group.len();
        while group.len() < 5 { group.push(84); }
        let n = group.iter().fold(0i64, |n, d| n * 85 + d) as u32;
        out.extend_from_slice(&n.to_be_bytes()[..len - 1]);
    }
    out
}

// ── Fonts ───────────────────────────────────────────────────────────────────

fn win_ansi(code: u32) -> u16 {
    match code {
        0x80 => 0x20AC, 0x82 => 0x201A, 0x83 => 0x0192, 0x84 => 0x201E, 0x85 => 0x2026, 0x86 => 0x2020, 0x87 => 0x2021,
        0x88 => 0x02C6, 0x89 => 0x2030, 0x8A => 0x0160, 0x8B => 0x2039, 0x8C => 0x0152, 0x8E => 0x017D, 0x91 => 0x2018,
        0x92 => 0x2019, 0x93 => 0x201C, 0x94 => 0x201D, 0x95 => 0x2022, 0x96 => 0x2013, 0x97 => 0x2014, 0x98 => 0x02DC,
        0x99 => 0x2122, 0x9A => 0x0161, 0x9B => 0x203A, 0x9C => 0x0153, 0x9E => 0x017E, 0x9F => 0x0178,
        c => c as u16,
    }
}

fn u16s(s: &str) -> Vec<u16> { s.encode_utf16().collect() }

fn ot1(code: u32) -> Vec<u16> {
    let s = match code {
        11 => "ff", 12 => "fi", 13 => "fl", 14 => "ffi", 15 => "ffl", 16 => "\u{0131}", 25 => "\u{00DF}", 26 => "\u{00E6}",
        27 => "\u{0153}", 28 => "\u{00F8}", 29 => "\u{00C6}", 30 => "\u{0152}", 31 => "\u{00D8}", 34 => "\u{201D}",
        60 => "\u{00A1}", 62 => "\u{00BF}", 92 => "\u{201C}", 123 => "\u{2013}", 124 => "\u{2014}", 125 => "\u{02DD}", 126 => "~",
        c if (32..127).contains(&c) => return vec![c as u16],
        _ => "",
    };
    u16s(s)
}

const GLYPHS: &[(&str, &str)] = &[
    ("space", " "), ("exclam", "!"), ("quotedbl", "\""), ("numbersign", "#"), ("dollar", "$"), ("percent", "%"), ("ampersand", "&"),
    ("quotesingle", "'"), ("quoteright", "\u{2019}"), ("quoteleft", "\u{2018}"), ("parenleft", "("), ("parenright", ")"),
    ("asterisk", "*"), ("plus", "+"), ("comma", ","), ("hyphen", "-"), ("minus", "\u{2212}"), ("period", "."), ("slash", "/"),
    ("zero", "0"), ("one", "1"), ("two", "2"), ("three", "3"), ("four", "4"), ("five", "5"), ("six", "6"), ("seven", "7"), ("eight", "8"), ("nine", "9"),
    ("colon", ":"), ("semicolon", ";"), ("less", "<"), ("equal", "="), ("greater", ">"), ("question", "?"), ("at", "@"),
    ("bracketleft", "["), ("backslash", "\\"), ("bracketright", "]"), ("asciicircum", "^"), ("underscore", "_"), ("grave", "`"),
    ("braceleft", "{"), ("bar", "|"), ("braceright", "}"), ("asciitilde", "~"), ("endash", "\u{2013}"), ("emdash", "\u{2014}"),
    ("quotedblleft", "\u{201C}"), ("quotedblright", "\u{201D}"), ("quotesinglbase", "\u{201A}"), ("quotedblbase", "\u{201E}"),
    ("bullet", "\u{2022}"), ("ellipsis", "\u{2026}"), ("dagger", "\u{2020}"), ("daggerdbl", "\u{2021}"), ("section", "\u{00A7}"),
    ("paragraph", "\u{00B6}"), ("copyright", "\u{00A9}"), ("registered", "\u{00AE}"), ("trademark", "\u{2122}"), ("degree", "\u{00B0}"),
    ("fi", "fi"), ("fl", "fl"), ("ff", "ff"), ("ffi", "ffi"), ("ffl", "ffl"), ("dotlessi", "\u{0131}"), ("germandbls", "\u{00DF}"),
    ("ae", "\u{00E6}"), ("AE", "\u{00C6}"), ("oe", "\u{0153}"), ("OE", "\u{0152}"), ("oslash", "\u{00F8}"), ("Oslash", "\u{00D8}"),
    ("lslash", "\u{0142}"), ("Lslash", "\u{0141}"), ("exclamdown", "\u{00A1}"), ("questiondown", "\u{00BF}"),
    ("guillemotleft", "\u{00AB}"), ("guillemotright", "\u{00BB}"), ("multiply", "\u{00D7}"), ("divide", "\u{00F7}"),
    ("Euro", "\u{20AC}"), ("sterling", "\u{00A3}"), ("yen", "\u{00A5}"), ("cent", "\u{00A2}"), ("nbspace", " "), ("periodcentered", "\u{00B7}"),
];
const MARKS: &[(&str, char)] = &[
    ("acute", '\u{0301}'), ("grave", '\u{0300}'), ("circumflex", '\u{0302}'), ("dieresis", '\u{0308}'), ("tilde", '\u{0303}'),
    ("cedilla", '\u{0327}'), ("ring", '\u{030A}'), ("caron", '\u{030C}'), ("macron", '\u{0304}'), ("ogonek", '\u{0328}'),
    ("dotaccent", '\u{0307}'), ("breve", '\u{0306}'), ("hungarumlaut", '\u{030B}'),
];
include!("pdf_accents.rs");

/// An Adobe glyph name → its text (empty when unknown).
pub fn glyph_to_unicode(name: &str) -> Vec<u16> {
    if name.is_empty() { return Vec::new(); }
    if let Some((_, v)) = GLYPHS.iter().find(|(k, _)| *k == name) { return u16s(v); }
    let b = name.as_bytes();
    if b.len() == 1 && b[0].is_ascii_alphabetic() { return vec![b[0] as u16]; }
    if b.len() >= 7 && name.starts_with("uni") && (b.len() - 3) % 4 == 0 && b[3..].iter().all(u8::is_ascii_hexdigit) {
        return b[3..].chunks(4).map(|c| u16::from_str_radix(std::str::from_utf8(c).unwrap(), 16).unwrap()).collect();
    }
    if b.len() >= 5 && b.len() <= 7 && b[0] == b'u' && b[1..].iter().all(u8::is_ascii_hexdigit) {
        let cp = u32::from_str_radix(&name[1..], 16).unwrap_or(0);
        return char::from_u32(cp).map(|c| { let mut buf = [0u16; 2]; c.encode_utf16(&mut buf).to_vec() }).unwrap_or_default();
    }
    if b.len() > 1 && b[0].is_ascii_alphabetic() {
        if let Some((_, m)) = MARKS.iter().find(|(k, _)| *k == &name[1..]) {
            if let Some((_, c)) = ACCENTED.iter().find(|(k, _)| *k == name) { let mut buf = [0u16; 2]; return c.encode_utf16(&mut buf).to_vec(); }
            let mut out = vec![b[0] as u16];
            let mut buf = [0u16; 2];
            out.extend_from_slice(m.encode_utf16(&mut buf));
            return out;
        }
    }
    let base = name.split('.').next().unwrap_or("");
    if base != name { return glyph_to_unicode(base); }
    Vec::new()
}

fn utf16be(b: &[u8]) -> Vec<u16> {
    let mut out: Vec<u16> = b.chunks_exact(2).map(|p| (p[0] as u16) << 8 | p[1] as u16).collect();
    if b.len() % 2 == 1 { out.push(b[b.len() - 1] as u16); }
    out
}

/// `<hex>` groups (whitespace inside allowed) in order, as hex digit strings.
fn hexes(s: &[u8]) -> Vec<Vec<u8>> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < s.len() {
        if s[i] == b'<' {
            let mut j = i + 1;
            let mut h = Vec::new();
            while j < s.len() && (s[j].is_ascii_hexdigit() || js_space(s[j])) { if s[j].is_ascii_hexdigit() { h.push(s[j]); } j += 1; }
            if j < s.len() && s[j] == b'>' { out.push(h); i = j + 1; continue; }
        }
        i += 1;
    }
    out
}

fn hex_code(h: &[u8]) -> u64 { h.iter().fold(0u64, |n, c| n.saturating_mul(16).saturating_add(hexv(*c).unwrap_or(0) as u64)) }
fn hex_dst(h: &[u8]) -> Vec<u16> {
    let bytes: Vec<u8> = h.chunks(2).map(|p| p.iter().fold(0u32, |n, c| n * 16 + hexv(*c).unwrap_or(0)) as u8).collect();
    utf16be(&bytes)
}

fn blocks<'a>(text: &'a [u8], begin: &[u8], end: &[u8]) -> Vec<&'a [u8]> {
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(b) = find(text, begin, i) {
        let from = b + begin.len();
        match find(text, end, from) { Some(e) => { out.push(&text[from..e]); i = e + end.len(); } None => break }
    }
    out
}

pub fn find(h: &[u8], n: &[u8], from: usize) -> Option<usize> {
    if n.is_empty() || from >= h.len() || h.len() - from < n.len() { return None; }
    let first = n[0];
    let last = h.len() - n.len();
    let mut i = from;
    while i <= last {
        match h[i..=last].iter().position(|c| *c == first) {
            Some(k) => { i += k; if &h[i..i + n.len()] == n { return Some(i); } i += 1; }
            None => return None,
        }
    }
    None
}

pub struct CMap { map: HashMap<u64, Vec<u16>>, bytes: usize }

/// ToUnicode CMap → codes and their text, and the code width in bytes.
pub fn parse_cmap(text: &[u8]) -> CMap {
    let mut map = HashMap::new();
    let mut bytes = 0usize;
    let half = |n: usize| (n + 1) / 2;
    for b in blocks(text, b"begincodespacerange", b"endcodespacerange") {
        if let Some(h) = hexes(b).first() { bytes = bytes.max(half(h.len())); }
    }
    for b in blocks(text, b"beginbfchar", b"endbfchar") {
        let h = hexes(b);
        let mut i = 0;
        while i + 1 < h.len() { map.insert(hex_code(&h[i]), hex_dst(&h[i + 1])); bytes = bytes.max(half(h[i].len())); i += 2; }
    }
    for body in blocks(text, b"beginbfrange", b"endbfrange") {
        let mut i = 0;
        while i < body.len() {
            match bfrange_at(body, i) {
                Some((lo_h, hi_h, dst, next)) => {
                    let lo = hex_code(lo_h); let hi = hex_code(hi_h);
                    bytes = bytes.max(half(lo_h.len()));
                    if hi.saturating_sub(lo) <= 65535 && hi >= lo {
                        match dst {
                            Dst::List(list) => { for (k, c) in (lo..=hi).enumerate() { if k >= list.len() { break; } map.insert(c, hex_dst(&list[k])); } }
                            Dst::Start(start) => {
                                let base = hex_dst(start);
                                if let Some((&last, head)) = base.split_last() {
                                    for c in lo..=hi { let mut v = head.to_vec(); v.push(last.wrapping_add((c - lo) as u16)); map.insert(c, v); }
                                }
                            }
                        }
                    }
                    i = next;
                }
                None => i += 1,
            }
        }
    }
    CMap { map, bytes: if bytes == 0 { 1 } else { bytes } }
}

enum Dst<'a> { Start(&'a [u8]), List(Vec<Vec<u8>>) }

/// `<lo>\s*<hi>\s*(<dst>|[…])` at i (the JS regex, one match).
fn bfrange_at(s: &[u8], i: usize) -> Option<(&[u8], &[u8], Dst<'_>, usize)> {
    let hexgroup = |p: usize| -> Option<(&[u8], usize)> {
        if s.get(p) != Some(&b'<') { return None; }
        let mut j = p + 1;
        while j < s.len() && s[j].is_ascii_hexdigit() { j += 1; }
        if j == p + 1 || s.get(j) != Some(&b'>') { return None; }
        Some((&s[p + 1..j], j + 1))
    };
    let ws = |mut p: usize| { while p < s.len() && js_space(s[p]) { p += 1; } p };
    let (lo, p) = hexgroup(i)?;
    let (hi, p) = hexgroup(ws(p))?;
    let p = ws(p);
    if let Some((d, n)) = hexgroup(p) { return Some((lo, hi, Dst::Start(d), n)); }
    if s.get(p) == Some(&b'[') {
        let e = s[p..].iter().position(|c| *c == b']')? + p;
        return Some((lo, hi, Dst::List(hexes(&s[p..=e])), e + 1));
    }
    None
}

struct Font { cmap: Option<CMap>, diffs: Option<HashMap<i64, Vec<u16>>>, mac: bool, composite: bool, width: usize }

// ── Document ────────────────────────────────────────────────────────────────

struct ObjRec { pos: usize, inline: Option<V> }

struct Doc<'a> {
    src: &'a [u8],
    objs: HashMap<u32, ObjRec>,
    order: Vec<u32>,
    cache: RefCell<HashMap<u32, V>>,
    fonts: RefCell<HashMap<u32, Rc<Font>>>,
    undecodable: Cell<u64>,
}

pub struct Extracted { pub pages: Vec<String>, pub letters: u64, pub undecodable: u64 }

#[derive(Debug, PartialEq)]
pub enum PdfError { TooLarge, NotAPdf, Encrypted }

impl PdfError {
    pub fn code(&self) -> &'static str { match self { PdfError::TooLarge => "too_large", PdfError::NotAPdf => "not_a_pdf", PdfError::Encrypted => "encrypted" } }
}

impl<'a> Doc<'a> {
    fn load(&self, num: u32, stack: &mut Vec<u32>) -> V {
        if let Some(v) = self.cache.borrow().get(&num) { return v.clone(); }
        let Some(o) = self.objs.get(&num) else { return V::Null };
        if let Some(v) = &o.inline { self.cache.borrow_mut().insert(num, v.clone()); return v.clone(); }
        let src = self.src;
        let mut lx = Lexer::new(src, o.pos);
        let value = lx.value().unwrap_or(V::Null);
        lx.skip();
        let mut result = value.clone();
        if let V::Dict(d) = &value {
            if src[lx.p.min(src.len())..].starts_with(b"stream") {
                let mut start = lx.p + 6;
                if src.get(start) == Some(&b'\r') { start += 1; }
                if src.get(start) == Some(&b'\n') { start += 1; }
                let mut len = d.get(b"Length").cloned().unwrap_or(V::Null);
                if let V::Ref(n) = len { if !stack.contains(&n) { stack.push(n); len = self.load(n, stack); } }
                let mut end: Option<usize> = len.num().filter(|l| *l >= 0.0).map(|l| start + l as usize);
                let ok = end.map_or(false, |e| {
                    let w = &src[e.min(src.len())..(e + 20).min(src.len())];
                    let k = w.iter().position(|c| !js_space(*c)).unwrap_or(w.len());
                    w[k..].starts_with(b"endstream")
                });
                if !ok {
                    let mut e = find(src, b"endstream", start).unwrap_or(src.len());
                    while e > start && (src[e - 1] == b'\n' || src[e - 1] == b'\r') { e -= 1; }
                    end = Some(e);
                }
                let end = end.unwrap().min(src.len());
                result = V::Stream(Rc::new(Stream { dict: d.clone(), start: start.min(end), end }));
            }
        }
        self.cache.borrow_mut().insert(num, result.clone());
        result
    }

    fn resolve(&self, v: &V) -> V {
        let mut cur = v.clone();
        for _ in 0..16 { if let V::Ref(n) = cur { cur = self.load(n, &mut Vec::new()); } else { break; } }
        cur
    }

    fn dict_of(&self, v: &V) -> Option<Rc<Dict>> {
        match self.resolve(v) { V::Dict(d) => Some(d), V::Stream(s) => Some(s.dict.clone()), _ => None }
    }

    fn rget(&self, d: &Dict, k: &[u8]) -> V { d.get(k).map(|v| self.resolve(v)).unwrap_or(V::Null) }

    fn decode(&self, s: &Stream) -> Option<Vec<u8>> {
        let mut data = self.src[s.start..s.end].to_vec();
        let filters = match self.rget(&s.dict, b"Filter") { V::Arr(a) => a.as_ref().clone(), V::Null => vec![], f => vec![f] };
        let parms = match self.rget(&s.dict, b"DecodeParms") { V::Arr(a) => a.as_ref().clone(), p => vec![p] };
        for (i, f) in filters.iter().enumerate() {
            let f = self.resolve(f);
            let p = parms.get(i).and_then(|p| self.dict_of(p));
            data = match f.name() {
                Some(b"FlateDecode") | Some(b"Fl") => unpredict(inflate(&data)?, p.as_deref()),
                Some(b"ASCIIHexDecode") | Some(b"AHx") => ascii_hex(&data),
                Some(b"ASCII85Decode") | Some(b"A85") => ascii85(&data),
                _ => return None,
            };
        }
        Some(data)
    }

    fn font_for(&self, font_ref: &V) -> Rc<Font> {
        let key = if let V::Ref(n) = font_ref { Some(*n) } else { None };
        if let Some(k) = key { if let Some(f) = self.fonts.borrow().get(&k) { return f.clone(); } }
        let f = self.dict_of(font_ref).unwrap_or_default();
        let composite = self.rget(&f, b"Subtype").name() == Some(b"Type0");
        let cmap = match self.rget(&f, b"ToUnicode") { V::Stream(s) => self.decode(&s).map(|d| parse_cmap(&d)), _ => None };
        let mut diffs = None;
        let mut base: Vec<u8> = b"WinAnsiEncoding".to_vec();
        match self.rget(&f, b"Encoding") {
            V::Name(n) => base = n.as_ref().clone(),
            V::Dict(enc) => {
                if let Some(b) = self.rget(&enc, b"BaseEncoding").name() { base = b.to_vec(); }
                if let V::Arr(d) = self.rget(&enc, b"Differences") {
                    let mut m = HashMap::new();
                    let mut code: i64 = 0;
                    for x in d.iter() {
                        match self.resolve(x) {
                            V::Num(n) => code = n as i64,
                            V::Name(n) => {
                                let name = String::from_utf8_lossy(&n).into_owned();
                                let u = glyph_to_unicode(&name);
                                let ot = name.len() > 1 && name.starts_with('a') && name[1..].bytes().all(|c| c.is_ascii_digit());
                                m.insert(code, if !u.is_empty() { u } else if ot { ot1(code as u32) } else { Vec::new() });
                                code += 1;
                            }
                            _ => {}
                        }
                    }
                    diffs = Some(m);
                }
            }
            _ => {}
        }
        // A SIMPLE font's codes are one byte, whatever its ToUnicode map's code
        // range says (some writers declare <0000> <FFFF> there): reading them in
        // pairs turned Spanish text into CJK characters.
        let width = if composite { cmap.as_ref().map(|c| c.bytes).unwrap_or(2) } else { 1 };
        let font = Rc::new(Font { cmap, diffs, mac: base == b"MacRomanEncoding", composite, width });
        if let Some(k) = key { self.fonts.borrow_mut().insert(k, font.clone()); }
        font
    }

    fn show(&self, font: &Font, s: &[u8], out: &mut Vec<u16>) {
        let mut i = 0;
        while i < s.len() {
            let mut code: u64 = 0;
            for j in 0..font.width { code = (code << 8) | *s.get(i + j).unwrap_or(&0) as u64; }
            i += font.width;
            if let Some(t) = font.cmap.as_ref().and_then(|c| c.map.get(&code)) { out.extend_from_slice(t); continue; }
            if let Some(t) = font.diffs.as_ref().and_then(|d| d.get(&(code as i64))) { out.extend_from_slice(t); continue; }
            if font.composite { self.undecodable.set(self.undecodable.get() + 1); continue; }
            if font.mac && code > 127 { continue; }
            if code > 0xFF { self.undecodable.set(self.undecodable.get() + 1); continue; }
            out.push(win_ansi(code as u32));
        }
    }

    fn run_content(&self, data: &[u8], resources: &V, lines: &mut Vec<Vec<u16>>, depth: u32) {
        let res = self.dict_of(resources).unwrap_or_default();
        let fonts = res.get(b"Font").and_then(|v| self.dict_of(v)).unwrap_or_default();
        let xobjects = res.get(b"XObject").and_then(|v| self.dict_of(v)).unwrap_or_default();
        let mut lx = Lexer::new(data, 0);
        let mut stack: Vec<V> = Vec::new();
        let mut font: Option<Rc<Font>> = None;
        let (mut size, mut scale, mut leading) = (10.0f64, 1.0f64, 0.0f64);
        let (mut tx, mut ty) = (0.0f64, 0.0f64);
        let (mut last_y, mut last_x): (Option<f64>, Option<f64>) = (None, None);
        let mut cur: Vec<u16> = Vec::new();

        for _ in 0..5_000_000 {
            lx.skip();
            if lx.p >= data.len() { break; }
            let Some(v) = lx.value() else { break };
            let op = match v { V::Op(o) => o, other => { stack.push(other); continue; } };
            let n = |i: usize| -> f64 { if stack.len() >= i { stack[stack.len() - i].num().unwrap_or(0.0) } else { 0.0 } };
            let eff = |size: f64, scale: f64| (size * scale).max(1.0);
            macro_rules! place { ($x:expr, $y:expr) => {{
                let (x, y) = ($x, $y);
                match last_y {
                    None => {}
                    Some(ly) => {
                        let e = eff(size, scale);
                        let dy = (ly - y).abs();
                        if dy > e * 0.35 { lines.push(std::mem::take(&mut cur)); if dy > e * 1.9 { lines.push(Vec::new()); } }
                        else if x > last_x.unwrap_or(x) + e * 0.15 && !cur.is_empty() && cur.last() != Some(&32) { cur.push(32); }
                    }
                }
                last_y = Some(y); last_x = Some(x);
            }}; }
            match op.as_slice() {
                b"BT" => { tx = 0.0; ty = 0.0; scale = 1.0; }
                b"Tf" => {
                    let s = n(1).abs(); if s != 0.0 { size = s; }
                    font = match stack.len().checked_sub(2).map(|i| &stack[i]) {
                        Some(V::Name(nm)) => fonts.get(nm.as_slice()).filter(|f| !matches!(f, V::Null | V::Bool(false)) && f.num() != Some(0.0)).map(|f| self.font_for(f)),
                        _ => None,
                    };
                }
                b"TL" => leading = n(1),
                b"Td" => { tx += n(2) * scale; ty += n(1) * scale; place!(tx, ty); }
                b"TD" => { leading = -n(1); tx += n(2) * scale; ty += n(1) * scale; place!(tx, ty); }
                b"Tm" => {
                    let a = n(3).abs(); let b = n(6).abs();
                    scale = if a != 0.0 { a } else if b != 0.0 { b } else { 1.0 };
                    tx = n(2); ty = n(1);
                    place!(tx, ty);
                }
                b"T*" => { ty -= if leading != 0.0 { leading } else { eff(size, scale) * 1.2 }; place!(tx, ty); }
                b"Tj" => { if let (Some(f), Some(V::Str(s))) = (&font, stack.last()) { self.show(f, s, &mut cur); } }
                b"'" | b"\"" => {
                    ty -= if leading != 0.0 { leading } else { eff(size, scale) * 1.2 };
                    place!(tx, ty);
                    if let (Some(f), Some(V::Str(s))) = (&font, stack.last()) { self.show(f, s, &mut cur); }
                }
                b"TJ" => {
                    if let Some(V::Arr(arr)) = stack.last() {
                        for x in arr.iter() {
                            match x {
                                V::Str(s) => { if let Some(f) = &font { self.show(f, s, &mut cur); } }
                                V::Num(k) if *k < -180.0 && !cur.is_empty() && cur.last() != Some(&32) => cur.push(32),
                                _ => {}
                            }
                        }
                    }
                }
                b"Do" => {
                    if let Some(V::Name(nm)) = stack.last() {
                        if let Some(V::Stream(xo)) = xobjects.get(nm.as_slice()).map(|x| self.resolve(x)) {
                            if self.rget(&xo.dict, b"Subtype").name() == Some(b"Form") && depth < 4 {
                                if let Some(d) = self.decode(&xo) {
                                    if !cur.is_empty() { lines.push(std::mem::take(&mut cur)); }
                                    let r = xo.dict.get(b"Resources").filter(|v| !matches!(v, V::Null)).cloned().unwrap_or_else(|| resources.clone());
                                    self.run_content(&d, &r, lines, depth + 1);
                                }
                            }
                        }
                    }
                }
                b"BI" => {
                    let from = find(data, b"ID", lx.p).unwrap_or(0);
                    lx.p = find(data, b"EI", from).map_or(data.len(), |e| e + 2);
                }
                _ => {}
            }
            stack.clear();
        }
        if !cur.is_empty() { lines.push(cur); }
    }
}

/// JavaScript's String.prototype.trim whitespace.
fn js_ws(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\u{0B}' | '\u{0C}' | '\r' | ' ' | '\u{A0}' | '\u{1680}' | '\u{2000}'..='\u{200A}' | '\u{2028}' | '\u{2029}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}')
}
fn js_trim(s: &str) -> &str { s.trim_matches(js_ws) }

fn clean_line(l: &[u16]) -> String {
    let s = String::from_utf16_lossy(l);
    let mut out = String::with_capacity(s.len());
    let mut in_space = false;
    for c in s.chars() {
        if matches!(c, '\u{0}'..='\u{8}' | '\u{B}'..='\u{1F}') { continue; }
        if matches!(c, ' ' | '\t' | '\u{A0}') { if !in_space { out.push(' '); in_space = true; } continue; }
        in_space = false;
        out.push(c);
    }
    js_trim(&out).to_string()
}

fn collapse_blank_lines(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut nl = 0;
    for c in s.chars() {
        if c == '\n' { nl += 1; if nl <= 2 { out.push(c); } } else { nl = 0; out.push(c); }
    }
    out
}

fn is_letter(c: char) -> bool {
    matches!(c, 'A'..='Z' | 'a'..='z' | '0'..='9' | '\u{C0}'..='\u{24F}' | '\u{370}'..='\u{3FF}' | '\u{400}'..='\u{4FF}' | '\u{590}'..='\u{6FF}' | '\u{900}'..='\u{97F}' | '\u{3040}'..='\u{30FF}' | '\u{4E00}'..='\u{9FFF}' | '\u{AC00}'..='\u{D7AF}')
}

fn has_encrypt(s: &[u8]) -> bool {
    let mut i = 0;
    while let Some(k) = find(s, b"/Encrypt", i) {
        i = k + 1;
        let mut p = k + 8;
        let ws = |p: &mut usize| { let st = *p; while *p < s.len() && js_space(s[*p]) { *p += 1; } *p > st };
        if !ws(&mut p) { continue; }
        if s[p..].starts_with(b"<<") { return true; }
        let digits = |p: &mut usize| { let st = *p; while *p < s.len() && s[*p].is_ascii_digit() { *p += 1; } *p > st };
        if digits(&mut p) && ws(&mut p) && digits(&mut p) && ws(&mut p) && s.get(p) == Some(&b'R') { return true; }
    }
    false
}

/// The last `/Root n g R` in s.
fn root_ref(s: &[u8]) -> Option<u32> {
    let mut i = 0;
    let mut last = None;
    while let Some(k) = find(s, b"/Root", i) {
        i = k + 1;
        let mut p = k + 5;
        let ws = |p: &mut usize| { let st = *p; while *p < s.len() && js_space(s[*p]) { *p += 1; } *p > st };
        let digits = |p: &mut usize| { let st = *p; while *p < s.len() && s[*p].is_ascii_digit() { *p += 1; } (*p > st).then(|| &s[st..*p]) };
        if !ws(&mut p) { continue; }
        let Some(num) = digits(&mut p) else { continue };
        if ws(&mut p) && digits(&mut p).is_some() && ws(&mut p) && s.get(p) == Some(&b'R') {
            last = std::str::from_utf8(num).ok().and_then(|x| x.parse::<u64>().ok()).map(|n| n.min(u32::MAX as u64) as u32);
        }
    }
    last
}

/// Every "n g obj" (the JS regex /(\d+)\s+(\d+)\s+obj\b/g) → (num, offset after "obj").
fn scan_objects(src: &[u8]) -> Vec<(u32, usize)> {
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(k) = find(src, b"obj", i) {
        i = k + 3;
        if src.get(k + 3).map_or(false, |c| c.is_ascii_alphanumeric() || *c == b'_') { continue; }
        let mut p = k;
        let back_ws = |p: &mut usize| { let st = *p; while *p > 0 && js_space(src[*p - 1]) { *p -= 1; } *p < st };
        let back_digits = |p: &mut usize| { let st = *p; while *p > 0 && src[*p - 1].is_ascii_digit() { *p -= 1; } *p < st };
        if !back_ws(&mut p) || !back_digits(&mut p) || !back_ws(&mut p) { continue; }
        let end = p;
        if !back_digits(&mut p) { continue; }
        let num = std::str::from_utf8(&src[p..end]).ok().and_then(|x| x.parse::<u64>().ok()).unwrap_or(u64::MAX).min(u32::MAX as u64) as u32;
        out.push((num, k + 3));
    }
    out
}

pub fn extract(src: &[u8]) -> Result<Extracted, PdfError> {
    if src.len() > MAX_BYTES { return Err(PdfError::TooLarge); }
    match find(&src[..src.len().min(1028)], b"%PDF", 0) { Some(h) if h <= 1024 => {}, _ => return Err(PdfError::NotAPdf) }

    // 1. Objects, by scanning (the last definition of a number wins).
    let mut objs: HashMap<u32, ObjRec> = HashMap::new();
    let mut order = Vec::new();
    for (num, pos) in scan_objects(src) {
        if objs.insert(num, ObjRec { pos, inline: None }).is_none() { order.push(num); }
    }

    let tail = if src.len() > 2_000_000 { &src[src.len() - 2_000_000..] } else { src };
    if has_encrypt(tail) || (tail.len() != src.len() && find(src, b"/Encrypt", 0).is_some() && has_encrypt(src)) {
        return Err(PdfError::Encrypted);
    }

    let mut doc = Doc { src, objs, order, cache: RefCell::new(HashMap::new()), fonts: RefCell::new(HashMap::new()), undecodable: Cell::new(0) };

    // 2. Object streams fill numbers not defined directly.
    let all: Vec<u32> = doc.order.clone();
    for num in all {
        let (pos, inline) = { let r = &doc.objs[&num]; (r.pos, r.inline.is_some()) };
        if inline || find(&src[pos.min(src.len())..(pos + 1200).min(src.len())], b"ObjStm", 0).is_none() { continue; }
        let V::Stream(o) = doc.load(num, &mut Vec::new()) else { continue };
        if doc.rget(&o.dict, b"Type").name() != Some(b"ObjStm") { continue; }
        let Some(data) = doc.decode(&o) else { continue };
        let n = doc.rget(&o.dict, b"N").num().unwrap_or(0.0);
        let first = doc.rget(&o.dict, b"First").num().unwrap_or(0.0);
        let mut header = Lexer::new(&data, 0);
        let mut i = 0.0;
        while i < n {
            let (Some(V::Num(obj_num)), Some(V::Num(off))) = (header.value(), header.value()) else { break };
            i += 1.0;
            let key = obj_num as u32;
            if let Some(r) = doc.objs.get(&key) { if r.inline.is_none() { continue; } }
            let at = (first + off).max(0.0) as usize;
            let v = Lexer::new(&data, at).value().unwrap_or(V::Null);
            if !doc.objs.contains_key(&key) { doc.order.push(key); }
            doc.objs.insert(key, ObjRec { pos: 0, inline: Some(v) });
        }
    }

    // 3. Pages in reading order.
    let mut pages: Vec<(Rc<Dict>, V)> = Vec::new();
    let root = root_ref(tail).or_else(|| if tail.len() != src.len() { root_ref(src) } else { None });
    let catalog = root.and_then(|r| doc.dict_of(&V::Ref(r)));
    fn walk(doc: &Doc, node: &V, inherited: &V, seen: &mut Vec<*const Dict>, pages: &mut Vec<(Rc<Dict>, V)>, depth: u32) {
        if depth > 256 { return; }
        let Some(d) = doc.dict_of(node) else { return };
        let ptr = Rc::as_ptr(&d);
        if seen.contains(&ptr) { return; }
        seen.push(ptr);
        let res = d.get(b"Resources").cloned().unwrap_or_else(|| inherited.clone());
        let kids = doc.rget(&d, b"Kids");
        if doc.rget(&d, b"Type").name() == Some(b"Pages") || matches!(kids, V::Arr(_)) {
            if let V::Arr(k) = kids { for kid in k.iter() { walk(doc, kid, &res, seen, pages, depth + 1); } }
        } else {
            pages.push((d, res));
        }
    }
    if let Some(cat) = &catalog {
        if let Some(p) = cat.get(b"Pages") { if !matches!(p, V::Null) { walk(&doc, p, &V::Null, &mut Vec::new(), &mut pages, 0); } }
    }
    if pages.is_empty() {
        let mut nums: Vec<u32> = doc.objs.keys().copied().collect();
        nums.sort_unstable();
        for num in nums {
            if let Some(d) = doc.dict_of(&V::Ref(num)) {
                if doc.rget(&d, b"Type").name() == Some(b"Page") { let r = d.get(b"Resources").cloned().unwrap_or(V::Null); pages.push((d, r)); }
            }
        }
    }

    // 4–5. Fonts and content streams.
    let mut texts = Vec::with_capacity(pages.len());
    for (dict, resources) in &pages {
        let mut lines: Vec<Vec<u16>> = Vec::new();
        let contents = match dict.get(b"Contents").map(|c| doc.resolve(c)) {
            Some(V::Arr(a)) => a.as_ref().clone(),
            Some(V::Null) | None | Some(V::Bool(false)) => vec![],
            Some(_) => vec![dict.get(b"Contents").cloned().unwrap()],
        };
        let mut all = Vec::new();
        for c in &contents {
            if let V::Stream(s) = doc.resolve(c) { if let Some(d) = doc.decode(&s) { all.extend_from_slice(&d); all.push(b'\n'); } }
        }
        doc.run_content(&all, resources, &mut lines, 0);
        let joined = lines.iter().map(|l| clean_line(l)).collect::<Vec<_>>().join("\n");
        texts.push(js_trim(&collapse_blank_lines(&joined)).to_string());
    }
    let letters = texts.iter().map(|t| t.chars().filter(|c| is_letter(*c)).count() as u64).sum();
    Ok(Extracted { pages: texts, letters, undecodable: doc.undecodable.get() })
}

/// The native result as text: "OK\t<pages>\t<letters>\t<undecodable>\n" then
/// the pages separated by U+001E; or "ERR\t<code>".
pub fn extract_text(src: &[u8]) -> String {
    match extract(src) {
        Ok(r) => format!("OK\t{}\t{}\t{}\n{}", r.pages.len(), r.letters, r.undecodable, r.pages.join("\u{1e}")),
        Err(e) => format!("ERR\t{}", e.code()),
    }
}

/// Same, from a file path (the app passes the file; no bytes cross into JS).
pub fn extract_file(path: &str) -> String {
    match std::fs::metadata(path) {
        Ok(m) if m.len() as usize > MAX_BYTES => return "ERR\ttoo_large".into(),
        Err(_) => return "ERR\tunreadable".into(),
        _ => {}
    }
    match std::fs::read(path) { Ok(b) => extract_text(&b), Err(_) => "ERR\tunreadable".into() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn glyph_names() {
        assert_eq!(String::from_utf16_lossy(&glyph_to_unicode("eacute")), "é");
        assert_eq!(String::from_utf16_lossy(&glyph_to_unicode("uni00410042")), "AB");
        assert_eq!(String::from_utf16_lossy(&glyph_to_unicode("u1F600")), "😀");
        assert_eq!(String::from_utf16_lossy(&glyph_to_unicode("one.oldstyle")), "1");
        assert!(glyph_to_unicode("g123").is_empty());
    }

    #[test]
    fn cmap_ranges_and_chars() {
        let c = parse_cmap(b"1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfchar <0003> <0020> <0011> <00410042> endbfchar 1 beginbfrange <0020> <0022> <0061> <0030> <0031> [<0058> <0059>] endbfrange");
        assert_eq!(c.bytes, 2);
        assert_eq!(c.map[&3], vec![0x20]);
        assert_eq!(c.map[&0x11], vec![0x41, 0x42]);
        assert_eq!(c.map[&0x22], vec![0x63]);
        assert_eq!(c.map[&0x31], vec![0x59]);
    }

    #[test]
    fn refuses_non_pdf_and_encrypted() {
        assert_eq!(extract(b"hello").err(), Some(PdfError::NotAPdf));
        assert_eq!(extract(b"%PDF-1.4\ntrailer << /Encrypt 5 0 R /Root 1 0 R >>").err(), Some(PdfError::Encrypted));
    }

    /// A simple font whose ToUnicode declares a 2-byte code range: codes are
    /// still one byte (it came out as Chinese characters before).
    #[test]
    fn simple_font_with_two_byte_codespace() {
        let cmap = "/CIDInit /ProcSet findresource begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <20> <7E> <0020> endbfrange 1 beginbfchar <F1> <00F1> endbfchar endcmap";
        let content = b"BT /F1 12 Tf 10 700 Td (Hola se\xf1or, buenos d\xedas) Tj ET".to_vec();
        let mut pdf: Vec<u8> = b"%PDF-1.4\n".to_vec();
        pdf.extend_from_slice(b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n");
        pdf.extend_from_slice(b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n");
        pdf.extend_from_slice(b"3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >> endobj\n");
        pdf.extend_from_slice(format!("4 0 obj << /Length {} >> stream\n", content.len()).as_bytes());
        pdf.extend_from_slice(&content);
        pdf.extend_from_slice(b"\nendstream endobj\n");
        pdf.extend_from_slice(b"5 0 obj << /Type /Font /Subtype /TrueType /BaseFont /Arial /Encoding /WinAnsiEncoding /ToUnicode 6 0 R >> endobj\n");
        pdf.extend_from_slice(format!("6 0 obj << /Length {} >> stream\n{}\nendstream endobj\n", cmap.len(), cmap).as_bytes());
        pdf.extend_from_slice(b"trailer << /Root 1 0 R >>\n%%EOF");
        let text = extract_text(&pdf);
        assert!(text.contains("Hola señor, buenos días"), "{text:?}");
    }
}
