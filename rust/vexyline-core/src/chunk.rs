//! Passages for search — a port of src/services/rag/chunk.js (keep in step;
//! tests/fixtures/chunk.* is the shared expected output).
//!
//! Lengths are UTF-16 code units, like JavaScript's, so every cut lands
//! where the JS one does.

fn js_ws(c: u16) -> bool {
    matches!(c, 0x09..=0x0D | 0x20 | 0xA0 | 0x1680 | 0x2000..=0x200A | 0x2028 | 0x2029 | 0x202F | 0x205F | 0x3000 | 0xFEFF)
}

fn trim(s: &[u16]) -> &[u16] {
    let mut a = 0; let mut b = s.len();
    while a < b && js_ws(s[a]) { a += 1; }
    while b > a && js_ws(s[b - 1]) { b -= 1; }
    &s[a..b]
}

/// JS lastIndexOf(n, from): the last match starting at or before `from`.
fn last_index_of(h: &[u16], n: &[u16], from: usize) -> Option<usize> {
    if h.len() < n.len() { return None; }
    let top = from.min(h.len() - n.len());
    (0..=top).rev().find(|&i| &h[i..i + n.len()] == n)
}

fn tail(s: &[u16], n: usize) -> Vec<u16> {
    if s.len() <= n { return s.to_vec(); }
    let cut = &s[s.len() - n..];
    match cut.iter().position(|c| *c == 32) { Some(sp) if sp > 0 => cut[sp + 1..].to_vec(), _ => cut.to_vec() }
}

fn hard_split(text: &[u16], max: usize, overlap: usize) -> Vec<Vec<u16>> {
    let mut out = Vec::new();
    let mut i = 0usize;
    let dot: [u16; 2] = [b'.' as u16, b' ' as u16];
    while i < text.len() {
        let mut end = text.len().min(i + max);
        if end < text.len() {
            if let Some(stop) = last_index_of(text, &dot, end) {
                if stop as f64 > i as f64 + max as f64 * 0.5 { end = stop + 1; }
            }
        }
        out.push(trim(&text[i..end]).to_vec());
        if end >= text.len() { break; }
        i = end.saturating_sub(overlap).max(i + 1);
    }
    out.into_iter().filter(|p| !p.is_empty()).collect()
}

pub struct Chunk { pub heading: Option<String>, pub text: String }

/// `^(#{1,4})\s+(.*)$` on one line → (depth, title).
fn heading(line: &[u16]) -> Option<(usize, &[u16])> {
    let mut h = 0;
    while h < line.len() && line[h] == b'#' as u16 { h += 1; }
    if h == 0 || h > 4 || h >= line.len() || !js_ws(line[h]) { return None; }
    let mut p = h;
    while p < line.len() && js_ws(line[p]) { p += 1; }
    let rest = &line[p..];
    if rest.iter().any(|c| matches!(*c, 0x0D | 0x2028 | 0x2029)) { return None; }
    Some((h, rest))
}

pub fn chunk_text(text: &str, max_chars: usize, overlap_chars: usize) -> Vec<Chunk> {
    let src: Vec<u16> = text.encode_utf16().collect();
    // \r\n → \n
    let mut norm = Vec::with_capacity(src.len());
    let mut k = 0;
    while k < src.len() { if src[k] == 13 && src.get(k + 1) == Some(&10) { k += 1; continue; } norm.push(src[k]); k += 1; }

    let sep: Vec<u16> = " \u{203A} ".encode_utf16().collect();
    let mut sections: Vec<(Option<Vec<u16>>, Vec<u16>)> = Vec::new();
    let mut trail: Vec<Option<Vec<u16>>> = Vec::new();
    let mut buf: Vec<&[u16]> = Vec::new();
    let push_section = |buf: &mut Vec<&[u16]>, trail: &Vec<Option<Vec<u16>>>, sections: &mut Vec<(Option<Vec<u16>>, Vec<u16>)>| {
        let joined = buf.join(&10u16);
        let body = trim(&joined);
        if !body.is_empty() {
            let parts: Vec<&Vec<u16>> = trail.iter().filter_map(|t| t.as_ref()).filter(|t| !t.is_empty()).collect();
            let head = if parts.is_empty() { None } else { Some(parts.iter().map(|v| v.as_slice()).collect::<Vec<_>>().join(sep.as_slice())) };
            sections.push((head, body.to_vec()));
        }
        buf.clear();
    };
    for line in norm.split(|c| *c == 10) {
        if let Some((depth, title)) = heading(line) {
            push_section(&mut buf, &trail, &mut sections);
            trail.resize(depth - 1, None);
            trail.push(Some(trim(title).to_vec()));
        } else {
            buf.push(line);
        }
    }
    push_section(&mut buf, &trail, &mut sections);

    let mut chunks = Vec::new();
    let to_s = |v: &[u16]| String::from_utf16_lossy(v);
    for (head, body) in &sections {
        let h = head.as_ref().map(|x| to_s(x));
        // split on \n{2,}
        let mut paras: Vec<&[u16]> = Vec::new();
        let mut start = 0; let mut i = 0;
        while i < body.len() {
            if body[i] == 10 && body.get(i + 1) == Some(&10) {
                paras.push(&body[start..i]);
                while i < body.len() && body[i] == 10 { i += 1; }
                start = i;
                continue;
            }
            i += 1;
        }
        paras.push(&body[start..]);
        let paras: Vec<&[u16]> = paras.into_iter().map(trim).filter(|p| !p.is_empty()).collect();
        let mut cur: Vec<u16> = Vec::new();
        let emit = |cur: &[u16], chunks: &mut Vec<Chunk>| { let t = trim(cur); if !t.is_empty() { chunks.push(Chunk { heading: h.clone(), text: to_s(t) }); } };
        for p in paras {
            if p.len() > max_chars {
                emit(&cur, &mut chunks); cur.clear();
                for piece in hard_split(p, max_chars, overlap_chars) { chunks.push(Chunk { heading: h.clone(), text: to_s(&piece) }); }
            } else if !cur.is_empty() && cur.len() + p.len() + 2 > max_chars {
                emit(&cur, &mut chunks);
                let mut next = tail(&cur, overlap_chars);
                next.extend_from_slice(&[10, 10]);
                next.extend_from_slice(p);
                cur = next;
            } else if cur.is_empty() {
                cur = p.to_vec();
            } else {
                cur.extend_from_slice(&[10, 10]);
                cur.extend_from_slice(p);
            }
        }
        emit(&cur, &mut chunks);
    }
    chunks
}

/// Text protocol: first line "max\toverlap", then the text. Out: chunks
/// separated by U+001E, each "heading U+001F text" (heading empty = none).
pub fn chunk_text_protocol(input: &str) -> String {
    let (head, text) = input.split_once('\n').unwrap_or((input, ""));
    let mut it = head.split('\t');
    let max = it.next().and_then(|x| x.parse().ok()).unwrap_or(1280);
    let overlap = it.next().and_then(|x| x.parse().ok()).unwrap_or(192);
    chunk_text(text, max, overlap).into_iter()
        .map(|c| format!("{}\u{1f}{}", c.heading.unwrap_or_default(), c.text))
        .collect::<Vec<_>>().join("\u{1e}")
}
