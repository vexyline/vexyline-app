//! Graph layout — the notebook graph's force simulation, off the JS thread.
//! A line-for-line port of src/features/notebook/graphLayout.js `simulation`
//! (same arithmetic, same order): both engines give bit-identical positions,
//! checked by tests on both sides.
//!
//! Input (UTF-8 text, tab-separated, one record per line):
//!   W <width> <height>
//!   N <id> [<x> <y>]        a node, optionally with its previous position
//!   L <a> <b>               a link between node ids
//! Output: `<id>\t<x>\t<y>` per node, in input order.
use std::collections::HashMap;

pub fn spiral(i: usize) -> (f64, f64) {
    let (mut x, mut y, mut dx, mut dy) = (0i64, 0i64, 1i64, 0i64);
    let (mut len, mut walked, mut turns) = (1i64, 0i64, 0i64);
    for _ in 0..i {
        x += dx; y += dy; walked += 1;
        if walked == len {
            walked = 0;
            let ndx = -dy; let ndy = dx; dx = ndx; dy = ndy;
            turns += 1;
            if turns % 2 == 0 { len += 1; }
        }
    }
    (x as f64, y as f64)
}

pub struct Node { pub id: String, pub prev: Option<(f64, f64)> }

pub fn layout(nodes: &[Node], links: &[(String, String)], width: f64, height: f64) -> Vec<(f64, f64)> {
    let n = nodes.len();
    if n == 0 { return vec![]; }
    let mut seed: f64 = 7.0;
    let mut rnd = || { seed = (seed * 16807.0) % 2147483647.0; seed / 2147483647.0 };
    let idx: HashMap<&str, usize> = nodes.iter().enumerate().map(|(i, nd)| (nd.id.as_str(), i)).collect();
    let l: Vec<(usize, usize)> = links.iter().filter_map(|(a, b)| Some((*idx.get(a.as_str())?, *idx.get(b.as_str())?))).collect();
    let mut adj: Vec<Vec<usize>> = vec![vec![]; n];
    for &(a, b) in &l { adj[a].push(b); adj[b].push(a); }
    let mut px: Vec<f64> = vec![0.0; n];
    let mut py: Vec<f64> = vec![0.0; n];
    let mut set = vec![false; n];
    let mut known = 0usize;
    for (i, nd) in nodes.iter().enumerate() {
        if let Some((x, y)) = nd.prev { px[i] = x; py[i] = y; set[i] = true; known += 1; }
    }
    for i in 0..n {
        if set[i] { continue; }
        let near = adj[i].iter().find(|&&j| set[j]).copied();
        let (sx, sy) = spiral(i);
        match near {
            Some(j) => { let (nx, ny) = (px[j], py[j]); px[i] = nx + (rnd() - 0.5) * 60.0; py[i] = ny + (rnd() - 0.5) * 60.0; }
            None => { px[i] = width / 2.0 + sx * 46.0; py[i] = height / 2.0 + sy * 46.0; }
        }
        set[i] = true;
    }
    let k = ((width * height) / (n.max(1) as f64)).sqrt() * 0.85;
    let cell = k * 2.0;
    let warm = known as f64 / n as f64;
    let total: usize = if warm > 0.95 { 12 } else if warm > 0.6 { 45 } else { 160.min(60 + ((n as f64).sqrt() * 6.0).round() as usize) };
    let start_t = if warm > 0.6 { 0.25 } else { 1.0 };
    let mut vx = vec![0.0f64; n];
    let mut vy = vec![0.0f64; n];
    for s in 0..total {
        let t = start_t * (1.0 - s as f64 / total as f64);
        let mut grid: HashMap<(i64, i64), Vec<usize>> = HashMap::new();
        for i in 0..n { grid.entry(((px[i] / cell).floor() as i64, (py[i] / cell).floor() as i64)).or_default().push(i); }
        for i in 0..n {
            let cx = (px[i] / cell).floor() as i64; let cy = (py[i] / cell).floor() as i64;
            for gx in cx - 1..=cx + 1 {
                for gy in cy - 1..=cy + 1 {
                    let Some(bucket) = grid.get(&(gx, gy)) else { continue };
                    for &j in bucket {
                        if j <= i { continue; }
                        let dx = px[i] - px[j]; let dy = py[i] - py[j];
                        let mut d2 = dx * dx + dy * dy;
                        if d2 == 0.0 { d2 = 0.01; }
                        if d2 > cell * cell { continue; }
                        let f = (k * k) / d2;
                        vx[i] += dx * f; vy[i] += dy * f; vx[j] -= dx * f; vy[j] -= dy * f;
                    }
                }
            }
        }
        for &(a, b) in &l {
            let dx = px[a] - px[b]; let dy = py[a] - py[b];
            let mut d = (dx * dx + dy * dy).sqrt();
            if d == 0.0 { d = 0.01; }
            let f = (d * d) / k / d;
            vx[a] -= dx * f; vy[a] -= dy * f; vx[b] += dx * f; vy[b] += dy * f;
        }
        let max = 40.0 * t + 1.0;
        for i in 0..n {
            vx[i] += (width / 2.0 - px[i]) * 0.01; vy[i] += (height / 2.0 - py[i]) * 0.01;
            let mut v = (vx[i] * vx[i] + vy[i] * vy[i]).sqrt();
            if v == 0.0 { v = 1.0; }
            let lim = v.min(max) / v;
            px[i] = (width - 20.0).min(20f64.max(px[i] + vx[i] * lim));
            py[i] = (height - 20.0).min(20f64.max(py[i] + vy[i] * lim));
            vx[i] = 0.0; vy[i] = 0.0;
        }
    }
    (0..n).map(|i| (px[i], py[i])).collect()
}

/// Text in → text out (see the module docs).
pub fn layout_text(input: &str) -> String {
    let (mut w, mut h) = (1000.0, 1000.0);
    let mut nodes = Vec::new();
    let mut links = Vec::new();
    for line in input.split('\n') {
        let f: Vec<&str> = line.split('\t').collect();
        match f.first().copied() {
            Some("W") if f.len() >= 3 => { w = f[1].parse().unwrap_or(w); h = f[2].parse().unwrap_or(h); }
            Some("N") if f.len() >= 2 => {
                let prev = if f.len() >= 4 { match (f[2].parse::<f64>(), f[3].parse::<f64>()) { (Ok(x), Ok(y)) => Some((x, y)), _ => None } } else { None };
                nodes.push(Node { id: f[1].to_string(), prev });
            }
            Some("L") if f.len() >= 3 => links.push((f[1].to_string(), f[2].to_string())),
            _ => {}
        }
    }
    let pos = layout(&nodes, &links, w, h);
    let mut out = String::with_capacity(nodes.len() * 32);
    for (nd, (x, y)) in nodes.iter().zip(pos) { out.push_str(&format!("{}\t{}\t{}\n", nd.id, x, y)); }
    out
}
