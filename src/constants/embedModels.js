/**
 * On-device TEXT EMBEDDING models (semantic search for RAG), found at runtime
 * in react-native-executorch's model catalogue by NAME — so a different
 * accessor spelling in the installed version doesn't break anything; a
 * version without text embeddings simply lists none.
 */
let ET = null;
try { ET = require('react-native-executorch'); } catch { ET = null; }   // eslint-disable-line global-require

const WANTED = [
  { id: 'all-minilm-l6-v2', match: /all[_-]?minilm[_-]?l6[_-]?v2/i, label: 'MiniLM L6 v2', mb: 90, dims: 384, desc: 'Small and fast. Best for English.' },
  { id: 'multi-qa-minilm-l6', match: /multi[_-]?qa[_-]?minilm/i, label: 'Multi-QA MiniLM', mb: 90, dims: 384, desc: 'Tuned for questions against documents. English.' },
  { id: 'all-mpnet-base-v2', match: /all[_-]?mpnet[_-]?base/i, label: 'MPNet base v2', mb: 440, dims: 768, desc: 'More accurate, larger and slower. English.' },
  { id: 'multi-qa-mpnet', match: /multi[_-]?qa[_-]?mpnet/i, label: 'Multi-QA MPNet', mb: 440, dims: 768, desc: 'Most accurate for questions. Larger. English.' },
];

/** Accessor functions under models.* whose name looks like an embedding model. */
function catalogue() {
  const models = ET?.models;
  if (!models) return [];
  const found = [];
  const visit = (obj, depth) => {
    if (!obj || depth > 3) return;
    for (const [name, v] of Object.entries(obj)) {
      if (typeof v === 'function') found.push({ name, factory: v });
      else if (v && typeof v === 'object') visit(v, depth + 1);
    }
  };
  visit(models, 0);
  return found;
}

export const EMBED_MODELS = (() => {
  const cat = catalogue();
  return WANTED.map((w) => {
    const hit = cat.find(c => w.match.test(c.name));
    return hit ? { ...w, factory: () => hit.factory() } : null;
  }).filter(Boolean);
})();

export const getEmbedModel = (id) => EMBED_MODELS.find(m => m.id === id) || null;
export const embeddingsSupported = () => !!ET?.useTextEmbeddings && EMBED_MODELS.length > 0;
