/**
 * Translation cache on disk (migration v13). The Redux copy stays in memory
 * for instant hits; this keeps them across restarts — one row per new
 * translation (it used to rewrite the whole persisted app state).
 */
import { queued, transaction } from './queue';

const MAX = 5000;
let sincePrune = 0;

/** The first cached translation for any of these hashes, or null. */
export function getCached(hashes) {
  const list = (hashes || []).filter(Boolean);
  if (!list.length) return Promise.resolve(null);
  return queued(async (db) => {
    for (const h of list) {
      const r = await db.getFirstAsync('SELECT * FROM translation_cache WHERE hash = ?', [h]);
      if (r) return { hash: h, translatedText: r.text, sourceLang: r.source_lang, targetLang: r.target_lang, variant: r.variant, source: r.source };
    }
    return null;
  }, { label: 'translation-cache', background: true });
}

export function putCached(hash, d) {
  sincePrune += 1;
  const prune = sincePrune >= 200;
  if (prune) sincePrune = 0;
  return transaction(async (db) => {
    await db.runAsync(
      'INSERT OR REPLACE INTO translation_cache (hash, text, source_lang, target_lang, variant, source, ts) VALUES (?,?,?,?,?,?,?)',
      [hash, d.translatedText, d.sourceLang || null, d.targetLang || null, d.variant || null, d.source || null, Date.now()]);
    if (prune) {
      await db.runAsync(`DELETE FROM translation_cache WHERE hash IN (
        SELECT hash FROM translation_cache ORDER BY ts DESC LIMIT -1 OFFSET ${MAX})`);
    }
  }).catch(() => {});
}
