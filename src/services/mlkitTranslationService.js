/**
 * MLKit on-device translation + language identification.
 * Uses react-native-mlkit-translate-text.
 * LANG_TAGS keys are UPPERCASE strings: 'ENGLISH', 'SPANISH', etc.
 */

// Build reverse map: iso -> key, e.g. 'en' -> 'ENGLISH'
const ISO_TO_KEY = {};
let _mlkit = null;

function getMLKit() {
  if (_mlkit !== null) return _mlkit;
  try {
    const mod = require('react-native-mlkit-translate-text');
    const { MLKitTranslator, LANG_TAGS } = mod;
    if (!MLKitTranslator || !LANG_TAGS) { _mlkit = false; return false; }
    // Build reverse map from the LANG_TAGS object
    Object.entries(LANG_TAGS).forEach(([key, val]) => {
      if (typeof val === 'string') ISO_TO_KEY[val.toLowerCase()] = key;
    });
    _mlkit = MLKitTranslator;
    return _mlkit;
  } catch (e) {
    console.warn('[MLKit] not available:', e.message);
    _mlkit = false;
    return false;
  }
}

const downloaded = new Set();
const downloading = new Map();

async function ensureModel(isoCode) {
  const kit = getMLKit();
  if (!kit) return false;
  const key = ISO_TO_KEY[isoCode?.toLowerCase()];
  if (!key) { console.warn('[MLKit] no key for lang:', isoCode); return false; }
  if (downloaded.has(key)) return true;
  if (downloading.has(key)) { await downloading.get(key); return downloaded.has(key); }

  const p = (async () => {
    try {
      const already = await kit.isModelDownloaded(key);
      if (already) { downloaded.add(key); return; }
      await kit.downloadModel(key);
      downloaded.add(key);
    } catch (e) {
      console.warn('[MLKit] model download failed for', isoCode, key, e?.message);
    }
  })();

  downloading.set(key, p);
  await p;
  downloading.delete(key);
  return downloaded.has(key);
}

export async function mlkitTranslate(text, sourceLang, targetLang) {
  if (!text?.trim() || sourceLang === targetLang) return null;
  const kit = getMLKit();
  if (!kit) return null;
  const srcKey = ISO_TO_KEY[sourceLang?.toLowerCase()];
  const tgtKey = ISO_TO_KEY[targetLang?.toLowerCase()];
  if (!srcKey || !tgtKey) return null;
  try {
    const [srcOk, tgtOk] = await Promise.all([ensureModel(sourceLang), ensureModel(targetLang)]);
    if (!srcOk || !tgtOk) return null;
    const result = await kit.translateText(text, srcKey, tgtKey);
    return result || null;
  } catch (e) {
    console.warn('[MLKit] translate error:', e?.message);
    return null;
  }
}

export async function mlkitIdentifyLanguage(text) {
  if (!text?.trim()) return null;
  const kit = getMLKit();
  if (!kit) return null;
  try {
    const result = await kit.identifyLanguage(text);
    return result ? result.toLowerCase().split('-')[0] : null;
  } catch { return null; }
}

export function prewarmModels(sourceLang, targetLang) {
  ensureModel(sourceLang).catch(() => {});
  ensureModel(targetLang).catch(() => {});
}
