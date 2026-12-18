//! Notebook terms — a port of src/services/map/terms.js `proseTerms` (and
//! `topicPhrases`, `isName`, `termKey`): the names, topics and keywords an
//! entry mentions, which link Notebook entries in the graph.
//!
//! Works on UTF-16 code units, like JS strings: lengths, offsets and the
//! "three characters before" test match the JS port exactly. Each matcher
//! reproduces the outcome of the JS regular expression it replaces (greedy
//! runs; where backtracking could not change the result, it is not needed).
//! Both are checked on the same corpus by tests/node/maps.test.mjs.

type U = u16;

fn is_ascii_lower(c: U) -> bool { (b'a' as U..=b'z' as U).contains(&c) }
fn is_ascii_upper(c: U) -> bool { (b'A' as U..=b'Z' as U).contains(&c) }
fn is_digit(c: U) -> bool { (b'0' as U..=b'9' as U).contains(&c) }
fn is_word(c: U) -> bool { is_ascii_lower(c) || is_ascii_upper(c) || is_digit(c) || c == b'_' as U }   // JS \w
fn is_alnum(c: U) -> bool { is_ascii_lower(c) || is_ascii_upper(c) || is_digit(c) }
/// JS \s
fn is_space(c: U) -> bool {
    matches!(c, 0x09..=0x0d | 0x20 | 0xa0 | 0x1680 | 0x2000..=0x200a | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000 | 0xfeff)
}
fn is_up(c: U) -> bool { is_ascii_upper(c) || (0xc0..=0xd6).contains(&c) || (0xd8..=0xde).contains(&c) || (0x400..=0x42f).contains(&c) }
fn is_lo(c: U) -> bool {
    is_ascii_lower(c) || (0xdf..=0xf6).contains(&c) || (0xf8..=0xff).contains(&c) || (0x100..=0x24f).contains(&c)
        || (0x430..=0x45f).contains(&c) || c == b'\'' as U || c == 0x2019 || c == b'-' as U
}
fn s(units: &[U]) -> String { String::from_utf16_lossy(units) }
fn u(text: &str) -> Vec<U> { text.encode_utf16().collect() }
fn lower(text: &str) -> String {
    if text.is_ascii() { text.to_ascii_lowercase() } else { text.to_lowercase() }
}

const CODE_KEYWORDS: &str = "if else for while do switch case return function const let var new class extends import export from default async await try catch finally throw typeof instanceof in of this super null undefined true false void delete yield static get set def self elif lambda pass with as raise not and or is none fn pub mut impl use mod match loop struct enum trait where type let crate move ref dyn box print len str int float dict list range require module exports console log map filter reduce push then catch resolve reject object array string number boolean promise error math json date";
const STOP: &str = "about after again also because been before being between both could does doing during each from further have having here into itself just more most other over same should some such than that their them then there these they this those through under until very what when where which while will with would your yours";
const NOT_TOPIC: &str = "the this that these those there then when where what which while with without from into about after before here also and but for its it is are was were our your their his her they we you a an in on at to of by as if so el la los las un una unos unas este esta estos estas ese esa es son en de del por para con sin como que cuando donde monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december note notes summary overview introduction conclusion step steps example examples section chapter part";
const JOINERS: [&str; 14] = ["de", "del", "la", "las", "los", "el", "of", "the", "and", "y", "und", "von", "du", "des"];

// Word lists as sets, built once (splitting them on every lookup made the
// whole extraction slower than the JS original).
use std::collections::HashSet;
use std::sync::OnceLock;
fn set_of(cell: &'static OnceLock<HashSet<&'static str>>, list: &'static str) -> &'static HashSet<&'static str> {
    cell.get_or_init(|| list.split(' ').collect())
}
static CODE_SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
static STOP_SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
static TOPIC_SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
static JOINER_UNITS: OnceLock<Vec<Vec<U>>> = OnceLock::new();
fn in_list(list: &'static str, w: &str) -> bool {
    let cell = if std::ptr::eq(list, CODE_KEYWORDS) { &CODE_SET } else if std::ptr::eq(list, STOP) { &STOP_SET } else { &TOPIC_SET };
    set_of(cell, list).contains(w)
}
fn joiners() -> &'static Vec<Vec<U>> { JOINER_UNITS.get_or_init(|| JOINERS.iter().map(|j| j.encode_utf16().collect()).collect()) }

/// terms.js isName
pub fn is_name(w: &str) -> bool {
    let units = u(w);
    units.len() >= 3 && !in_list(CODE_KEYWORDS, &lower(w))
        && units.iter().any(|&c| is_ascii_lower(c) || is_ascii_upper(c) || (0xc0..=0x24f).contains(&c) || (0x400..=0x4ff).contains(&c) || (0x4e00..=0x9fff).contains(&c))
}

/// terms.js termKey: [_\-\s] removed, lower case.
pub fn term_key(name: &str) -> String {
    let kept: Vec<U> = u(name).into_iter().filter(|&c| !(c == b'_' as U || c == b'-' as U || is_space(c))).collect();
    lower(&s(&kept))
}

struct Out { order: Vec<String>, map: std::collections::HashMap<String, (String, f64)> }
impl Out {
    fn add(&mut self, name: &str, confidence: f64) {
        if !is_name(name) { return; }
        let k = term_key(name);
        match self.map.get(&k) {
            Some((_, c)) if *c >= confidence => {}
            Some(_) => { self.map.insert(k, (name.to_string(), confidence)); }
            None => { self.order.push(k.clone()); self.map.insert(k, (name.to_string(), confidence)); }
        }
    }
}

/// `([A-Za-z_$][\w$.]*)(?:\(\))?` between backticks.
fn backticks(t: &[U], out: &mut Out) {
    let n = t.len();
    let mut p = 0;
    while p < n {
        if t[p] == b'`' as U && p + 1 < n {
            let st = p + 1;
            let c = t[st];
            if is_ascii_lower(c) || is_ascii_upper(c) || c == b'_' as U || c == b'$' as U {
                let mut j = st + 1;
                while j < n && (is_word(t[j]) || t[j] == b'$' as U || t[j] == b'.' as U) { j += 1; }
                let id_end = j;
                let mut k = j;
                if k + 1 < n && t[k] == b'(' as U && t[k + 1] == b')' as U { k += 2; }
                if k < n && t[k] == b'`' as U {
                    let ident = s(&t[st..id_end]);
                    out.add(ident.rsplit('.').next().unwrap_or(""), 1.0);
                    p = k + 1;
                    continue;
                }
            }
        }
        p += 1;
    }
}

/// `\[\[([^\]\n]{2,80})\]\]`
fn wiki(t: &[U], out: &mut Out) {
    let n = t.len();
    let mut p = 0;
    while p + 1 < n {
        if t[p] == b'[' as U && t[p + 1] == b'[' as U {
            let st = p + 2;
            let mut j = st;
            while j < n && t[j] != b']' as U && t[j] != b'\n' as U { j += 1; }
            let len = j - st;
            if (2..=80).contains(&len) && j + 1 < n && t[j] == b']' as U && t[j + 1] == b']' as U {
                out.add(s(&t[st..j]).trim(), 1.0);
                p = j + 2;
                continue;
            }
        }
        p += 1;
    }
}

/// `\b([a-z]+[A-Z][A-Za-z0-9]*|[a-z]+_[a-z0-9_]+|[A-Z][a-z]+[A-Z][A-Za-z0-9]*)\b`
fn identifiers(t: &[U], out: &mut Out) {
    let n = t.len();
    let boundary_after = |j: usize| j == n || !is_word(t[j]);
    let run = |mut j: usize, f: &dyn Fn(U) -> bool| { while j < n && f(t[j]) { j += 1; } j };
    let mut p = 0;
    while p < n {
        let at_boundary = p == 0 || !is_word(t[p - 1]);
        if at_boundary && is_word(t[p]) {
            let mut hit = None;
            if is_ascii_lower(t[p]) {
                let r = run(p, &is_ascii_lower);
                // alternative 1: camelCase
                if r < n && is_ascii_upper(t[r]) {
                    let j = run(r + 1, &is_alnum);
                    if boundary_after(j) { hit = Some(j); }
                }
                // alternative 2: snake_case
                if hit.is_none() && r < n && t[r] == b'_' as U {
                    let j = run(r + 1, &|c| is_ascii_lower(c) || is_digit(c) || c == b'_' as U);
                    if j > r + 1 && boundary_after(j) { hit = Some(j); }
                }
            } else if is_ascii_upper(t[p]) {
                // alternative 3: PascalCase with an inner capital
                let r = run(p + 1, &is_ascii_lower);
                if r > p + 1 && r < n && is_ascii_upper(t[r]) {
                    let j = run(r + 1, &is_alnum);
                    if boundary_after(j) { hit = Some(j); }
                }
            }
            if let Some(j) = hit { out.add(&s(&t[p..j]), 0.8); p = j; continue; }
        }
        p += 1;
    }
}

/// terms.js topicPhrases
pub fn topic_phrases(t: &[U]) -> Vec<String> {
    let n = t.len();
    let word_at = |p: usize| -> Option<usize> {
        if p < n && is_up(t[p]) { let mut j = p + 1; while j < n && is_lo(t[j]) { j += 1; } if j > p + 1 { return Some(j); } }
        None
    };
    let spaces = |mut j: usize| { while j < n && (t[j] == b' ' as U || t[j] == b'\t' as U) { j += 1; } j };
    // JOIN then WORD, from position j → end of that WORD.
    let join_word = |j: usize| -> Option<usize> {
        let a = spaces(j);
        if a == j { return None; }
        for w in joiners() {
            if a + w.len() <= n && t[a..a + w.len()] == w[..] {
                let b = spaces(a + w.len());
                if b > a + w.len() { if let Some(e) = word_at(b) { return Some(e); } }
            }
        }
        word_at(a)
    };
    let mut order: Vec<String> = Vec::new();
    let mut found: std::collections::HashMap<String, (String, bool, u32)> = std::collections::HashMap::new();
    let mut p = 0;
    while p < n {
        let Some(mut end) = word_at(p) else { p += 1; continue };
        for _ in 0..3 { match join_word(end) { Some(e) => end = e, None => break } }
        let m = s(&t[p..end]);
        let mut pieces: Vec<Vec<String>> = Vec::new();
        let mut cur: Vec<String> = Vec::new();
        for w in m.trim().split(|c| c == ' ' || c == '\t').filter(|x| !x.is_empty()) {
            let first = w.encode_utf16().next().unwrap_or(0);
            let capital = is_ascii_upper(first) || (0xc0..=0xde).contains(&first) || (0x400..=0x42f).contains(&first);
            if capital && in_list(NOT_TOPIC, &lower(w)) { if !cur.is_empty() { pieces.push(std::mem::take(&mut cur)); } } else { cur.push(w.to_string()); }
        }
        if !cur.is_empty() { pieces.push(cur); }
        let count = pieces.len();
        for mut parts in pieces {
            while parts.last().map_or(false, |w| in_list(NOT_TOPIC, &lower(w))) { parts.pop(); }
            if parts.is_empty() { continue; }
            let name = parts.join(" ");
            if u(&name).len() < 3 || in_list(NOT_TOPIC, &lower(&name)) { continue; }
            let before = &t[p.saturating_sub(3)..p];
            // `/[.!?¡¿:\n]\s*$/`: walking back over whitespace, a sentence end
            // (a newline counts as both) must come before anything else.
            let ends = before.iter().rev().find_map(|&c| {
                if matches!(c, 0x2e | 0x21 | 0x3f | 0xa1 | 0xbf | 0x3a | 0x0a) { Some(true) } else if is_space(c) { None } else { Some(false) }
            }).unwrap_or(false);
            let start_of_sentence = p == 0 || ends || t[..p].iter().all(|&c| is_space(c));
            let k = lower(&name);
            let e = found.entry(k.clone()).or_insert_with(|| { order.push(k.clone()); (name.clone(), false, 0) });
            e.2 += 1;
            if !start_of_sentence || parts.len() > 1 || count > 1 { e.1 = true; }
        }
        p = end;
    }
    order.into_iter().filter_map(|k| { let (name, mid, c) = &found[&k]; if *mid || *c > 1 { Some(name.clone()) } else { None } }).collect()
}

/// terms.js proseTerms → [(name, confidence)] in the JS order.
pub fn prose_terms(text: &str, keywords: usize) -> Vec<(String, f64)> {
    let t = u(text);
    let mut out = Out { order: vec![], map: Default::default() };
    backticks(&t, &mut out);
    wiki(&t, &mut out);
    identifiers(&t, &mut out);
    for name in topic_phrases(&t) { out.add(&name, 0.7); }
    let low = u(&lower(text));
    let in_class = |c: U| is_ascii_lower(c) || (0xc0..=0x24f).contains(&c) || (0x400..=0x4ff).contains(&c);
    let mut freq_order: Vec<String> = Vec::new();
    let mut freq: std::collections::HashMap<String, u32> = Default::default();
    let mut p = 0;
    while p < low.len() {
        if in_class(low[p]) {
            let mut j = p; while j < low.len() && in_class(low[j]) { j += 1; }
            if j - p >= 5 {
                let w = s(&low[p..j]);
                if !in_list(STOP, &w) { let c = freq.entry(w.clone()).or_insert_with(|| { freq_order.push(w.clone()); 0 }); *c += 1; }
            }
            p = j;
        } else { p += 1; }
    }
    let mut ranked: Vec<(String, u32)> = freq_order.into_iter().map(|w| { let c = freq[&w]; (w, c) }).collect();
    ranked.sort_by(|a, b| b.1.cmp(&a.1));   // stable, like Array.prototype.sort
    for (w, _) in ranked.into_iter().take(keywords) { out.add(&w, 0.4); }
    out.order.iter().map(|k| out.map[k].clone()).collect()
}

/// Batch, text in/out: entries split by U+001E, each `keywords U+001F text`.
/// Out: entries split by U+001E; terms by U+001D; `name U+001F confidence`.
pub fn prose_terms_text(input: &str) -> String {
    input.split('\u{1e}').map(|entry| {
        let (kw, text) = entry.split_once('\u{1f}').unwrap_or(("5", entry));
        prose_terms(text, kw.parse().unwrap_or(5)).into_iter()
            .map(|(n, c)| format!("{}\u{1f}{}", n, c)).collect::<Vec<_>>().join("\u{1d}")
    }).collect::<Vec<_>>().join("\u{1e}")
}
