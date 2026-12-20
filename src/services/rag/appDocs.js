/**
 * The manual Vexy answers from → the 'app_docs' corpus.
 *
 * SOURCE: one markdown file per topic in docs/vexy/. scripts/build-vexy-docs.js
 * compiles them into src/generated/vexyDocs.js (Metro runs it on start and
 * whenever a page changes; `npm run docs` runs it by hand). Metro cannot
 * import .md as text, which is why the generated module exists at all.
 *
 * On every launch: changed pages are re-chunked, unchanged ones are skipped by
 * hash, pages that were deleted from docs/vexy are removed from the index.
 */
import { File, Paths } from 'expo-file-system';
import { InteractionManager } from 'react-native';
import { VEXY_DOCS_VERSION } from '../../generated/vexyDocsVersion';

// The manual's text (64 KB) loads only when it is actually needed.
// Round 163: import(), not require — on the web the manual is then a file of its own (read only when indexing).
const docs = async () => (await import('../../generated/vexyDocs')).VEXY_DOCS;
const seededFile = () => new File(Paths.document, 'vexy-docs.seeded');
import { ingestText, reconcileCorpus } from './ingest';

export const APP_DOCS_CORPUS = 'app_docs';
const docId = (id) => `app:${id}`;

export async function seedAppDocs() {
  // Unchanged since the last seed (the normal startup): nothing to do — no
  // per-page database checks, and the manual itself isn't even loaded.
  try {
    const f = seededFile();
    if (f.exists && (await f.text()).trim() === VEXY_DOCS_VERSION) return { pages: 0, changed: 0, removed: 0, skipped: true };
  } catch { /* seed below */ }
  const VEXY_DOCS = await docs();
  let changed = 0;
  for (const d of VEXY_DOCS) {
    const r = await ingestText({
      id: docId(d.id), title: d.title, text: d.text, corpus: APP_DOCS_CORPUS,
    });
    if (!r?.skipped) changed += 1;
    // After an update every page is new: hand the JS thread back between
    // pages (and wait for any running animation), so taps stay instant.
    await new Promise(res => setTimeout(() => InteractionManager.runAfterInteractions(() => res()), 30));
  }
  const { removed } = await reconcileCorpus(APP_DOCS_CORPUS, VEXY_DOCS.map(d => docId(d.id)));
  try { const f = seededFile(); if (!f.exists) f.create(); f.write(VEXY_DOCS_VERSION); } catch { /* next start seeds again */ }
  return { pages: VEXY_DOCS.length, changed, removed };
}
