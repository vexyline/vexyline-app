//! Line diff for the workspace journal (Myers' O((N+M)·D) algorithm, with the
//! common head and tail trimmed first): the change of a big file is computed
//! here instead of an O(N·M) table in JavaScript.
//!
//! Protocol: input "before\0after" → one character per line operation, in
//! order: ' ' kept, '-' removed (from before), '+' added (from after).

pub fn diff_ops(before: &str, after: &str) -> String {
    let a: Vec<&str> = if before.is_empty() { vec![] } else { before.split('\n').collect() };
    let b: Vec<&str> = if after.is_empty() { vec![] } else { after.split('\n').collect() };
    let mut head = 0;
    while head < a.len() && head < b.len() && a[head] == b[head] { head += 1; }
    let mut tail = 0;
    while tail < a.len() - head && tail < b.len() - head && a[a.len() - 1 - tail] == b[b.len() - 1 - tail] { tail += 1; }
    let mid = myers(&a[head..a.len() - tail], &b[head..b.len() - tail]);
    let mut out = String::with_capacity(head + mid.len() + tail);
    for _ in 0..head { out.push(' '); }
    out.push_str(&mid);
    for _ in 0..tail { out.push(' '); }
    out
}

/// Myers with a trace of V vectors, then a backtrack. Ops ' ', '-', '+'.
fn myers(a: &[&str], b: &[&str]) -> String {
    let n = a.len() as isize;
    let m = b.len() as isize;
    if n == 0 { return "+".repeat(m as usize); }
    if m == 0 { return "-".repeat(n as usize); }
    let max = (n + m) as usize;
    let off = max as isize;
    let mut v = vec![0isize; 2 * max + 2];
    let mut trace: Vec<Vec<isize>> = Vec::new();
    let mut found = false;
    for d in 0..=(max as isize) {
        trace.push(v.clone());
        let mut k = -d;
        while k <= d {
            let ki = (k + off) as usize;
            let mut x = if k == -d || (k != d && v[ki - 1] < v[ki + 1]) { v[ki + 1] } else { v[ki - 1] + 1 };
            let mut y = x - k;
            while x < n && y < m && a[x as usize] == b[y as usize] { x += 1; y += 1; }
            v[ki] = x;
            if x >= n && y >= m { found = true; break; }
            k += 2;
        }
        if found { trace.push(v.clone()); break; }
    }
    // Backtrack from (n, m).
    let mut ops: Vec<char> = Vec::with_capacity((n + m) as usize);
    let (mut x, mut y) = (n, m);
    let steps = trace.len() - 1;
    for d in (1..steps).rev() {
        let v = &trace[d];
        let dd = d as isize - 1;
        let k = x - y;
        let prev_k = if k == -dd - 1 || (k != dd + 1 && v[(k - 1 + off) as usize] < v[(k + 1 + off) as usize]) { k + 1 } else { k - 1 };
        let prev_x = v[(prev_k + off) as usize];
        let prev_y = prev_x - prev_k;
        while x > prev_x && y > prev_y { ops.push(' '); x -= 1; y -= 1; }
        if x == prev_x { ops.push('+'); } else { ops.push('-'); }
        x = prev_x; y = prev_y;
    }
    while x > 0 && y > 0 { ops.push(' '); x -= 1; y -= 1; }
    while x > 0 { ops.push('-'); x -= 1; }
    while y > 0 { ops.push('+'); y -= 1; }
    ops.iter().rev().collect()
}

/// "before\0after" → ops (see the module doc).
pub fn diff_protocol(input: &str) -> String {
    match input.split_once('\0') {
        Some((a, b)) => diff_ops(a, b),
        None => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn apply(before: &str, after: &str, ops: &str) {
        // Replaying the ops over the two texts must give both back exactly.
        let a: Vec<&str> = if before.is_empty() { vec![] } else { before.split('\n').collect() };
        let b: Vec<&str> = if after.is_empty() { vec![] } else { after.split('\n').collect() };
        let (mut i, mut j) = (0, 0);
        for c in ops.chars() {
            match c {
                ' ' => { assert_eq!(a[i], b[j]); i += 1; j += 1; }
                '-' => { i += 1; }
                '+' => { j += 1; }
                _ => panic!("bad op"),
            }
        }
        assert_eq!((i, j), (a.len(), b.len()));
    }

    #[test]
    fn small_edits() {
        assert_eq!(diff_ops("a\nb\nc", "a\nB\nc"), " -+ ");
        assert_eq!(diff_ops("a\nb", "a\nb\nc"), "  +");
        assert_eq!(diff_ops("a\nb\nc", "a\nc"), " - ");
        assert_eq!(diff_ops("", "x\ny"), "++");
        assert_eq!(diff_ops("x", ""), "-");
        assert_eq!(diff_ops("same", "same"), " ");
    }

    #[test]
    fn minimal_and_consistent_on_bigger_texts() {
        let before: String = (0..2000).map(|i| format!("line {}", i)).collect::<Vec<_>>().join("\n");
        let after: String = (0..2000).filter(|i| i % 97 != 0).map(|i| if i % 211 == 0 { format!("changed {}", i) } else { format!("line {}", i) }).collect::<Vec<_>>().join("\n");
        let ops = diff_ops(&before, &after);
        apply(&before, &after, &ops);
        let removed = ops.chars().filter(|c| *c == '-').count();
        let added = ops.chars().filter(|c| *c == '+').count();
        // 21 lines dropped (multiples of 97 below 2000), 10 changed (multiples of 211, not of 97 except 0).
        assert_eq!(added, 9);
        assert_eq!(removed, 21 + 9);
    }

    #[test]
    fn protocol() {
        assert_eq!(diff_protocol("a\0b"), "-+");
        assert_eq!(diff_protocol("no separator"), "");
    }
}
