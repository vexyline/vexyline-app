/**
 * Notebook map — per ARTEFACT (owner = artefact id), so a changed entry
 * replaces only its own rows.
 *
 *   notebook ─contains→ group(kind) ─contains→ artifact ─contains→ section
 *   conversation ─produced→ artifact ─created_by→ assistant
 *   artifact|section ─mentions→ term      (what it talks about)
 *
 * Relatedness between entries is NOT stored as a pairwise edge any more:
 * two entries that mention the same term are related THROUGH it, and that
 * also connects them to code that defines the term and conversations that
 * mention it (db/maps.neighbors / shortestPath).
 */
import { termNode, termId, termKey, proseTerms, relationTriples } from '../terms';

export const NOTEBOOK_MAP = 'map_notebook';
const MAX_SECTIONS = 30;

/** Split a document into sections by its headings (or one section). */
export function sections(text) {
  const t = String(text || '');
  const heads = [...t.matchAll(/^(#{1,3})\s+(.+)$/gm)];
  if (!heads.length) return [];
  return heads.slice(0, MAX_SECTIONS).map((h, i) => {
    const start = h.index;
    const end = heads[i + 1] ? heads[i + 1].index : t.length;
    return {
      title: h[2].trim(),
      body: t.slice(start + h[0].length, end).trim(),
      line: t.slice(0, start).split('\n').length,
      toLine: t.slice(0, end).split('\n').length - (heads[i + 1] ? 1 : 0),
    };
  });
}

/** An artefact's text for mapping (no file reads: what the entry carries). */
const textOf = (a) => (typeof a.content === 'string' ? a.content : '') || a.preview || '';

// BUILDER_VERSION is part of the signature: when the builder improves (topics
// from prose, v2), every existing entry is rebuilt once — lengths alone never
// changed, so old entries would have stayed without topics forever.
// Bumped whenever the graph an entry produces changes: every entry mapped by
// an older version is remapped by the next syncNotebook (signatureOf).
export const BUILDER_VERSION = 5;   // 5: workflow ─runs_in→ workspace also by its NAME (4: by id)
export const signatureOf = (a) => `v${BUILDER_VERSION}:${(a.title || '').length}:${textOf(a).length}:${(a.revisions || []).length}:${a.writing ? 1 : 0}`;

/**
 * The texts artifactGraph extracts terms from, in order: one per section, or
 * the whole entry. syncNotebook sends them to the Rust core in one batch and
 * passes the results back as `terms`.
 */
export function termInputs(a, fullText = null) {
  const text = fullText || textOf(a);
  const parts = sections(text);
  return parts.length
    ? parts.map(sec => [`${sec.title}\n${sec.body}`, 3])
    : [[`${a.title || ''}\n${text.slice(0, 20000)}`, 5]];
}

export function artifactGraph({ artifact: a, rooms = [], assistants = [], text: fullText = null, terms = null, workspaceEntries = null, workspaceByName = null }) {
  const mapId = NOTEBOOK_MAP;
  const owner = a.id;
  const aid = `${mapId}:artifact:${a.id}`;
  const text = fullText || textOf(a);
  const nodes = [];
  const edges = [];
  const termsUsed = new Map();
  const mention = (source, list) => list.forEach((pt) => {
    if (!termsUsed.has(termKey(pt.name))) termsUsed.set(termKey(pt.name), termNode(pt.name));
    edges.push({ source, relation: 'mentions', target: termId(pt.name), confidence: pt.confidence, provenance: 'parsed:pattern' });
  });

  // Shared structure nodes: the group, the conversation, the assistant.
  const gid = `${mapId}:group:${a.type}`;
  nodes.push({ id: gid, type: 'group', title: a.type, provenance: 'inventory', owner: null });
  nodes.push({
    id: aid, type: 'artifact', title: a.title || a.id, owner,
    summary: String(a.preview || text).replace(/\s+/g, ' ').slice(0, 240),
    contentRef: a.id, status: a.writing ? 'writing' : 'ready', provenance: 'inventory',
    meta: { type: a.type, createdAt: a.createdAt, revisions: (a.revisions || []).length, sig: signatureOf(a) },
  });
  edges.push({ source: gid, relation: 'contains', target: aid, provenance: 'inventory' });
  edges.push({ source: `${mapId}:notebook:`, relation: 'contains', target: gid, provenance: 'inventory' });

  // Relations the text states ("A --rel--> B"): typed edges between names,
  // owned by this entry, and the entry mentions both ends.
  const relate = (source, body) => relationTriples(body).forEach(({ subject, relation, object }) => {
    [subject, object].forEach((nm) => { if (!termsUsed.has(termKey(nm))) termsUsed.set(termKey(nm), termNode(nm, 'concept')); });
    edges.push({ source: termId(subject), relation, target: termId(object), confidence: 1, provenance: 'stated' });
    edges.push({ source, relation: 'states', target: termId(subject), provenance: 'stated' });
  });

  const parts = sections(text);
  if (parts.length) {
    parts.forEach((sec, i) => {
      const sid = `${aid}#${i}`;
      nodes.push({
        id: sid, type: 'section', title: sec.title, owner,
        summary: sec.body.replace(/\s+/g, ' ').slice(0, 200),
        contentRef: a.id, lineFrom: sec.line, lineTo: sec.toLine, provenance: 'parsed:pattern',
      });
      edges.push({ source: aid, relation: 'contains', target: sid, provenance: 'parsed:pattern' });
      mention(sid, terms?.[i] || proseTerms(`${sec.title}\n${sec.body}`, { keywords: 3 }));
      relate(sid, sec.body);
    });
  } else {
    mention(aid, terms?.[0] || proseTerms(`${a.title || ''}\n${text.slice(0, 20000)}`));
    relate(aid, text.slice(0, 20000));
  }

  // A workspace entry IS a project: link it to that project's map, and a
  // workflow to the workspace it runs in (cross-map edges, by stable id).
  // A workflow names its workspace by ID ("Workspace ID: ws_…") or by name
  // ("Workspace: Blur tools") — the name is matched to the workspace entries.
  const wsName = a.type === 'workflow' ? (/^workspace:\s*(.+)$/im.exec(text) || [])[1]?.trim().toLowerCase() : null;
  const wsOf = a.type === 'workspace' ? a.workspaceId
    : a.type === 'workflow' ? ((/^workspace id:\s*(\S+)/im.exec(text) || [])[1] || (wsName && workspaceByName?.get(wsName)) || null) : null;
  if (wsOf) {
    edges.push({ source: aid, relation: a.type === 'workspace' ? 'is_project' : 'runs_in', target: `map_${wsOf}:project:`, provenance: 'inventory' });
    // …and, inside the Notebook graph, to the workspace's own entry.
    const wsEntry = a.type === 'workflow' ? workspaceEntries?.get(wsOf) : null;
    if (wsEntry) edges.push({ source: aid, relation: 'runs_in', target: `${mapId}:artifact:${wsEntry}`, provenance: 'inventory' });
  }

  if (a.roomId) {
    const room = rooms.find(r => r.id === a.roomId);
    const rid = `${mapId}:conversation:${a.roomId}`;
    nodes.push({ id: rid, type: 'conversation', title: room?.title || room?.code || 'Conversation', contentRef: a.roomId, provenance: 'inventory', owner: null });
    edges.push({ source: rid, relation: 'produced', target: aid, provenance: 'inventory' });
  }
  if (a.assistantId) {
    const asst = assistants.find(x => x.id === a.assistantId);
    const sid = `${mapId}:assistant:${a.assistantId}`;
    nodes.push({ id: sid, type: 'assistant', title: asst?.name || 'Assistant', contentRef: a.assistantId, provenance: 'inventory', owner: null });
    edges.push({ source: aid, relation: 'created_by', target: sid, provenance: 'inventory' });
  }
  return { nodes: [...nodes, ...termsUsed.values()], edges };
}

/** Whole Notebook (first build / tests): the root + every artefact's graph. */
export function buildNotebookMap({ artifacts = [], rooms = [], assistants = [] }) {
  const rootId = `${NOTEBOOK_MAP}:notebook:`;
  const nodes = [{ id: rootId, type: 'notebook', title: 'Library', summary: `${artifacts.length} entries`, provenance: 'inventory', owner: null }];
  const edges = [];
  for (const a of artifacts) {
    const g = artifactGraph({ artifact: a, rooms, assistants });
    nodes.push(...g.nodes);
    edges.push(...g.edges.map(e => ({ ...e, owner: a.id })));
  }
  return {
    map: { id: NOTEBOOK_MAP, kind: 'notebook', title: 'Library', rootId, summary: `${artifacts.length} entries`, meta: { limitations: ['Entries are linked through the terms they mention; "mentions" of plain keywords are low-confidence.'] } },
    nodes, edges,
  };
}
