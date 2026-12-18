/**
 * The map engine's storage: maps, nodes and edges (migration v7).
 *
 * Nothing here knows what a node describes — builders (services/map/builders)
 * fill it, tools (injectors/maps) navigate it. The navigation primitives are
 * the progressive-disclosure steps from docs/plans/mapped-context.md:
 *
 *   overview(map)      the map's summary, node counts by type, top nodes
 *   find(map, query)   nodes by title/summary/keywords (FTS)
 *   open(node)         one node: its details, children, and related nodes
 *   pathTo(node)       zoom out: the chain of `contains` parents to the root
 *
 * Writes are REPLACE-style per map (a rebuild replaces the map's nodes and
 * edges in one transaction), so a builder is idempotent.
 */
import { queued, transaction } from './queue';

const now = () => new Date().toISOString();
// Map writes are derived data: they run in the database's background lane.
const BG = { label: 'maps', background: true };
const j = (v) => (v == null ? null : JSON.stringify(v));
const pj = (v) => { if (!v) return null; try { return JSON.parse(v); } catch { return null; } };

const node = (r) => r && ({
  id: r.id, mapId: r.map_id, type: r.type, title: r.title, summary: r.summary,
  keywords: r.keywords, contentRef: r.content_ref, lineFrom: r.line_from, lineTo: r.line_to,
  status: r.status, confidence: r.confidence, provenance: r.provenance, meta: pj(r.meta),
  updatedAt: r.updated_at,
});
const map = (r) => r && ({
  id: r.id, kind: r.kind, title: r.title, scopeId: r.scope_id, rootId: r.root_id,
  summary: r.summary, meta: pj(r.meta), createdAt: r.created_at, updatedAt: r.updated_at,
});

/** Replace a map wholesale: { map, nodes, edges }. */
export function saveMap({ map: m, nodes = [], edges = [] }) {
  const t = now();
  return transaction(async (db) => {
    await db.runAsync(
      `INSERT INTO maps (id, kind, title, scope_id, root_id, summary, meta, created_at, updated_at, deleted)
       VALUES (?,?,?,?,?,?,?,?,?,0)
       ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, title=excluded.title, scope_id=excluded.scope_id,
         root_id=excluded.root_id, summary=excluded.summary, meta=excluded.meta, updated_at=excluded.updated_at, deleted=0`,
      [m.id, m.kind, m.title || null, m.scopeId || null, m.rootId || null, m.summary || null, j(m.meta), t, t]);
    await db.runAsync('DELETE FROM map_nodes WHERE map_id = ? AND owner IS NOT NULL', [m.id]);
    await db.runAsync('DELETE FROM map_edges WHERE map_id = ?', [m.id]);
    await insertRows(db, m.id, nodes, edges, t);
    return { nodes: nodes.length, edges: edges.length };
  }, BG);
}

/**
 * Insert nodes and edges. A node with an `owner` belongs to that owner and is
 * replaced with it; a node WITHOUT one is SHARED (terms, packages, the map
 * root, conversations and assistants referenced from many places) — it is
 * upserted, never deleted by one owner's update.
 */
async function insertRows(db, mapId, nodes, edges, t) {
  for (const n of nodes) {
    const shared = !n.owner;
    await db.runAsync(
      `INSERT ${shared ? 'OR IGNORE' : 'OR REPLACE'} INTO map_nodes (id, map_id, type, title, summary, keywords, content_ref,
         line_from, line_to, status, confidence, provenance, meta, owner, updated_at, deleted)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      [n.id, n.mapId || mapId, n.type, String(n.title || n.id).slice(0, 300), n.summary ? String(n.summary).slice(0, 1000) : null,
        n.keywords || null, n.contentRef || null, n.lineFrom ?? null, n.lineTo ?? null,
        n.status || null, n.confidence ?? null, n.provenance || null, j(n.meta), n.owner || null, t]);
  }
  for (const e of edges) {
    await db.runAsync(
      `INSERT OR REPLACE INTO map_edges (id, map_id, source, relation, target, confidence, provenance, owner, updated_at, deleted)
       VALUES (?,?,?,?,?,?,?,?,?,0)`,
      [`${e.source}|${e.relation}|${e.target}`, mapId, e.source, e.relation, e.target, e.confidence ?? null, e.provenance || null, e.owner || null, t]);
  }
}

/**
 * INCREMENTAL UPDATE: replace exactly one owner's rows (a file after an
 * edit, an artefact after a change, a new message) in one transaction.
 * Other owners' rows are untouched — not rewritten, not re-timestamped.
 * Relations INTO this owner from other owners go through shared nodes
 * (terms, stable ids without line numbers), so they stay valid.
 * Pass nodes/edges = [] to remove the owner (a deleted file or entry).
 */
export function replaceOwned(mapId, owner, { nodes = [], edges = [] } = {}) {
  const t = now();
  return transaction(async (db) => {
    // Shared nodes this owner pointed at: after the update, any of them that
    // nothing points at any more is removed. Scoped to these ids — not a scan
    // of the whole map (that scan was a measurable stall on big projects).
    const touched = (await db.getAllAsync(
      `SELECT DISTINCT target AS id FROM map_edges WHERE map_id = ? AND owner = ?
         AND (target LIKE 'term:%' OR target LIKE '%:package:%')`, [mapId, owner])).map(r => r.id);
    await db.runAsync('DELETE FROM map_nodes WHERE map_id = ? AND owner = ?', [mapId, owner]);
    await db.runAsync('DELETE FROM map_edges WHERE map_id = ? AND owner = ?', [mapId, owner]);
    await insertRows(db, mapId,
      nodes.map(n => (n.owner === undefined ? { ...n, owner } : n)),
      edges.map(e => ({ ...e, owner })), t);
    for (const id of touched) {
      const used = await db.getFirstAsync('SELECT 1 FROM map_edges WHERE target = ? OR source = ? LIMIT 1', [id, id]);
      if (!used) await db.runAsync('DELETE FROM map_nodes WHERE id = ? AND owner IS NULL', [id]);
    }
    await db.runAsync('UPDATE maps SET updated_at = ? WHERE id = ?', [t, mapId]);
    return { nodes: nodes.length, edges: edges.length };
  }, { label: 'maps', background: true });
}

/**
 * Save a whole built map AS PIECES: the map row, then one small transaction
 * per owner, each in the background lane — so a reply's database reads can
 * run between them instead of waiting for one giant transaction (a zip of
 * a few thousand files was a multi-second stall).
 */
export async function saveMapInPieces({ map: m, nodes = [], edges = [] }, { onProgress } = {}) {
  await saveMapRow(m);
  const byOwner = new Map();
  const bucket = (o) => { if (!byOwner.has(o)) byOwner.set(o, { nodes: [], edges: [] }); return byOwner.get(o); };
  const shared = nodes.filter(n => !n.owner);
  nodes.filter(n => n.owner).forEach(n => bucket(n.owner).nodes.push(n));
  edges.forEach(e => bucket(e.owner || '__skeleton').edges.push(e));
  // Shared nodes go with the first owner that references them.
  const sharedIds = new Map(shared.map(n => [n.id, n]));
  const owners = [...byOwner.keys()];
  let i = 0;
  for (const o of owners) {
    const part = byOwner.get(o);
    const need = part.edges.map(e => e.target).concat(part.edges.map(e => e.source)).filter(id => sharedIds.has(id));
    const extra = [...new Set(need)].map(id => sharedIds.get(id));
    await replaceOwned(m.id, o, { nodes: [...part.nodes, ...extra], edges: part.edges });
    i += 1;
    onProgress?.(i / owners.length);
  }
  return { owners: owners.length };
}

/** Owners present in a map (to sync: what is new, what is gone). */
export const ownersOf = (mapId) => queued(async db => (await db.getAllAsync(
  'SELECT DISTINCT owner FROM map_nodes WHERE map_id = ? AND owner IS NOT NULL', [mapId])).map(r => r.owner), { label: 'maps', background: true });

/** Signatures of a map's owners in ONE read (sync compares against these). */
export const ownerSignatures = (mapId, type) => queued(async db => new Map((await db.getAllAsync(
  'SELECT owner, meta FROM map_nodes WHERE map_id = ? AND type = ? AND owner IS NOT NULL', [mapId, type]))
  .map(r => [r.owner, pj(r.meta)?.sig || null])), { label: 'maps', background: true });

/** Upsert just the map row (summary/meta), without touching nodes. */
export function saveMapRow(m) {
  const t = now();
  return queued(db => db.runAsync(
    `INSERT INTO maps (id, kind, title, scope_id, root_id, summary, meta, created_at, updated_at, deleted)
     VALUES (?,?,?,?,?,?,?,?,?,0)
     ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, title=excluded.title, scope_id=excluded.scope_id,
       root_id=excluded.root_id, summary=excluded.summary, meta=excluded.meta, updated_at=excluded.updated_at, deleted=0`,
    [m.id, m.kind, m.title || null, m.scopeId || null, m.rootId || null, m.summary || null, j(m.meta), t, t]), { label: 'maps', background: true });
}

/** Shared nodes nobody links to any more (a term whose last use was edited away). */
export const collectOrphans = () => queued(db => db.runAsync(
  `DELETE FROM map_nodes WHERE owner IS NULL AND type IN ('term', 'package')
     AND id NOT IN (SELECT source FROM map_edges) AND id NOT IN (SELECT target FROM map_edges)`), { label: 'maps', background: true });

export const listMaps = ({ kind = null, scopeId = null } = {}) => queued(async db => (await db.getAllAsync(
  `SELECT * FROM maps WHERE deleted = 0 ${kind ? 'AND kind = ?' : ''} ${scopeId ? 'AND (scope_id = ? OR scope_id IS NULL)' : ''}
   ORDER BY updated_at DESC`,
  [kind, scopeId].filter(Boolean))).map(map));

export const getMap = (id) => queued(async db => map(await db.getFirstAsync('SELECT * FROM maps WHERE id = ? AND deleted = 0', [id])));
export const getNode = (id) => queued(async db => node(await db.getFirstAsync('SELECT * FROM map_nodes WHERE id = ? AND deleted = 0', [id])));

/** Summary, counts by type, and the root's direct children. */
export function overview(mapId, { limit = 25 } = {}) {
  return queued(async (db) => {
    const m = map(await db.getFirstAsync('SELECT * FROM maps WHERE id = ? AND deleted = 0', [mapId]));
    if (!m) return null;
    const counts = await db.getAllAsync(
      'SELECT type, COUNT(*) n FROM map_nodes WHERE map_id = ? AND deleted = 0 GROUP BY type ORDER BY n DESC', [mapId]);
    const top = m.rootId ? (await db.getAllAsync(
      `SELECT n.* FROM map_edges e JOIN map_nodes n ON n.id = e.target
       WHERE e.source = ? AND e.relation = 'contains' AND e.deleted = 0 AND n.deleted = 0
       ORDER BY n.type, n.title LIMIT ?`, [m.rootId, limit])).map(node) : [];
    return { map: m, counts: Object.fromEntries(counts.map(c => [c.type, c.n])), top };
  });
}

/** Nodes matching a query (FTS over title, summary, keywords); optional type. */
const ON_WEB = (() => { try { return require('react-native').Platform.OS === 'web'; } catch { return false; } })();

export function find(mapId, query, { type = null, limit = 20 } = {}) {
  // Latin, Cyrillic, CJK — no \p{L}: not guaranteed on Hermes.
  const terms = (String(query || '').toLowerCase().match(/[a-z0-9_\u00c0-\u024f\u0400-\u04ff\u4e00-\u9fff]{2,}/g) || []).slice(0, 8);
  if (!terms.length) return Promise.resolve([]);
  const match = terms.map(t => `"${t.replace(/"/g, '')}"*`).join(' OR ');
  // The map's own nodes AND the shared topic/term nodes this map links to
  // (terms live in the shared terms map, so "Humboldt Current" was never
  // found by searching the Notebook).
  // The web build has no FTS5 (round 64): the same search by LIKE on the same three columns.
  if (ON_WEB) {
    const like = terms.map(() => '(n.title LIKE ? OR n.summary LIKE ? OR n.keywords LIKE ?)').join(' OR ');
    return queued(async db => (await db.getAllAsync(
      `SELECT n.* FROM map_nodes n WHERE (${like}) AND n.deleted = 0 ${type ? 'AND n.type = ?' : ''}
         AND (n.map_id = ? OR n.id IN (SELECT target FROM map_edges WHERE map_id = ? AND deleted = 0)) LIMIT ?`,
      [...terms.flatMap(t => [`%${t}%`, `%${t}%`, `%${t}%`]), ...(type ? [type] : []), mapId, mapId, limit])).map(node));
  }
  return queued(async db => (await db.getAllAsync(
    `SELECT n.* FROM map_nodes_fts f JOIN map_nodes n ON n.rowid = f.rowid
     WHERE map_nodes_fts MATCH ? AND n.deleted = 0 ${type ? 'AND n.type = ?' : ''}
       AND (n.map_id = ? OR n.id IN (SELECT target FROM map_edges WHERE map_id = ? AND deleted = 0))
     ORDER BY bm25(map_nodes_fts, 5.0, 1.0, 2.0) LIMIT ?`,
    [match, ...(type ? [type] : []), mapId, mapId, limit])).map(node));
}

/** A node with what it contains and what it relates to (both directions). */
export function open(nodeId, { limit = 40 } = {}) {
  return queued(async (db) => {
    const n = node(await db.getFirstAsync('SELECT * FROM map_nodes WHERE id = ? AND deleted = 0', [nodeId]));
    if (!n) return null;
    const out = await db.getAllAsync(
      `SELECT e.relation, n.* FROM map_edges e JOIN map_nodes n ON n.id = e.target
       WHERE e.source = ? AND e.deleted = 0 AND n.deleted = 0 ORDER BY e.relation, n.title LIMIT ?`, [nodeId, limit]);
    const inc = await db.getAllAsync(
      `SELECT e.relation, n.* FROM map_edges e JOIN map_nodes n ON n.id = e.source
       WHERE e.target = ? AND e.deleted = 0 AND n.deleted = 0 ORDER BY e.relation, n.title LIMIT ?`, [nodeId, limit]);
    return {
      node: n,
      children: out.filter(r => r.relation === 'contains').map(node),
      outgoing: out.filter(r => r.relation !== 'contains').map(r => ({ relation: r.relation, node: node(r) })),
      incoming: inc.filter(r => r.relation !== 'contains').map(r => ({ relation: r.relation, node: node(r) })),
      parent: node(inc.find(r => r.relation === 'contains')),
    };
  });
}

/** Zoom out: `contains` parents up to the root. */
export async function pathTo(nodeId, { max = 12 } = {}) {
  const chain = [];
  let id = nodeId;
  for (let i = 0; i < max && id; i++) {
    const parent = await queued(async db => node(await db.getFirstAsync(
      `SELECT n.* FROM map_edges e JOIN map_nodes n ON n.id = e.source
       WHERE e.target = ? AND e.relation = 'contains' AND e.deleted = 0 LIMIT 1`, [id])));
    if (!parent) break;
    chain.unshift(parent);
    id = parent.id;
  }
  return chain;
}

export const deleteMap = (id) => transaction(async (db) => {
  await db.runAsync('UPDATE maps SET deleted = 1, updated_at = ? WHERE id = ?', [now(), id]);
  await db.runAsync('DELETE FROM map_nodes WHERE map_id = ?', [id]);
  await db.runAsync('DELETE FROM map_edges WHERE map_id = ?', [id]);
});

/** Every file node of a map (paths for a rebuild). */
export const fileNodes = (mapId) => queued(async db => (await db.getAllAsync(
  "SELECT * FROM map_nodes WHERE map_id = ? AND type = 'file' AND deleted = 0", [mapId])).map(node));

// ── Graph queries (across maps: shared term nodes connect them) ─────────────

async function edgesOf(db, ids, relations) {
  if (!ids.length) return [];
  const marks = ids.map(() => '?').join(',');
  const rel = relations?.length ? ` AND relation IN (${relations.map(() => '?').join(',')})` : '';
  return db.getAllAsync(
    `SELECT source, relation, target FROM map_edges WHERE deleted = 0 AND (source IN (${marks}) OR target IN (${marks}))${rel}`,
    [...ids, ...ids, ...(relations || [])]);
}

/**
 * Everything within `hops` of a node, any direction, optionally only some
 * relations. → [{ node, hops, via: [{relation, dir}] }]  nearest first.
 * Terms are passed THROUGH (they are how maps meet) but not listed as results.
 */
export function neighbors(nodeId, { hops = 2, relations = null, limit = 30 } = {}) {
  return queued(async (db) => {
    const seen = new Map([[nodeId, { hops: 0, via: [] }]]);
    let frontier = [nodeId];
    for (let h = 1; h <= hops && frontier.length; h++) {
      const rows = await edgesOf(db, frontier, relations);
      const next = [];
      for (const r of rows) {
        const from = frontier.includes(r.source) ? r.source : r.target;
        const to = from === r.source ? r.target : r.source;
        if (seen.has(to)) continue;
        seen.set(to, { hops: h, via: [...seen.get(from).via, { relation: r.relation, dir: from === r.source ? '→' : '←' }] });
        next.push(to);
      }
      frontier = next.slice(0, 400);
    }
    seen.delete(nodeId);
    const ids = [...seen.keys()];
    if (!ids.length) return [];
    const marks = ids.map(() => '?').join(',');
    const rows = await db.getAllAsync(`SELECT * FROM map_nodes WHERE id IN (${marks}) AND deleted = 0`, ids);
    // Names are passed through, not listed — unless reached by a STATED
    // relation ("A --cools--> B"): then the concept IS the answer.
    const plumbing = new Set(['mentions', 'defines', 'calls', 'states']);
    return rows.map(node)
      .filter(n => n.type !== 'term' || !plumbing.has(seen.get(n.id).via.slice(-1)[0]?.relation))
      .map(n => ({ node: n, ...seen.get(n.id) }))
      .sort((a, b) => a.hops - b.hops).slice(0, limit);
  });
}

/** Shortest chain of relations between two nodes (any maps), or null. */
export function shortestPath(fromId, toId, { maxHops = 5 } = {}) {
  return queued(async (db) => {
    const prev = new Map([[fromId, null]]);
    let frontier = [fromId];
    for (let h = 0; h < maxHops && frontier.length && !prev.has(toId); h++) {
      const rows = await edgesOf(db, frontier, null);
      const next = [];
      for (const r of rows) {
        const from = frontier.includes(r.source) ? r.source : r.target;
        const to = from === r.source ? r.target : r.source;
        if (prev.has(to)) continue;
        prev.set(to, { from, relation: r.relation, dir: from === r.source ? '→' : '←' });
        next.push(to);
      }
      frontier = next.slice(0, 600);
    }
    if (!prev.has(toId)) return null;
    const steps = [];
    for (let cur = toId; prev.get(cur); cur = prev.get(cur).from) steps.unshift({ id: cur, ...prev.get(cur) });
    const ids = [fromId, ...steps.map(s => s.id)];
    const marks = ids.map(() => '?').join(',');
    const byId = new Map((await db.getAllAsync(`SELECT * FROM map_nodes WHERE id IN (${marks})`, ids)).map(r => [r.id, node(r)]));
    return { start: byId.get(fromId), steps: steps.map(s => ({ relation: s.relation, dir: s.dir, node: byId.get(s.id) })) };
  });
}

/**
 * Who defines, uses and mentions a term — across every map — plus the
 * relations STATED between this name and others ("A --cools--> B").
 */
export function termUsage(termId) {
  return queued(async (db) => {
    const rows = await db.getAllAsync(
      `SELECT e.relation, n.* FROM map_edges e JOIN map_nodes n ON n.id = e.source
       WHERE e.target = ? AND e.deleted = 0 AND n.deleted = 0 ORDER BY e.relation, n.title LIMIT 200`, [termId]);
    const by = {};
    const stated = [];
    rows.forEach((r) => {
      if (r.type === 'term') stated.push({ dir: '←', relation: r.relation, node: node(r) });
      else (by[r.relation] = by[r.relation] || []).push(node(r));
    });
    const out = await db.getAllAsync(
      `SELECT e.relation, n.* FROM map_edges e JOIN map_nodes n ON n.id = e.target
       WHERE e.source = ? AND n.type = 'term' AND e.deleted = 0 ORDER BY e.relation LIMIT 100`, [termId]);
    out.forEach(r => stated.push({ dir: '→', relation: r.relation, node: node(r) }));
    by.__stated = stated;
    return by;
  });
}

/** Row counts per owner (diagnostics and tests). */
export const rowsOf = (mapId) => queued(db => db.getAllAsync(
  'SELECT id, owner, updated_at FROM map_nodes WHERE map_id = ? ORDER BY id', [mapId]));


/**
 * A whole map as a graph, for drawing: nodes (id, type, title, owner,
 * content_ref) and the relations between them. Bounded (limit nodes).
 */
export function graphOf(mapId, { limit = 400 } = {}) {
  return queued(async (db) => {
    // EVERY entry node first, then the rest (sections, shared topics/terms)
    // up to the limit. One LIMIT over all of them used to cut entries at
    // random once a Notebook had many sections: an open folder's entries
    // were often simply not in the result, so its graph was empty.
    const entries = await db.getAllAsync(
      `SELECT id, type, title, owner, content_ref AS ref FROM map_nodes
       WHERE deleted = 0 AND map_id = ? AND type = 'artifact'`, [mapId]);
    const rest = await db.getAllAsync(
      `SELECT id, type, title, owner, content_ref AS ref FROM map_nodes
       WHERE deleted = 0 AND type != 'artifact' AND (map_id = ? OR id IN (SELECT target FROM map_edges WHERE map_id = ? AND deleted = 0))
       LIMIT ?`, [mapId, mapId, Math.max(limit, 6000)]);
    const nodes = [...entries, ...rest];
    const ids = new Set(nodes.map(n => n.id));
    const edges = (await db.getAllAsync(
      'SELECT source, relation, target, confidence FROM map_edges WHERE map_id = ? AND deleted = 0', [mapId]))
      .filter(e => ids.has(e.source) && ids.has(e.target));
    return { nodes, edges };
  }, { label: 'map-graph', background: true });
}

// ── Code navigation (services/map/codeContext.js) ───────────────────────────

const marksOf = (a) => a.map(() => '?').join(',');

/** Raw edges out of these nodes (targets may not exist: dangling = unresolved). */
export function edgesFrom(ids, relations = null) {
  if (!ids?.length) return Promise.resolve([]);
  const rel = relations?.length ? ` AND relation IN (${marksOf(relations)})` : '';
  return queued(db => db.getAllAsync(
    `SELECT source, relation, target, provenance FROM map_edges WHERE deleted = 0 AND source IN (${marksOf(ids)})${rel}`,
    [...ids, ...(relations || [])]));
}

/** Raw edges into these nodes. */
export function edgesInto(ids, relations = null) {
  if (!ids?.length) return Promise.resolve([]);
  const rel = relations?.length ? ` AND relation IN (${marksOf(relations)})` : '';
  return queued(db => db.getAllAsync(
    `SELECT source, relation, target, provenance FROM map_edges WHERE deleted = 0 AND target IN (${marksOf(ids)})${rel}`,
    [...ids, ...(relations || [])]));
}

/** Nodes by id → Map id → node (missing ids are simply absent). */
export function nodesById(ids) {
  const list = [...new Set((ids || []).filter(Boolean))];
  if (!list.length) return Promise.resolve(new Map());
  return queued(async db => new Map((await db.getAllAsync(
    `SELECT * FROM map_nodes WHERE deleted = 0 AND id IN (${marksOf(list)})`, list)).map(r => [r.id, node(r)])));
}

/** Code symbols of one file, in source order. */
export const symbolsOfFile = (mapId, path) => queued(async db => (await db.getAllAsync(
  `SELECT * FROM map_nodes WHERE map_id = ? AND content_ref = ? AND deleted = 0
     AND type IN ('function','method','class','type','variable','module','macro')
   ORDER BY line_from, id`, [mapId, path])).map(node));

/** Symbols by exact name or qualified name, across one map (or all project maps). */
export const symbolsNamed = (name, { mapId = null, limit = 20 } = {}) => queued(async db => (await db.getAllAsync(
  `SELECT * FROM map_nodes WHERE deleted = 0 AND title = ? ${mapId ? 'AND map_id = ?' : ''}
     AND type IN ('function','method','class','type','variable','module','macro')
   ORDER BY map_id, content_ref LIMIT ?`, [String(name).split(/[.:]+/).pop(), ...(mapId ? [mapId] : []), limit])).map(node));
