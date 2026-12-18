/**
 * Getting text into the retrieval index.
 *
 *   text → chunks + keyword index (one transaction) → vectors (best effort)
 *
 * A document is searchable by keyword the moment its transaction commits: the
 * FTS rows are written by triggers on rag_chunks (db/migrations.js), so chunk
 * rows and index rows can never disagree. Vectors come later, only when an
 * embedder is assigned to the 'embed' role.
 *
 * DATABASE ACCESS goes through db/queue.js like everything else. Embedding is
 * a network call and therefore happens OUTSIDE any queued function; each
 * batch of vectors is then written in its own short transaction. A slow
 * provider delays indexing, never the rest of the app's database.
 *
 * ORDER. `inOrder` runs ingestion jobs one after another so two passes over
 * the same document can't interleave. It is job ordering, not a database lock.
 *
 * IDEMPOTENT. The hash covers the chunker version, title and text: the same
 * id with the same content does no work, and a chunker change re-chunks every
 * document once.
 *
 * DERIVED. Everything here can be rebuilt from its source (the bundled manual,
 * notebook artifacts). reconcile* functions make the index match the sources;
 * they run at boot, which is what allows migrations to drop these tables.
 */
import { queued, transaction } from '../../db/queue';
import { chunkText, CHUNKER_VERSION, CHUNK_TOKENS, CHUNK_OVERLAP } from './chunk';
import { chunkTextNative } from '../core/native';
import { currentEmbedder, embedTexts, toBytes } from './embed';
import { hashString } from '../../utils/hash';
import { resolveRenderer } from '../../features/notebook/renderers';
import { artifactKind } from '../../features/notebook/artifactKind';

const EMBED_BATCH = 16;

let chain = Promise.resolve();
function inOrder(job) {
  const p = chain.then(job, job);
  chain = p.catch(() => {});
  return p;
}

const embedInput = (r) => [r.title, r.heading, r.text].filter(Boolean).join('\n');

/** "Providers › Add a provider" under title "Providers" → "Add a provider". */
function headingWithoutTitle(heading, title) {
  if (!heading || !title) return heading || null;
  if (heading === title) return null;
  const prefix = `${title} › `;
  return heading.startsWith(prefix) ? heading.slice(prefix.length) : heading;
}

// ── Vectors ─────────────────────────────────────────────────────────────────

/**
 * Give every chunk of `id` a vector from the current embedder. Chunks with a
 * vector from a DIFFERENT embedder are re-embedded. Returns false when there
 * is no embedder or it failed (keyword search still covers the document).
 */
async function embedDocumentNow(id, embedder = currentEmbedder(), onProgress = null) {
  if (!embedder) return false;
  const rows = await queued(db => db.getAllAsync(
    `SELECT id, text, title, heading FROM rag_chunks
     WHERE document_id = ? AND (vector IS NULL OR embed_model IS NOT ?)
     ORDER BY seq`,
    [id, embedder.tag]), { label: 'index', background: true });

  try {
    for (let i = 0; i < rows.length; i += EMBED_BATCH) {
      onProgress?.('vectors', i, rows.length);
      const batch = rows.slice(i, i + EMBED_BATCH);
      const vectors = await embedTexts(embedder, batch.map(embedInput));   // network: outside the queue
      await transaction(async (db) => {
        for (let j = 0; j < batch.length; j++) {
          if (vectors[j]?.length) {
            await db.runAsync(
              'UPDATE rag_chunks SET vector = ?, embed_model = ? WHERE id = ?',
              [toBytes(vectors[j]), embedder.tag, batch[j].id]);
          }
        }
      }, { label: 'index', background: true });
    }
    await queued(db => db.runAsync(
      'UPDATE rag_documents SET embed_model = ? WHERE id = ?', [embedder.tag, id]), { label: 'index', background: true });
    onProgress?.('vectors', rows.length, rows.length);
    return true;
  } catch (e) {
    console.warn('[rag] embed', id, e?.message);
    return false;
  }
}

// ── Documents ───────────────────────────────────────────────────────────────

async function ingestNow({
  id, title = '', text, corpus = 'user',
  assistantId = null, roomId = null, artifactId = null, embedNow = true,
  onProgress = null,   // (stage 'chunks' | 'vectors', done, total): the import job's percentage
}) {
  if (!id) return { id, skipped: 'no_id' };
  if (!text?.trim()) {
    // Empty now but indexed before: the old chunks would answer for text
    // that no longer exists.
    await removeNow(id);
    return { id, skipped: 'empty' };
  }

  const hash = hashString(`v${CHUNKER_VERSION}\n${title}\n${text}`);
  const prev = await queued(db => db.getFirstAsync(
    'SELECT hash FROM rag_documents WHERE id = ?', [id]), { label: 'index', background: true });
  if (prev?.hash === hash) {
    if (embedNow) await embedDocumentNow(id);   // no-op when vectors are current
    return { id, skipped: 'unchanged' };
  }

  // A long text is cut in the native core (same passages — tests/fixtures/chunk*),
  // off the JS thread; a short one right here (the bridge would cost more).
  const chunks = (text.length > 40000 && await chunkTextNative(text, CHUNK_TOKENS * 4, CHUNK_OVERLAP * 4)) || chunkText(text);
  const now = new Date().toISOString();
  onProgress?.('chunks', 0, chunks.length);

  await transaction(async (db) => {
    // Triggers delete and insert the matching FTS rows in this same transaction.
    await db.runAsync('DELETE FROM rag_chunks WHERE document_id = ?', [id]);
    let done = 0;
    for (const c of chunks) {
      if (++done % 25 === 0) onProgress?.('chunks', done, chunks.length);
      await db.runAsync(
        `INSERT INTO rag_chunks
           (id, document_id, seq, corpus, room_id, assistant_id, title, heading, text, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [`${id}#${c.index}`, id, c.index, corpus, roomId, assistantId,
         title || null, headingWithoutTitle(c.heading, title), c.text, now]);
    }
    await db.runAsync(
      `INSERT INTO rag_documents
         (id, corpus, title, assistant_id, room_id, artifact_id, hash, chunk_count,
          embed_model, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,NULL,?,?)
       ON CONFLICT(id) DO UPDATE SET
         corpus = excluded.corpus, title = excluded.title,
         assistant_id = excluded.assistant_id, room_id = excluded.room_id,
         artifact_id = excluded.artifact_id, hash = excluded.hash,
         chunk_count = excluded.chunk_count, embed_model = NULL,
         updated_at = excluded.updated_at`,
      [id, corpus, title || null, assistantId, roomId, artifactId, hash, chunks.length, now, now]);
  }, { label: 'index', background: true });

  onProgress?.('chunks', chunks.length, chunks.length);
  if (embedNow) await embedDocumentNow(id, currentEmbedder(), onProgress);
  return { id, chunks: chunks.length };
}

function removeNow(id) {
  return transaction(async (db) => {
    await db.runAsync('DELETE FROM rag_chunks WHERE document_id = ?', [id]);
    await db.runAsync('DELETE FROM rag_documents WHERE id = ?', [id]);
  }, { label: 'index', background: true });
}

/** Ingest any text. Idempotent: same id + same content = no work. */
export function ingestText(doc) {
  return inOrder(() => ingestNow(doc));
}

export function removeDocument(id) {
  return inOrder(() => removeNow(id));
}

/**
 * Remove every document of `corpus` whose id is not in `keepIds`. The second
 * half of reconciliation: ingesting adds and updates, this deletes.
 */
export function reconcileCorpus(corpus, keepIds) {
  const keep = new Set(keepIds);
  return inOrder(async () => {
    const rows = await queued(db => db.getAllAsync(
      'SELECT id FROM rag_documents WHERE corpus = ?', [corpus]), { label: 'index', background: true });
    let removed = 0;
    for (const r of rows) {
      if (!keep.has(r.id)) { await removeNow(r.id); removed += 1; }
    }
    return { removed };
  });
}

/**
 * Embed everything that has no vector from the current embedder. Call at boot
 * and whenever the 'embed' role changes. Stops at the first failure: that
 * means no working embedder right now, not N broken documents.
 */
export function reembedPending() {
  return inOrder(async () => {
    const embedder = currentEmbedder();
    if (!embedder) return { embedded: 0 };
    const docs = await queued(db => db.getAllAsync(
      `SELECT DISTINCT document_id AS id FROM rag_chunks
       WHERE vector IS NULL OR embed_model IS NOT ?`, [embedder.tag]), { label: 'index', background: true });
    let embedded = 0;
    for (const d of docs) {
      if (!(await embedDocumentNow(d.id, embedder))) break;
      embedded += 1;
    }
    return { embedded, pending: docs.length - embedded };
  });
}

/** Counts for a settings row: how much of the index has current vectors. */
export function indexStats() {
  const embedder = currentEmbedder();
  return queued(db => db.getFirstAsync(
    `SELECT COUNT(*) AS chunks,
            SUM(CASE WHEN vector IS NOT NULL AND embed_model = ? THEN 1 ELSE 0 END) AS embedded,
            COUNT(DISTINCT document_id) AS documents
     FROM rag_chunks`, [embedder?.tag ?? null]), { label: 'index', background: true });
}

// ── Artifacts ───────────────────────────────────────────────────────────────

const NO_THEME = { colors: {} };

/** Same plain text the notebook uses for copy/share, so RAG sees what the user sees. */
export function artifactText(artifact) {
  try {
    const { layout } = artifactKind(artifact.type, NO_THEME);
    const { renderer, data, empty } = resolveRenderer(artifact, layout);
    if (!empty) {
      const txt = renderer.toPlainText?.(data, artifact);
      if (txt?.trim()) return txt;
    }
  } catch { /* fall through */ }
  return [artifact.title, artifact.content, artifact.text]
    .filter(v => typeof v === 'string' && v.trim()).join('\n\n');
}

export const artifactDocId = (artifactId) => `artifact:${artifactId}`;

/**
 * Spoken copies of chat messages are skipped: the text is already in the
 * conversation, and indexing it would make retrieval echo the chat back.
 */
export const shouldIndexArtifact = (a) => !!a?.id
  && !a.ragExcluded          // the user left it out of semantic search
  && !(a.type === 'audio' && a.origin === 'tts')
  // Imported documents are indexed by their import job from the FULL text
  // file; indexing them here would overwrite that with the short preview.
  // Images have no text until OCR exists.
  && a.type !== 'document' && a.type !== 'image';

/** Imported documents with a readable text layer: indexed from their text file. */
export const isIndexedDocument = (a) => a?.type === 'document' && !!a.textUri && !a.needsOcr && !a.ragExcluded;

/**
 * Call after an artifact is created or edited. Scoped to the assistant that
 * made it, so another assistant can't read it unless given the artifact id.
 */
export function ingestArtifact(artifact, { assistantId = null, roomId = null } = {}) {
  if (!shouldIndexArtifact(artifact)) return Promise.resolve(null);
  return ingestText({
    id: artifactDocId(artifact.id),
    title: artifact.title || '',
    text: artifactText(artifact),
    corpus: 'artifacts',
    assistantId: assistantId ?? artifact.assistantId ?? null,
    roomId: roomId ?? artifact.roomId ?? null,
    artifactId: artifact.id,
  });
}

export function removeArtifact(artifactId) {
  return removeDocument(artifactDocId(artifactId));
}

/**
 * Make the 'artifacts' corpus match the notebook exactly. Unchanged entries
 * are skipped by hash, so this is cheap to run on every launch.
 */
export async function reconcileArtifacts(artifacts = [], { readDocumentText = null } = {}) {
  const indexable = artifacts.filter(shouldIndexArtifact);
  for (const a of indexable) {
    await ingestArtifact(a).catch(e => console.warn('[rag] artifact', a.id, e?.message));
  }

  // Documents: rebuild only what's missing (a migration dropped the index, or
  // an import was interrupted after saving). Their text lives in a file.
  const docs = artifacts.filter(isIndexedDocument);
  if (readDocumentText && docs.length) {
    const have = new Set((await queued(db => db.getAllAsync(
      "SELECT id FROM rag_documents WHERE corpus = 'artifacts'"), { label: 'index', background: true })).map(r => r.id));
    for (const a of docs) {
      if (have.has(artifactDocId(a.id))) continue;
      try {
        const text = await readDocumentText(a.textUri);
        if (text) {
          await ingestText({
            id: artifactDocId(a.id), title: a.title || '', text, corpus: 'artifacts',
            roomId: a.roomId || null, assistantId: a.assistantId || null, artifactId: a.id,
          });
        }
      } catch (e) { console.warn('[rag] document', a.id, e?.message); }
    }
  }

  return reconcileCorpus('artifacts', [...indexable, ...docs].map(a => artifactDocId(a.id)));
}


/**
 * INDEX NOW: bring the index in line with the Notebook (included entries
 * only), then embed every passage the CURRENT model hasn't — with progress.
 * → { documents, embedded, pending, model }
 */
export async function indexNow(artifacts, { readDocumentText = null, onProgress, signal, reconciled = false } = {}) {
  if (!reconciled) await reconcileArtifacts(artifacts, { readDocumentText });
  const embedder = currentEmbedder();
  if (!embedder) return { documents: 0, embedded: 0, pending: 0, model: null };
  return inOrder(async () => {
    const docs = await queued(db => db.getAllAsync(
      `SELECT DISTINCT document_id AS id FROM rag_chunks
       WHERE vector IS NULL OR embed_model IS NOT ?`, [embedder.tag]), { label: 'index', background: true });
    let embedded = 0;
    for (const d of docs) {
      if (signal?.aborted) break;
      if (!(await embedDocumentNow(d.id, embedder))) break;   // e.g. the model isn't ready: stop, keep the rest pending
      embedded += 1;
      onProgress?.(embedded / Math.max(1, docs.length));
    }
    return { documents: docs.length, embedded, pending: docs.length - embedded, model: embedder.tag };
  });
}

/** RE-INDEX everything with the current model (clears every vector first). */
export async function reindexAll(artifacts, opts = {}) {
  // Reconcile FIRST, then clear, then embed: reconciling after the clear
  // re-embedded everything inside that step, and the report said "0".
  await reconcileArtifacts(artifacts, { readDocumentText: opts.readDocumentText || null });
  // Everything but the app's own manual (by corpus, not by an id prefix).
  await queued(db => db.runAsync(
    "UPDATE rag_chunks SET vector = NULL, embed_model = NULL WHERE document_id IN (SELECT id FROM rag_documents WHERE corpus != 'app_docs')"),
    { label: 'index', background: true });
  return indexNow(artifacts, { ...opts, reconciled: true });
}
