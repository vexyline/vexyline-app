/**
 * Embeddings for semantic search.
 *
 * IDENTITY. Vectors from different models live in different spaces (and often
 * have different dimensions), so every stored vector is tagged with the
 * embedder that produced it and retrieval compares only within one tag.
 * The tag is `<connection id>:<embedding model>`, known WITHOUT a network
 * call, so the index can tell which chunks are stale before embedding anything.
 *
 * NO FALLBACK CHAIN. Unlike chat, a failed embed does not fall through to
 * another connection: vectors from a fallback would carry a different tag and
 * silently split the index. If the assigned embedder fails, retrieval is
 * keyword-only for that turn, and reembedPending() tries again later.
 *
 * No embedder assigned (the default) means keyword search only.
 * ON-DEVICE: Settings → Models → Semantic search picks a local embedding model
 * (tag `local:<model>`); until it's downloaded and ready, retrieval stays
 * keyword-only and reembedPending() indexes everything once it is.
 */
import { connectionForRole, resolveProvider } from '../llm/registry';
import { appGetState } from '../appState';
import { embedLocal } from '../executorchService';

/**
 * The embedder in use. ROUTING decides (Settings → Routing → Semantic search):
 * a provider with an embedding model, or "on this device" — which then means
 * the model chosen in Models on this device. Indexing compares this tag with
 * each passage's, so switching re-embeds only what the new one hasn't.
 * → { local, modelId, tag } | { connection, tag } | null (off)
 */
export function currentEmbedder() {
  const c = connectionForRole('embed');
  if (c && c.id !== 'local' && c.embedModel) return { connection: c, tag: `${c.id}:${c.embedModel}` };
  const localId = appGetState().ui?.localEmbedModel;
  if (localId) return { local: true, modelId: localId, tag: `local:${localId}` };
  return null;
}

export async function embedTexts(embedder, texts, { signal } = {}) {
  if (embedder.local) return embedLocal(embedder.modelId, texts, { signal });
  const provider = await resolveProvider(embedder.connection);
  if (!provider.embed) throw new Error('provider_has_no_embeddings');
  const { vectors } = await provider.embed(texts, { signal });
  if (!Array.isArray(vectors) || vectors.length !== texts.length) {
    throw new Error('embed_count_mismatch');
  }
  return vectors;
}

/** Query embedding with a deadline: retrieval degrades, it never blocks a turn. */
export async function embedQuery(embedder, text, { timeoutMs = 4000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const [v] = await embedTexts(embedder, [text], { signal: ctl.signal });
    return v || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const toBytes = (vec) => new Uint8Array(Float32Array.from(vec).buffer);

export const fromBytes = (buf) => new Float32Array(
  buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf,
);

export function cosine(a, b) {
  let dot = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}
