/**
 * Conversation map — per MESSAGE (owner = message id): new messages are
 * added without touching the rest.
 *
 *   conversation ─contains→ question ─answered_by→ answer ─produced→ artifact
 *   question|answer ─mentions→ term
 *
 * The answer owns its answered_by edge (it knows which question it answers:
 * the last question before it). Private asides (ephemeral) never enter.
 */
import { termNode, termId, termKey, proseTerms, relationTriples } from '../terms';

const first = (s, n = 160) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
export const convMapId = (roomId) => `map_conv_${roomId}`;

export function messageGraph({ roomId, message: m, previousQuestionId = null }) {
  const mapId = convMapId(roomId);
  const rootId = `${mapId}:conversation:${roomId}`;
  const owner = m.id;
  const nodes = [];
  const edges = [];
  const termsUsed = new Map();
  if (!m.originalText?.trim() || m.ephemeral || !['user', 'assistant'].includes(m.role)) return { nodes, edges, questionId: previousQuestionId };

  const isQ = m.role === 'user';
  const nid = `${mapId}:${isQ ? 'question' : 'answer'}:${m.id}`;
  nodes.push({
    id: nid, type: isQ ? 'question' : 'answer', owner,
    title: first(m.originalText, 90) || '(document)', summary: first(m.originalText, 300),
    contentRef: m.id, provenance: 'inventory', meta: { at: m.createdAt, by: isQ ? null : m.displayName },
  });
  if (isQ || !previousQuestionId) edges.push({ source: rootId, relation: 'contains', target: nid, provenance: 'inventory' });
  else edges.push({ source: previousQuestionId, relation: 'answered_by', target: nid, provenance: 'inventory' });
  if (m.artifactId) edges.push({ source: nid, relation: 'produced', target: `map_notebook:artifact:${m.artifactId}`, provenance: 'inventory' });

  proseTerms(m.originalText, { keywords: 3 }).forEach((pt) => {
    if (!termsUsed.has(termKey(pt.name))) termsUsed.set(termKey(pt.name), termNode(pt.name));
    edges.push({ source: nid, relation: 'mentions', target: termId(pt.name), confidence: pt.confidence, provenance: 'parsed:pattern' });
  });
  relationTriples(m.originalText).forEach(({ subject, relation, object }) => {
    [subject, object].forEach((nm) => { if (!termsUsed.has(termKey(nm))) termsUsed.set(termKey(nm), termNode(nm, 'concept')); });
    edges.push({ source: termId(subject), relation, target: termId(object), confidence: 1, provenance: 'stated' });
  });
  return { nodes: [...nodes, ...termsUsed.values()], edges, questionId: isQ ? nid : previousQuestionId };
}

/** Whole conversation (first build / tests). */
export function buildConversationMap({ room, messages = [] }) {
  const mapId = convMapId(room.id);
  const rootId = `${mapId}:conversation:${room.id}`;
  const nodes = [{ id: rootId, type: 'conversation', title: room.title || room.code || 'Conversation', contentRef: room.id, provenance: 'inventory', owner: null }];
  const edges = [];
  let q = null;
  let questions = 0;
  for (const m of messages) {
    const g = messageGraph({ roomId: room.id, message: m, previousQuestionId: q });
    if (g.questionId !== q && g.questionId) questions += 1;
    q = g.questionId;
    nodes.push(...g.nodes);
    edges.push(...g.edges.map(e => ({ ...e, owner: m.id })));
  }
  return { map: { id: mapId, kind: 'conversation', title: nodes[0].title, scopeId: room.id, rootId, summary: `${questions} requests`, meta: {} }, nodes, edges };
}
