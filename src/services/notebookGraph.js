/**
 * The Notebook graph, CACHED: map sync + read + shape + layout happen once
 * per change of the Notebook or of the filters, and are prepared in the
 * background when the Notebook opens — so the graph button opens instantly.
 */
import { syncNotebook } from './map';
import { graphOf } from '../db/maps';
import { NOTEBOOK_MAP } from './map/builders/notebook';
import { File, Paths } from 'expo-file-system';
import { shape, layoutAsync } from '../features/notebook/graphLayout';

// Room enough to spread a few hundred nodes so labels stay readable.
export const WORLD = 2400;
let raw = null;            // { sig, graph }
const drawnCache = new Map();   // key → drawn

const sigOf = (artifacts) => `${artifacts.length}:${artifacts.reduce((h, a) => (h * 31 + (a.id.length + String(a.title || '').length + (a.updatedAt || a.createdAt || '').length)) | 0, 7)}`;

/**
 * The raw map for these entries — STALE-WHILE-REVALIDATE. What is already
 * stored is drawn at once; the sync (which may remap many entries, e.g.
 * after a builder upgrade) runs behind it and, if the map changed, the
 * screen is told to redraw (onNotebookGraphChange). Nothing waits for it.
 */
const listeners = new Set();
let syncing = null;
export const onNotebookGraphChange = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };

function revalidate(sig) {
  if (syncing) return syncing;
  syncing = (async () => {
    listeners.forEach(cb => cb('updating'));
    const r = await syncNotebook().catch(() => ({ changed: 0, removed: 0 }));
    if (r.changed || r.removed || !raw?.graph?.nodes?.length) {
      const graph = await graphOf(NOTEBOOK_MAP, { limit: 800 }).catch(() => null);
      if (graph) { raw = { sig, graph }; drawnCache.clear(); listeners.forEach(cb => cb('changed')); }
    } else if (raw) raw = { ...raw, sig };
  })().finally(() => { syncing = null; listeners.forEach(cb => cb('idle')); });
  return syncing;
}

async function rawGraph(artifacts) {
  const sig = sigOf(artifacts);
  if (raw?.sig === sig) return raw.graph;
  // Draw what is stored now; bring it up to date behind the screen.
  const stored = raw?.graph || await graphOf(NOTEBOOK_MAP, { limit: 800 }).catch(() => ({ nodes: [], edges: [] }));
  if (!stored.nodes.length) {
    await revalidate(sig);            // nothing stored yet (first open ever): the skeleton shows meanwhile
    return raw?.graph || stored;
  }
  if (raw?.graph !== stored) { raw = { sig: `stale:${sig}`, graph: stored }; drawnCache.clear(); }
  revalidate(sig);
  return stored;
}

// Positions survive restarts: the first open after a launch is a warm start
// (a few layout steps), not a fresh simulation.
const POS_FILE = 'notebook-graph-positions-v2.json';   // v2: the larger world (old positions were packed tight)
let positions = null;           // Map id → { x, y }
let saveTimer = null;
function loadPositions() {
  if (positions) return positions;
  positions = new Map();
  try {
    const f = new File(Paths.document, POS_FILE);
    if (f.exists) Object.entries(JSON.parse(f.textSync())).forEach(([id, p]) => positions.set(id, p));
  } catch { /* first run, or unreadable: lay out fresh */ }
  return positions;
}
function savePositions() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const f = new File(Paths.document, POS_FILE);
      if (!f.exists) f.create();
      const out = {};
      positions.forEach((p, id) => { out[id] = { x: Math.round(p.x), y: Math.round(p.y) }; });
      f.write(JSON.stringify(out));
    } catch { /* positions are a cache */ }
  }, 800);
}

/**
 * Nodes, links, positions, degrees and a hit-test grid for the visible
 * entries. `onProgress(stage, done, total)`: 'read' | 'layout'.
 */
export async function notebookGraph(artifacts, visibleIds, { onProgress, signal } = {}) {
  onProgress?.('read', 0, 1);
  const graph = await rawGraph(artifacts);
  const key = [...visibleIds].sort().join(',');
  if (drawnCache.has(key)) return drawnCache.get(key);
  const sh = shape(graph, visibleIds);
  const prev = loadPositions();
  const pos = await layoutAsync(sh, { width: WORLD, height: WORLD, prev, signal, onProgress: (d, t) => onProgress?.('layout', d, t) });
  pos.forEach((p, id) => prev.set(id, p));
  savePositions();
  const degree = new Map();
  const neighbors = new Map();
  sh.links.forEach((l) => {
    degree.set(l.a, (degree.get(l.a) || 0) + 1); degree.set(l.b, (degree.get(l.b) || 0) + 1);
    if (!neighbors.has(l.a)) neighbors.set(l.a, new Set());
    if (!neighbors.has(l.b)) neighbors.set(l.b, new Set());
    neighbors.get(l.a).add(l.b); neighbors.get(l.b).add(l.a);
  });
  // Tap → node in O(1): nodes bucketed by 48-unit cells.
  const grid = new Map();
  sh.nodes.forEach((n) => {
    const p = pos.get(n.id); if (!p) return;
    const k = `${Math.floor(p.x / 48)},${Math.floor(p.y / 48)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(n.id);
  });
  const drawn = { ...sh, pos, degree, neighbors, grid, byId: new Map(sh.nodes.map(n => [n.id, n])) };
  if (drawnCache.size > 8) drawnCache.clear();
  drawnCache.set(key, drawn);
  return drawn;
}

/** The node under a world point (within `radius`), or null. */
export function nodeAt(drawn, x, y, radius = 26) {
  let best = null; let bestD = radius * radius;
  const cx = Math.floor(x / 48); const cy = Math.floor(y / 48);
  for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
    for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
      for (const id of drawn.grid.get(`${gx},${gy}`) || []) {
        const p = drawn.pos.get(id);
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bestD) { bestD = d; best = id; }
      }
    }
  }
  return best;
}

/** Is the map being brought up to date right now? */
export const isNotebookGraphUpdating = () => !!syncing;

/** Warm it in the background (the Notebook calls this after it opens). */
// It runs in the background, so it may wait for the sync: the screen then
// opens on an up-to-date drawing. (Opening the screen itself never waits.)
export const warmNotebookGraph = async (artifacts) => {
  const ids = artifacts.map(a => a.id);
  try {
    await notebookGraph(artifacts, ids);
    if (syncing) { await syncing; await notebookGraph(artifacts, ids); }
  } catch { /* the screen builds it on demand */ }
};
export const cachedNotebookGraph = (artifacts, visibleIds) => {
  // A slightly stale drawing beats an empty screen: the change event redraws it.
  if (!raw) return null;
  return drawnCache.get([...visibleIds].sort().join(',')) || null;
};
