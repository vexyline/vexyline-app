/**
 * Functional artefacts → facts.
 *
 * A Notebook entry that IS structured context (not prose) is split into
 * Claudish entries and merged into the fact store, so the next turn reads
 * them as facts instead of re-reading the document.
 *
 * WHAT COUNTS (and nothing else): the entry says so — kind/tags of schema,
 * context, config or facts — or it was produced by a consolidation
 * (origin: 'consolidate'), or its text plainly contains Claudish lines.
 *
 * WHEN: on import of an entry tagged that way, when a consolidation
 * finishes, or when the user asks ("save these facts"). Never on every
 * document an assistant writes, and never silently for something it just
 * read back — merging is confidence-based (db/facts.js), so a re-read can
 * only confirm, never invent.
 */
import { parseClaudish } from './claudish';
import { mergeFact } from '../../db/facts';
import { SESSION_ID } from '../session';

const FUNCTIONAL_KINDS = new Set(['schema', 'context', 'config', 'facts']);
const CLAUDISH_LINE = /^[a-z_][\w]*(\.[a-z_][\w]*)+=[^\n]*\|conf:/im;

export function isFunctionalArtifact(artifact, text = '') {
  if (!artifact) return false;
  const tags = [artifact.kind, ...(artifact.tags || [])].filter(Boolean).map(String);
  if (tags.some(t => FUNCTIONAL_KINDS.has(t.replace(/^kind:/, '')))) return true;
  if (artifact.origin === 'consolidate' || artifact.structured === true) return true;
  return CLAUDISH_LINE.test(text || artifact.preview || (typeof artifact.content === 'string' ? artifact.content : ''));
}

/**
 * Split and merge. → { merged, skipped, errors }
 * @param confirmed the user (or a consolidation) asked for it: without this,
 *        only entries at or above `minConfidence` are taken.
 */
export async function importArtifactFacts(artifact, text, { assistantId = null, userId = null, minConfidence = 0.6, confirmed = false } = {}) {
  const body = text || (typeof artifact?.content === 'string' ? artifact.content : '') || '';
  if (!isFunctionalArtifact(artifact, body)) return { merged: 0, skipped: 0, errors: [], notFunctional: true };

  const { facts, errors } = parseClaudish(body);
  let merged = 0;
  let skipped = 0;
  for (const f of facts) {
    if (!confirmed && (f.confidence ?? 0) < minConfidence) { skipped += 1; continue; }
    const r = await mergeFact({
      ...f,
      scope: f.scope || 'global',
      userId,
      source: { instance_id: assistantId, session_id: SESSION_ID, artifact_id: artifact.id, ...(f.source || {}) },
    }).catch(() => null);
    if (r && r.action !== 'ignored') merged += 1; else skipped += 1;
  }
  return { merged, skipped, errors: errors.map(e => e.parse_error) };
}
