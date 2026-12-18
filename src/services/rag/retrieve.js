/**
 * Scoped hybrid search.
 *
 * SCOPE IS EXPLICIT. Every search names what it may read: corpora, artifact
 * ids, the assistant's own notebook entries, or one room's documents. An
 * empty scope returns nothing — never "every document on the phone" — so a
 * bug cannot quietly expose another room's files.
 *
 * TWO RANKINGS, FUSED BY RANK.
 *   keywords  FTS5 over title/heading/text, ordered by BM25 (title and
 *             heading weigh more than body). Always available.
 *   meaning   cosine against stored vectors, only for chunks embedded by the
 *             CURRENT embedder (see embed.js). Skipped when none is assigned
 *             or the query embedding times out.
 * Reciprocal rank fusion combines them: score = Σ 1 / (K + rank). BM25 and
 * cosine are on incomparable scales; ranks need no calibration, which is why
 * this is the right first fusion and a weighted sum of raw scores is not.
 *
 * COVERAGE GATE. An OR'd keyword query matches a chunk on a single common
 * word. A keyword-only hit must contain at least a third of the query's
 * distinct terms, or it's dropped. This is what stops "translate hello into
 * Spanish" from dragging three pages of the manual into the prompt.
 */
import { queued } from '../../db/queue';
import { currentEmbedder, embedQuery, fromBytes, cosine } from './embed';
import { artifactDocId } from './ingest';

const RRF_K = 60;
const CANDIDATES = 40;
const MIN_COVERAGE = 0.34;
const MIN_COSINE = 0.25;

const STOP = new Set((
  'the and for with that this from have what how can you your are was were will would should could '
  + 'does did not but all any about into over than then them they their there here when where which '
  + 'who why also just more most some such only very want need its it\'s i\'m please tell know'
).split(' '));

const WORD = /[a-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff]{3,}/g;
// Crude, but it must map singular and plural to the same stem: "proxies" and
// "proxy" both → "proxy" (the -ies rule), "providers" → "provider".
const stem = (w) => {
  if (w.length <= 4) return w;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  return w.replace(/(ing|ed|es|s)$/, '');
};

/** Raw query words, lowercased, stop words removed. Input for FTS. */
// The app calls them rooms; people still say conversation. One term, not
// two, so a question's coverage of a passage is not diluted.
const SYNONYMS = { conversation: 'room', conversations: 'rooms' };

export function words(text = '') {
  return [...new Set((String(text).toLowerCase().match(WORD) || []).filter(w => !STOP.has(w)).map(w => SYNONYMS[w] || w))];
}

/** Crudely stemmed words. Used only for the coverage gate. */
export function terms(text = '') {
  return words(text).map(stem);
}

/**
 * FTS5 MATCH expression. Every word is double-quoted (the regex only admits
 * letters and digits, so no quote or operator can leak in), OR'd together.
 * The porter tokenizer stems both sides.
 */
export function ftsQuery(text) {
  const w = words(text).slice(0, 16);
  return w.length ? w.map(x => `"${x}"`).join(' OR ') : null;
}

const ph = (arr) => arr.map(() => '?').join(',');

export function scopeClause(scope = {}, alias = 'c') {
  const col = (name) => `${alias}.${name}`;
  const or = [];
  const args = [];
  if (scope.corpora?.length) {
    or.push(`${col('corpus')} IN (${ph(scope.corpora)})`);
    args.push(...scope.corpora);
  }
  if (scope.artifactIds?.length) {
    const ids = scope.artifactIds.flatMap(id => [id, artifactDocId(id)]);
    or.push(`${col('document_id')} IN (${ph(ids)})`);
    args.push(...ids);
  }
  if (scope.useOwnArtifacts && scope.assistantId) {
    or.push(`(${col('corpus')} = 'artifacts' AND ${col('assistant_id')} = ?)`);
    args.push(scope.assistantId);
  }
  if (scope.roomId) {
    or.push(`${col('room_id')} = ?`);
    args.push(scope.roomId);
  }
  return or.length ? { sql: `(${or.join(' OR ')})`, args } : null;
}

function coverage(queryTerms, row) {
  if (!queryTerms.length) return 0;
  const have = new Set(terms(`${row.title || ''} ${row.heading || ''} ${row.text}`));
  let hit = 0;
  for (const t of queryTerms) if (have.has(t)) hit += 1;
  return hit / queryTerms.length;
}

const ON_WEB = (() => { try { return require('react-native').Platform.OS === 'web'; } catch { return false; } })();

async function keywordHits(query, clause) {
  const match = ftsQuery(query);
  if (!match) return [];
  // The web build has no FTS5 (round 64): words found by LIKE, ranked afterwards by coverage.
  if (ON_WEB) {
    const words = terms(query).slice(0, 6);
    if (!words.length) return [];
    return queued(db => db.getAllAsync(
      `SELECT c.id, c.document_id, c.seq, c.text, c.title, c.heading, c.corpus, 0 AS rank FROM rag_chunks c
       WHERE (${words.map(() => '(c.text LIKE ? OR c.title LIKE ?)').join(' OR ')}) AND ${clause.sql} LIMIT ?`,
      [...words.flatMap(w => [`%${w}%`, `%${w}%`]), ...clause.args, CANDIDATES]));
  }
  // bm25() is lower-is-better. Weights: title 4, heading 2, text 1.
  return queued(db => db.getAllAsync(
    `SELECT c.id, c.document_id, c.seq, c.text, c.title, c.heading, c.corpus,
            bm25(rag_fts, 4.0, 2.0, 1.0) AS rank
     FROM rag_fts JOIN rag_chunks c ON c.rowid = rag_fts.rowid
     WHERE rag_fts MATCH ? AND ${clause.sql}
     ORDER BY rank LIMIT ?`,
    [match, ...clause.args, CANDIDATES]));
}

async function vectorHits(query, clause) {
  const embedder = currentEmbedder();
  if (!embedder) return [];
  const rows = await queued(db => db.getAllAsync(
    `SELECT c.id, c.vector FROM rag_chunks c
     WHERE ${clause.sql} AND c.vector IS NOT NULL AND c.embed_model = ?`,
    [...clause.args, embedder.tag]));
  if (!rows.length) return [];

  const qv = await embedQuery(embedder, query);   // network, with a deadline
  if (!qv) return [];

  const scored = [];
  for (const r of rows) {
    const v = fromBytes(r.vector);
    if (v.length !== qv.length) continue;
    const sim = cosine(qv, v);
    if (sim >= MIN_COSINE) scored.push({ id: r.id, sim });
  }
  scored.sort((a, b) => b.sim - a.sim);
  const top = scored.slice(0, CANDIDATES);
  if (!top.length) return [];

  const full = await queued(db => db.getAllAsync(
    `SELECT id, document_id, seq, text, title, heading, corpus FROM rag_chunks
     WHERE id IN (${ph(top)})`, top.map(t => t.id)));
  const byId = new Map(full.map(r => [r.id, r]));
  return top.map(t => byId.get(t.id) && { ...byId.get(t.id), sim: t.sim }).filter(Boolean);
}

/**
 * search(query, { scope, limit }) →
 *   [{ id, documentId, seq, text, title, heading, source, score, via }]
 * `via` is 'keyword', 'meaning' or 'both' — kept for the info sheet and for
 * evaluating retrieval changes.
 */
export async function search(query, { limit = 6, scope = {}, vectors = true } = {}) {
  const clause = scopeClause(scope);
  if (!clause || !query?.trim()) return [];

  // Semantic search embeds the query — a network call under a hosted
  // embedder. Not worth it for two or three words; keywords are as good.
  const useVectors = vectors && words(query).length >= 4;

  const [kw, vec] = await Promise.all([
    keywordHits(query, clause).catch((e) => { console.warn('[rag] keyword', e?.message); return []; }),
    useVectors
      ? vectorHits(query, clause).catch((e) => { console.warn('[rag] vector', e?.message); return []; })
      : [],
  ]);

  const qt = terms(query);
  const fused = new Map();
  const add = (row, rank, via) => {
    const cur = fused.get(row.id) || { row, score: 0, via: new Set() };
    cur.score += 1 / (RRF_K + rank);
    cur.via.add(via);
    fused.set(row.id, cur);
  };
  kw.forEach((r, i) => add(r, i + 1, 'keyword'));
  vec.forEach((r, i) => add(r, i + 1, 'meaning'));

  return [...fused.values()]
    // Meaning hits passed a similarity floor already; keyword-only hits
    // must cover enough of the question.
    .filter(h => h.via.has('meaning') || coverage(qt, h.row) >= MIN_COVERAGE)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ row, score, via }) => ({
      id: row.id,
      documentId: row.document_id,
      seq: row.seq,
      text: row.text,
      title: row.title,
      heading: row.heading,
      source: row.corpus,
      score,
      via: via.size === 2 ? 'both' : [...via][0],
    }));
}

/**
 * What an assistant may read, from its record. null = no knowledge pass.
 *   knowledge.corpora          e.g. ['app_docs'] for Vexy
 *   knowledge.useOwnArtifacts  notebook entries this assistant created
 *   knowledge.artifactIds      entries the user attached explicitly
 */
export function knowledgeScopeFor(assistant) {
  const k = assistant?.knowledge || assistant?.blueprint?.knowledge;
  if (!k || !assistant?.id) return null;
  const scope = {
    corpora: k.corpora?.length ? k.corpora : undefined,
    artifactIds: k.artifactIds?.length ? k.artifactIds : undefined,
    useOwnArtifacts: !!k.useOwnArtifacts,
    assistantId: assistant.id,
  };
  return (scope.corpora || scope.artifactIds || scope.useOwnArtifacts) ? scope : null;
}
