/**
 * The Context Card: what the assistant already knows and what it is about to
 * draw on, shown to the user BEFORE it pulls more context in.
 *
 * Built live, on the phone, from what is already there:
 *   Facts            db/facts.js, sorted by confidence × recency (Claudish)
 *   Artefacts        the Notebook, newest first, filtered by the topic
 *   Stale / conflict  low confidence, or one key claimed twice
 *
 * BUDGET (the card must not eat the window it exists to protect):
 *   - at most CARD_FACTS facts and CARD_ARTIFACTS artefacts;
 *   - artefacts are named, not read — a preview costs PREVIEW_CHARS each and
 *     only for the first few;
 *   - the rendered card is capped at CARD_CHARS (~400 tokens);
 *   - more than MANY_ARTIFACTS matches → a count, not a list.
 * Facts older than STALE_DAYS with confidence under STALE_CONF are left out
 * (they stay in the store for recall).
 */
import { readFacts } from '../../db/facts';
import { serializeFact } from './claudish';
import { appGetState } from '../appState';
import { canAccess } from '../../features/notebook/access';

export const CARD_CHARS = 1600;          // ≈400 tokens
const CARD_FACTS = 10;
const CARD_ARTIFACTS = 5;
const MANY_ARTIFACTS = 5;
const PREVIEW_CHARS = 800;
const PREVIEW_COUNT = 3;
const STALE_DAYS = 90;
const STALE_CONF = 0.3;
const LOW_CONF = 0.5;

const days = (iso) => (Date.now() - new Date(iso || 0).getTime()) / 86400000;
const WORD = /[a-z0-9\u00c0-\u024f\u0400-\u04ff]{4,}/gi;
const terms = (t) => new Set((String(t || '').toLowerCase().match(WORD) || []));

/** How close an artefact is to what is being talked about (0..1). */
function proximity(artifact, topicTerms) {
  if (!topicTerms.size) return 0;
  const hay = terms(`${artifact.title || ''} ${artifact.kind || ''} ${(artifact.preview || '').slice(0, 200)}`);
  let hit = 0;
  topicTerms.forEach(w => { if (hay.has(w)) hit += 1; });
  return hit / topicTerms.size;
}

/**
 * @param topic   what the turn is about (the user's message, usually)
 * @returns { markdown, facts, artifacts, stale, conflicts, counts }
 */
export async function buildContextCard({ assistant, roomId, userId, topic = '' }) {
  const topicTerms = terms(topic);
  // Everything, drafts included: the card's job is to show the unsure ones
  // too (the prompt itself only gets the confident ones).
  const all = await readFacts({
    assistantId: assistant?.id, roomId, userId, limit: 60, minConfidence: 0, includeDrafts: true,
  }).catch(() => []);

  // Old and unsure: kept in the store, left out of the card.
  const live = all.filter(f => !(days(f.timestamp) > STALE_DAYS && f.confidence < STALE_CONF));
  const score = (f) => f.confidence * (1 / (1 + days(f.timestamp) / 30));
  // "What I remember" is the confident half; the rest is listed as unsure.
  const facts = live.filter(f => f.confidence >= LOW_CONF && f.state !== 'stale')
    .sort((a, b) => score(b) - score(a)).slice(0, CARD_FACTS);
  const stale = live.filter(f => f.confidence < LOW_CONF || f.state === 'stale')
    .map(f => ({ key: f.key, confidence: f.confidence, days: Math.round(days(f.timestamp)) }));

  // One key claimed twice (disputed by the merge rules, or across scopes).
  const byKey = new Map();
  live.forEach((f) => { byKey.set(f.key, [...(byKey.get(f.key) || []), f]); });
  const conflicts = [...byKey.entries()]
    .filter(([, list]) => list.length > 1 || list[0].state === 'disputed')
    .map(([key, list]) => ({ key, where: list.length, values: list.map(f => String(f.value).slice(0, 40)) }));

  // Only entries this assistant may see (features/notebook/access.js).
  const notebook = (appGetState().notebook?.artifacts || [])
    .filter(a => canAccess(a, { assistantId: assistant?.id, roomId }));
  const ranked = notebook
    .filter(a => a.state !== 'archived')
    .map(a => ({ a, p: proximity(a, topicTerms) }))
    .sort((x, y) => (y.p - x.p) || String(y.a.createdAt).localeCompare(String(x.a.createdAt)));
  const matches = ranked.filter(x => x.p > 0);
  const chosen = (matches.length ? matches : ranked).slice(0, CARD_ARTIFACTS).map(x => x.a);

  const previews = chosen.slice(0, PREVIEW_COUNT).map(a => ({
    id: a.id,
    title: a.title,
    type: a.type,
    preview: String(a.preview || (typeof a.content === 'string' ? a.content : '') || '').slice(0, PREVIEW_CHARS),
  }));

  const lines = [];
  lines.push(`**Context card — ${new Date().toLocaleDateString()}**`);
  if (topic) lines.push(`Topic: ${String(topic).slice(0, 140)}`);
  if (facts.length) {
    lines.push('', 'What I remember:');
    facts.forEach(f => lines.push(`- ${serializeFact({ ...f, source: {}, scope: undefined, durability: undefined })}`));
  }
  if (chosen.length) {
    lines.push('', matches.length > MANY_ARTIFACTS
      ? `Library: ${matches.length} entries match — showing ${chosen.length}:`
      : "Library entries I'll draw on:");
    chosen.forEach(a => lines.push(`- ${a.title || a.id} (${a.type})`));
  }
  if (stale.length) lines.push('', `⚠ Unsure: ${stale.slice(0, 3).map(x => `${x.key} (${x.confidence.toFixed(1)}, ${x.days}d)`).join(', ')}`);
  if (conflicts.length) lines.push(`🔀 Conflicting: ${conflicts.slice(0, 3).map(c => c.key).join(', ')}`);
  if (!facts.length && !chosen.length) lines.push('', 'Nothing remembered yet for this topic.');

  let markdown = lines.join('\n');
  if (markdown.length > CARD_CHARS) markdown = `${markdown.slice(0, CARD_CHARS)}\n…`;

  return {
    markdown,
    facts,
    artifacts: chosen.map(a => ({ id: a.id, title: a.title, type: a.type })),
    previews,
    stale,
    conflicts,
    counts: { facts: live.length, matched: matches.length, notebook: notebook.length },
  };
}
