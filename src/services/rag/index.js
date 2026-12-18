/**
 * Local-first retrieval. The seam the rest of the app talks to:
 *
 *   search(query, { scope, limit }) -> [{ id, text, title, heading, score, source, via }]
 *   ingestText / ingestArtifact / removeDocument / reembedPending
 *   seedAppDocs / reconcileArtifacts   boot-time reconciliation (index is derived)
 *
 * Keyword search (FTS5, maintained by triggers) always works. Semantic search
 * joins in when an embedder is assigned to the 'embed' role. See retrieve.js
 * for how the two are fused and ingest.js for how the index is written.
 */
import { search } from './retrieve';

export { CHUNK_TOKENS, CHUNK_OVERLAP, CHUNKER_VERSION, chunkText } from './chunk';
export { toBytes, currentEmbedder } from './embed';
export { search, knowledgeScopeFor, terms, words } from './retrieve';
export {
  ingestText, ingestArtifact, removeArtifact, removeDocument, reembedPending, indexNow, reindexAll,
  reconcileArtifacts, reconcileCorpus, artifactText, indexStats, shouldIndexArtifact,
} from './ingest';
export { seedAppDocs, APP_DOCS_CORPUS } from './appDocs';

/** The object the context strategies expect as `retrieval`. */
export function retrievalFor(scope) {
  return {
    search: (q, opts = {}) => search(q, { ...opts, scope: { ...scope, ...(opts.scope || {}) } }),
  };
}
