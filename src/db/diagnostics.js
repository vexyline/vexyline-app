/**
 * Read-only statistics about the app's own machinery, for Settings → Under
 * the hood. Every figure comes from a table the system already keeps; nothing
 * here is stored for its own sake.
 */
import { queued } from './queue';

const n = (r) => r?.n || 0;
const parse = (v) => { if (!v) return null; try { return JSON.parse(v); } catch { return null; } };

/**
 * Maps: totals, and only the LARGEST maps (one map per conversation made
 * "all maps" a long, slow list). More come a page at a time: mapPage().
 */
export const mapPage = (offset = 0, limit = 8) => queued(async (db) => db.getAllAsync(
  `SELECT m.id, m.kind, m.title, COALESCE(nc.c, 0) AS nodes, COALESCE(ec.c, 0) AS edges
   FROM maps m
   LEFT JOIN (SELECT map_id, COUNT(*) c FROM map_nodes GROUP BY map_id) nc ON nc.map_id = m.id
   LEFT JOIN (SELECT map_id, COUNT(*) c FROM map_edges GROUP BY map_id) ec ON ec.map_id = m.id
   WHERE m.deleted = 0 ORDER BY nodes DESC, m.title LIMIT ? OFFSET ?`, [limit, offset]), { label: 'diagnostics' });

export const mapStats = (top = 8) => queued(async (db) => {
  const count = n(await db.getFirstAsync('SELECT COUNT(*) n FROM maps WHERE deleted = 0'));
  const nodes = n(await db.getFirstAsync('SELECT COUNT(*) n FROM map_nodes'));
  const edges = n(await db.getFirstAsync('SELECT COUNT(*) n FROM map_edges'));
  const terms = n(await db.getFirstAsync("SELECT COUNT(*) n FROM map_nodes WHERE type = 'term'"));
  const relations = await db.getAllAsync('SELECT relation, COUNT(*) n FROM map_edges GROUP BY relation ORDER BY n DESC LIMIT 12');
  return { count, nodes, edges, terms, relations, top };
}, { label: 'diagnostics' }).then(async (s) => ({ ...s, maps: await mapPage(0, s.top) }));

/** Memory: facts by state, notes, research cache, the search index. */
export const memoryStats = () => queued(async (db) => {
  const facts = await db.getAllAsync('SELECT state, COUNT(*) n FROM context_facts GROUP BY state');
  const notes = n(await db.getFirstAsync('SELECT COUNT(*) n FROM assistant_memory'));
  const cache = n(await db.getFirstAsync('SELECT COUNT(*) n FROM tool_cache'));
  const docs = n(await db.getFirstAsync('SELECT COUNT(*) n FROM rag_documents'));
  const chunks = n(await db.getFirstAsync('SELECT COUNT(*) n FROM rag_chunks'));
  return { facts: Object.fromEntries(facts.map(f => [f.state, f.n])), notes, cache, docs, chunks };
}, { label: 'diagnostics' });

/**
 * Recent replies' timelines, grouped by provider: where time goes on
 * average. Only replies recorded with a timeline (this version onward).
 */
export const replyStats = (limit = 40) => queued(async (db) => {
  const rows = await db.getAllAsync(
    `SELECT provider, model, pointers, usage, created_at FROM context_snapshots
     ORDER BY created_at DESC LIMIT ?`, [limit]);
  const groups = new Map();
  for (const r of rows) {
    const t = parse(r.pointers)?.timeline;
    if (!t) continue;
    const key = `${r.provider || '?'} · ${r.model || '?'}`;
    const g = groups.get(key) || { key, count: 0, prepare: [], firstWords: [], total: [], background: [], buffered: 0, calls: 0 };
    g.count += 1;
    if (t.prepareMs != null) g.prepare.push(t.prepareMs);
    if (t.prepareBackgroundMs != null) g.background.push(t.prepareBackgroundMs);
    if (t.rounds?.[0]?.toFirstChunkMs != null) g.firstWords.push(t.rounds[0].toFirstChunkMs);
    g.total.push(t.totalMs);
    g.calls += t.rounds?.length || 0;
    if (t.rounds?.some(x => x.buffered)) g.buffered += 1;
    groups.set(key, g);
  }
  const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  return [...groups.values()].map(g => ({
    key: g.key, count: g.count,
    prepareMs: med(g.prepare), backgroundMs: med(g.background), firstWordsMs: med(g.firstWords), totalMs: med(g.total),
    callsPerReply: g.count ? +(g.calls / g.count).toFixed(1) : 0, buffered: g.buffered,
  }));
}, { label: 'diagnostics' });

/**
 * One assistant, from its replies' records: how many, how fast (median, and
 * how much of it was the provider), tokens used, models, tools it leans on.
 */
export const assistantStats = (assistantId, limit = 200) => queued(async (db) => {
  const rows = await db.getAllAsync(
    `SELECT provider, model, pointers, usage FROM context_snapshots
     WHERE assistant_id = ? ORDER BY created_at DESC LIMIT ?`, [assistantId, limit]);
  const totals = [];
  const firstWords = [];
  let inTok = 0;
  let outTok = 0;
  const models = new Map();
  const tools = new Map();
  for (const r of rows) {
    const p = parse(r.pointers) || {};
    const u = parse(r.usage) || {};
    inTok += u.promptTokens || 0;
    outTok += u.completionTokens || 0;
    if (p.timeline?.totalMs) totals.push(p.timeline.totalMs);
    if (p.timeline?.rounds?.[0]?.toFirstChunkMs != null) firstWords.push(p.timeline.rounds[0].toFirstChunkMs);
    if (r.model) models.set(r.model, (models.get(r.model) || 0) + 1);
    (p.tools || []).forEach(tl => tools.set(tl.name, (tools.get(tl.name) || 0) + 1));
  }
  const med = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ name: k, count: v }));
  return {
    replies: rows.length, medianMs: med(totals), firstWordsMs: med(firstWords),
    tokensIn: inTok, tokensOut: outTok, models: top(models, 3), tools: top(tools, 5),
  };
}, { label: 'diagnostics' });
