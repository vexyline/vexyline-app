import { graphLayoutNative } from '../../services/core/native';
/**
 * The Notebook graph for the graph view: which nodes to show, and where.
 *
 * shape(): entries (artifact nodes) that pass the filters, and the TERMS that
 *   link at least two of them (a term used by one entry links nothing) —
 *   the connections between your entries, not every keyword.
 * layout(): a small force simulation (links pull, all nodes push apart),
 *   capped in size and steps so it never freezes the app. Deterministic
 *   (seeded), so the picture doesn't jump between openings.
 */
export const MAX_NODES = 300;

export function shape(graph, visibleArtifactIds) {
  const visible = new Set(visibleArtifactIds);
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const artifactNodes = graph.nodes.filter(n => n.type === 'artifact' && visible.has(n.ref || n.owner));
  // Every node an entry produced carries the entry's id as OWNER (sections,
  // headings…): an edge from ANY of them to a shared term means the entry
  // uses that term — terms hang off sections, not only off the entry node.
  const entryNodeOf = new Map(artifactNodes.map(n => [n.owner || n.ref, n.id]));
  const ownerEntry = (id) => { const n = byId.get(id); return n ? entryNodeOf.get(n.owner) || null : null; };
  const isShared = (id) => { const n = byId.get(id); return !!n && n.type !== 'artifact' && !n.owner; };
  const usedBy = new Map();       // shared node → Set(entry node ids)
  const direct = [];              // entry ↔ entry relations
  for (const e of graph.edges) {
    // Weak keyword guesses (a frequent single word, confidence 0.4) would
    // connect unrelated notes through "current" or "coast": only topics,
    // code names, [[links]] and stated relations draw a link.
    if (e.relation === 'mentions' && e.confidence != null && e.confidence < 0.5) continue;
    const ea = ownerEntry(e.source); const eb = ownerEntry(e.target);
    if (ea && eb && ea !== eb) { direct.push({ a: ea, b: eb, relation: e.relation }); continue; }
    const [entry, other] = ea && isShared(e.target) ? [ea, e.target] : eb && isShared(e.source) ? [eb, e.source] : [null, null];
    if (!entry) continue;
    if (!usedBy.has(other)) usedBy.set(other, new Set());
    usedBy.get(other).add(entry);
  }
  // a term used by ONE entry links nothing — only shared ones are shown
  const terms = [...usedBy.entries()].filter(([, set]) => set.size >= 2)
    .sort((x, y) => y[1].size - x[1].size)
    .slice(0, Math.max(0, MAX_NODES - artifactNodes.length))
    .map(([id]) => byId.get(id));
  const nodes = [...artifactNodes.slice(0, MAX_NODES), ...terms];
  const links = [];
  const seen = new Set();
  const add = (a, b, relation) => {
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (a === b || seen.has(k)) return;
    seen.add(k); links.push({ a, b, relation });
  };
  for (const t of terms) usedBy.get(t.id).forEach(entry => add(entry, t.id, 'mentions'));
  direct.forEach(d => add(d.a, d.b, d.relation));
  return { nodes, links };
}

/**
 * Force layout, FAST: repulsion only between nodes in nearby grid cells
 * (≈O(n) per step instead of O(n²)), links pull, a weak pull to the centre.
 * Warm start: nodes with a previous position keep it (`prev`), new ones are
 * placed next to a neighbour — so a graph that changed a little settles in
 * a few steps and nothing jumps.
 */
/** The i-th cell of a square spiral: (0,0) (1,0) (1,1) (0,1) (-1,1) … */
export function spiral(i) {
  let x = 0; let y = 0; let dx = 1; let dy = 0; let len = 1; let walked = 0; let turns = 0;
  for (let s = 0; s < i; s += 1) {
    x += dx; y += dy; walked += 1;
    if (walked === len) { walked = 0; [dx, dy] = [-dy, dx]; turns += 1; if (turns % 2 === 0) len += 1; }
  }
  return [x, y];
}

function simulation({ nodes, links }, { width = 1000, height = 1000, prev = null } = {}) {
  const n = nodes.length;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const idx = new Map(nodes.map((node, i) => [node.id, i]));
  const L = links.map(l => [idx.get(l.a), idx.get(l.b)]).filter(([a, b]) => a != null && b != null);
  const adj = Array.from({ length: n }, () => []);
  L.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
  const P = new Array(n);
  let known = 0;
  nodes.forEach((node, i) => {
    const q = prev?.get(node.id);
    if (q) { P[i] = { x: q.x, y: q.y, vx: 0, vy: 0 }; known += 1; }
  });
  nodes.forEach((node, i) => {
    if (P[i]) return;
    const near = adj[i].map(j => P[j]).find(Boolean);
    // A square spiral around the centre (no trigonometry: the Rust core runs
    // the same arithmetic and must land on exactly the same numbers).
    const [sx, sy] = spiral(i);
    P[i] = near
      ? { x: near.x + (rnd() - 0.5) * 60, y: near.y + (rnd() - 0.5) * 60, vx: 0, vy: 0 }
      : { x: width / 2 + sx * 46, y: height / 2 + sy * 46, vx: 0, vy: 0 };
  });
  // Ideal spacing: wide enough that neighbours' labels do not overlap.
  const k = Math.sqrt((width * height) / Math.max(1, n)) * 0.85;
  const cell = k * 2;
  const warm = n ? known / n : 0;
  const total = !n ? 0 : warm > 0.95 ? 12 : warm > 0.6 ? 45 : Math.min(160, 60 + Math.round(Math.sqrt(n) * 6));
  const startT = warm > 0.6 ? 0.25 : 1;
  let s = 0;
  const step = () => {
    const t = startT * (1 - s / total);
    const grid = new Map();
    for (let i = 0; i < n; i += 1) {
      const key = `${Math.floor(P[i].x / cell)},${Math.floor(P[i].y / cell)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(i);
    }
    for (let i = 0; i < n; i += 1) {
      const cx = Math.floor(P[i].x / cell); const cy = Math.floor(P[i].y / cell);
      for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
        for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
          const bucket = grid.get(`${gx},${gy}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const dx = P[i].x - P[j].x; const dy = P[i].y - P[j].y;
            const d2 = dx * dx + dy * dy || 0.01;
            if (d2 > cell * cell) continue;
            const f = (k * k) / d2;
            P[i].vx += dx * f; P[i].vy += dy * f; P[j].vx -= dx * f; P[j].vy -= dy * f;
          }
        }
      }
    }
    for (const [a, b] of L) {
      const dx = P[a].x - P[b].x; const dy = P[a].y - P[b].y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const f = (d * d) / k / d;
      P[a].vx -= dx * f; P[a].vy -= dy * f; P[b].vx += dx * f; P[b].vy += dy * f;
    }
    const max = 40 * t + 1;
    for (const p of P) {
      p.vx += (width / 2 - p.x) * 0.01; p.vy += (height / 2 - p.y) * 0.01;
      const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
      const lim = Math.min(v, max) / v;
      p.x = Math.min(width - 20, Math.max(20, p.x + p.vx * lim));
      p.y = Math.min(height - 20, Math.max(20, p.y + p.vy * lim));
      p.vx = 0; p.vy = 0;
    }
    s += 1;
  };
  const positions = () => new Map(nodes.map((node, i) => [node.id, { x: P[i].x, y: P[i].y }]));
  return { step, positions, total, done: () => s >= total, at: () => s };
}

/** The Rust core's input (graph.rs): tab-separated; ids never contain tabs or newlines here. */
const safeId = (id) => String(id).replace(/[\t\n]/g, ' ');
export function layoutInput({ nodes, links }, { width = 1000, height = 1000, prev = null } = {}) {
  const lines = [`W\t${width}\t${height}`];
  for (const n of nodes) {
    const p = prev?.get(n.id);
    lines.push(p ? `N\t${safeId(n.id)}\t${p.x}\t${p.y}` : `N\t${safeId(n.id)}`);
  }
  for (const l of links) lines.push(`L\t${safeId(l.a)}\t${safeId(l.b)}`);
  return lines.join('\n');
}

/** Synchronous (small graphs, tests). */
export function layout(sh, opts = {}) {
  const sim = simulation(sh, opts);
  while (!sim.done()) sim.step();
  return sim.positions();
}

/**
 * The same, in slices of a few milliseconds: the screen stays responsive and
 * can show progress (onProgress(done, total)). Abort with signal.
 */
export async function layoutAsync(sh, { onProgress, signal, sliceMs = 8, ...opts } = {}) {
  // The Rust core does it off the JS thread, with the same result.
  const native = await graphLayoutNative(layoutInput(sh, opts));
  if (native && native.size === sh.nodes.length) { onProgress?.(1, 1); return native; }
  const sim = simulation(sh, opts);
  while (!sim.done()) {
    if (signal?.aborted) break;
    const until = Date.now() + sliceMs;
    while (!sim.done() && Date.now() < until) sim.step();
    onProgress?.(sim.at(), sim.total);
    await new Promise(r => setTimeout(r, 0));
  }
  return sim.positions();
}
