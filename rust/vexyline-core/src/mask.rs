//! Mask strokes → coverage and painted regions — a port of rasterize() and
//! regionsOf() in src/features/notebook/maskInfo.js (shared fixture:
//! tests/fixtures/mask.*). Many photos in one call.

const GRID: f64 = 64.0;

pub struct Stroke { pub width: f64, pub points: Vec<f64> }

pub fn rasterize(strokes: &[Stroke], ratio: f64) -> (Vec<u8>, usize, usize) {
    let r = if ratio > 0.0 { ratio } else { 1.0 };
    let gw = if r >= 1.0 { GRID as usize } else { (GRID * r).round().max(8.0) as usize };
    let gh = if r >= 1.0 { (GRID / r).round().max(8.0) as usize } else { GRID as usize };
    let mut g = vec![0u8; gw * gh];
    for s in strokes {
        let pts = &s.points;
        if pts.len() < 2 { continue; }
        let w = if s.width != 0.0 && !s.width.is_nan() { s.width } else { 0.01 };
        let rad = (w * gw as f64 / 2.0).max(0.5);
        let mut stamp = |fx: f64, fy: f64| {
            let cx = fx * gw as f64; let cy = fy * gh as f64;
            let x0 = (cx - rad).floor().max(0.0); let x1 = (cx + rad).ceil().min(gw as f64 - 1.0);
            let y0 = (cy - rad).floor().max(0.0); let y1 = (cy + rad).ceil().min(gh as f64 - 1.0);
            let mut y = y0;
            while y <= y1 {
                let mut x = x0;
                while x <= x1 {
                    let dx = x + 0.5 - cx; let dy = y + 0.5 - cy;
                    if dx * dx + dy * dy <= rad * rad + 0.25 { g[y as usize * gw + x as usize] = 1; }
                    x += 1.0;
                }
                y += 1.0;
            }
        };
        stamp(pts[0], pts[1]);
        let mut i = 2;
        while i < pts.len() {
            let (ax, ay, bx) = (pts[i - 2], pts[i - 1], pts[i]);
            let by = pts.get(i + 1).copied().unwrap_or(f64::NAN);
            // JS Math.max(1, NaN) is NaN: an odd trailing coordinate stamps nothing.
            let steps = (((bx - ax) * gw as f64).hypot((by - ay) * gh as f64) / (rad * 0.7).max(0.5)).ceil();
            if steps.is_nan() { i += 2; continue; }
            let steps = steps.max(1.0);
            let mut k = 1.0;
            while k <= steps { stamp(ax + (bx - ax) * k / steps, ay + (by - ay) * k / steps); k += 1.0; }
            i += 2;
        }
    }
    (g, gw, gh)
}

pub struct Region { pub area: f64, pub x0: f64, pub x1: f64, pub y0: f64, pub y1: f64, pub cx: f64, pub cy: f64 }

pub fn regions(g: &[u8], gw: usize, gh: usize) -> Vec<Region> {
    let mut seen = vec![0u8; g.len()];
    let mut out = Vec::new();
    for i in 0..g.len() {
        if g[i] == 0 || seen[i] != 0 { continue; }
        let mut stack = vec![i]; seen[i] = 1;
        let (mut n, mut x0, mut x1, mut y0, mut y1, mut sx, mut sy) = (0usize, gw, 0usize, gh, 0usize, 0usize, 0usize);
        while let Some(j) = stack.pop() {
            let x = j % gw; let y = j / gw;
            n += 1; sx += x; sy += y;
            x0 = x0.min(x); x1 = x1.max(x); y0 = y0.min(y); y1 = y1.max(y);
            let mut near = [usize::MAX; 4];
            if x > 0 { near[0] = j - 1; }
            if x < gw - 1 { near[1] = j + 1; }
            if y > 0 { near[2] = j - gw; }
            if y < gh - 1 { near[3] = j + gw; }
            for k in near { if k != usize::MAX && g[k] != 0 && seen[k] == 0 { seen[k] = 1; stack.push(k); } }
        }
        let (fw, fh, fnn) = (gw as f64, gh as f64, n as f64);
        out.push(Region {
            area: fnn / (fw * fh),
            x0: x0 as f64 / fw, x1: (x1 + 1) as f64 / fw, y0: y0 as f64 / fh, y1: (y1 + 1) as f64 / fh,
            cx: (sx as f64 / fnn + 0.5) / fw, cy: (sy as f64 / fnn + 0.5) / fh,
        });
    }
    out.sort_by(|a, b| b.area.partial_cmp(&a.area).unwrap_or(std::cmp::Ordering::Equal));
    out
}

fn num(s: &str) -> f64 { s.trim().parse().unwrap_or(f64::NAN) }

/// Batch protocol. In: photos separated by U+001E, each "ratio U+001F strokes",
/// strokes separated by ';', each "width,x,y,x,y…". Out: per photo
/// "coverage U+001F regions", regions separated by ';', each
/// "area,x0,x1,y0,y1,cx,cy".
pub fn mask_regions_protocol(input: &str) -> String {
    if input.is_empty() { return String::new(); }
    input.split('\u{1e}').map(|item| {
        let (ratio, strokes) = item.split_once('\u{1f}').unwrap_or((item, ""));
        let strokes: Vec<Stroke> = strokes.split(';').filter(|s| !s.is_empty()).map(|s| {
            let mut it = s.split(',');
            let width = it.next().map(num).unwrap_or(f64::NAN);
            Stroke { width, points: it.map(num).collect() }
        }).filter(|s| s.points.len() >= 2).collect();
        if strokes.is_empty() { return "0\u{1f}".to_string(); }
        let (g, gw, gh) = rasterize(&strokes, num(ratio));
        let coverage = g.iter().map(|v| *v as f64).sum::<f64>() / g.len() as f64;
        let regs = regions(&g, gw, gh).iter().map(|r| format!("{},{},{},{},{},{},{}", js(r.area), js(r.x0), js(r.x1), js(r.y0), js(r.y1), js(r.cx), js(r.cy))).collect::<Vec<_>>().join(";");
        format!("{}\u{1f}{}", js(coverage), regs)
    }).collect::<Vec<_>>().join("\u{1e}")
}

/// A number the way JS's Number() reads back exactly (shortest round-trip).
fn js(v: f64) -> String {
    if !v.is_finite() { return "0".into(); }
    let s = format!("{v:?}");
    match s.strip_suffix(".0") { Some(t) => t.to_string(), None => s }
}
