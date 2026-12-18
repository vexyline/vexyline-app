/**
 * modelManager — the download side of on-device models.
 *
 * executorchService answers "is an engine loaded right now". That is not the
 * same question as "are these weights on the phone": a model can be fully
 * downloaded and not loaded (it isn't the active one), or loading and 40%
 * downloaded. The Models screen needs the second question, for every entry in
 * the catalogue, whether or not it is active — you cannot offer to
 * pre-download a model by first making it active and remounting the engine.
 *
 * So this is a plain module (no hooks — same reason executorchService is one)
 * over react-native-executorch's ResourceFetcher, with a subscribe/snapshot
 * pair for the UI.
 *
 * STATES: 'absent' → 'downloading' → 'ready', plus 'paused' and 'error'.
 * Cancelling deletes the partial file; pausing keeps it.
 *
 * The fetcher's surface is accessed through `fetcher()` and every call is
 * optional-chained: in Expo Go there is no native module and every entry
 * reports 'unavailable' instead of throwing.
 *
 * THE ENGINE HOST IS THE AUTHORITY FOR ACTIVE MODELS. A model the engine has
 * loaded is on disk by definition, and a model the engine is downloading is
 * downloading — whatever a filesystem scan says. ETModelProvider reports both
 * through `reportEngine`, and `refresh()` never downgrades an asserted entry.
 * Before this, the active model showed "Download" in Settings and the
 * assistant editor claimed no model was ready, because detection had failed:
 *   - refresh() ran at module load, before initExecutorch, found no fetcher
 *     and was never repeated (App.js now calls it after init);
 *   - sourcesOf() cached an EMPTY url list resolved before the native module
 *     existed (empty lists are no longer cached);
 *   - on-disk matching compared bare file names, and `tokenizer.json` exists
 *     for several models (matching now prefers the full url-derived name).
 */
import { getET } from '../executorchService';
import { LLM_MODELS, STT_MODELS } from '../../constants/models';
import { VOICES } from '../../constants/voices';
import { EMBED_MODELS } from '../../constants/embedModels';

const listeners = new Set();
const state = new Map();     // entryId -> { status, progress, bytes, error }
const PROGRESS_MS = 150;
const lastTick = new Map();

const emit = () => listeners.forEach(l => { try { l(); } catch {} });

const set = (id, patch) => {
  state.set(id, { ...(state.get(id) || { status: 'absent', progress: 0 }), ...patch });
  emit();
};

const setProgress = (id, p) => {
  const now = Date.now();
  if (now - (lastTick.get(id) || 0) < PROGRESS_MS) return;
  lastTick.set(id, now);
  set(id, { status: 'downloading', progress: p ?? 0 });
};

const sourceCache = new Map();
// Ids an engine has LOADED at some point — on disk by definition, until the
// user deletes them here. Persisted (models-known.json): a filesystem scan
// can't always recognise the fetcher's files, and without this a model you
// used yesterday (or before switching voice) showed "Download" again.
const asserted = new Set();
const KNOWN_FILE = 'models-known.json';
let knownLoaded = false;

function knownFile() {
  // Lazy require: this module also loads in Expo Go and tests.
  // eslint-disable-next-line global-require
  const { File, Paths } = require('expo-file-system');
  return new File(Paths.document, KNOWN_FILE);
}
async function loadKnown() {
  if (knownLoaded) return;
  knownLoaded = true;
  try {
    const f = knownFile();
    if (f.exists) JSON.parse(await f.text()).forEach(id => asserted.add(id));
  } catch { /* unreadable: start empty */ }
}
function saveKnown() {
  try {
    const f = knownFile();
    if (f.exists) f.delete();
    f.create();
    f.write(JSON.stringify([...asserted]));
  } catch { /* best effort */ }
}

function fetcher() {
  const et = getET();
  return et?.ResourceFetcher || null;
}

let _catalogue = null;
export function catalogue() {
  if (!_catalogue) {
    _catalogue = [
      ...LLM_MODELS.map(m => ({ ...m, kind: 'llm' })),
      ...STT_MODELS.map(m => ({ ...m, kind: 'stt' })),
      ...VOICES.map(v => ({ ...v, kind: 'tts' })),
      // Embedding models too: the same download / pause / delete as every kind.
      ...EMBED_MODELS.map(m => ({ ...m, kind: 'embed' })),
    ];
  }
  return _catalogue;
}

export function entryById(id) {
  return catalogue().find(e => e.id === id) || null;
}

function collectUrls(value, out = []) {
  if (!value) return out;
  if (typeof value === 'string') {
    if (/^https?:\/\//.test(value)) out.push(value);
    return out;
  }
  if (Array.isArray(value)) { value.forEach(v => collectUrls(v, out)); return out; }
  if (typeof value === 'object') { Object.values(value).forEach(v => collectUrls(v, out)); return out; }
  return out;
}

export function sourcesOf(entry) {
  if (entry?.sources?.length) return entry.sources;
  if (sourceCache.has(entry.id)) return sourceCache.get(entry.id);
  let urls = [];
  try {
    const et = getET();
    urls = collectUrls(entry.factory?.(et?.models));
  } catch (e) {
    console.warn('[models] cannot resolve sources for', entry?.id, e?.message);
  }
  // Never cache an empty result: it usually means the native module wasn't
  // ready yet, and caching it made the entry 'absent' for the whole session.
  if (urls.length) sourceCache.set(entry.id, urls);
  return urls;
}

// ── Public API ──────────────────────────────────────────────────────────────

export const modelManager = {
  subscribe(l) { listeners.add(l); return () => listeners.delete(l); },

  snapshot(id) {
    return state.get(id) || { status: fetcher() ? 'absent' : 'unavailable', progress: 0 };
  },

  linked: () => !!fetcher(),

  /**
   * Ask the fetcher which files are already on disk and mark those entries
   * ready. Called once at boot and after any delete, so the screen is correct
   * before the user touches anything.
   */
  async refresh() {
    await loadKnown();
    const f = fetcher();
    if (!f) { emit(); return; }
    let downloaded = [];
    try {
      downloaded = (await (f.listDownloadedFiles?.() || f.listDownloadedModels?.() || [])) || [];
    } catch (e) {
      console.warn('[models] list failed', e?.message);
      return;
    }
    const have = downloaded.map(String);
    const hasAll = (urls) => urls.length > 0 && urls.every(u => have.some(d => onDisk(d, u)));
    for (const entry of catalogue()) {
      const cur = state.get(entry.id);
      if (cur?.status === 'downloading' || cur?.status === 'paused') continue;
      if (asserted.has(entry.id)) { set(entry.id, { status: 'ready', progress: 1 }); continue; }
      set(entry.id, { status: hasAll(sourcesOf(entry)) ? 'ready' : 'absent', progress: 0 });
    }
  },

  /**
   * Called by the engine host with what it knows about the model it binds:
   * loaded → ready; still fetching → downloading at `progress`.
   */
  reportEngine(id, { ready = false, progress = null } = {}) {
    if (!id) return;
    if (ready) {
      if (!asserted.has(id)) { asserted.add(id); saveKnown(); }
      const cur = state.get(id);
      if (cur?.status !== 'ready') set(id, { status: 'ready', progress: 1, error: null });
      return;
    }
    if (typeof progress === 'number' && progress > 0 && progress < 1) {
      setProgress(id, progress);
    }
  },

  /** Download without making the model active. */
  async install(id) {
    const f = fetcher();
    const entry = entryById(id);
    if (!f || !entry) return false;

    const urls = sourcesOf(entry);
    if (!urls.length) { set(id, { status: 'error', error: 'no_sources' }); return false; }

    set(id, { status: 'downloading', progress: 0, error: null });
    try {
      await f.fetch((p) => setProgress(id, p), ...urls);
      // Remembered across launches: only models the engine had LOADED were,
      // so after a restart a downloaded one showed "Download" again whenever
      // the on-disk file matching missed.
      if (!asserted.has(id)) { asserted.add(id); saveKnown(); }
      set(id, { status: 'ready', progress: 1 });
      lastTick.delete(id)
      return true;
    } catch (e) {
      lastTick.delete(id)
      // Cancelling rejects too; don't paint an error over a deliberate stop.
      if (state.get(id)?.status === 'absent') return false;
      set(id, { status: 'error', error: e?.message || 'download_failed' });
      return false;
    }
  },

  async pause(id) {
    const f = fetcher();
    const entry = entryById(id);
    if (!f || !entry) return;
    try { await f.pauseFetching?.(...sourcesOf(entry)); } catch {}
    set(id, { status: 'paused' });
  },

  async resume(id) {
    return this.install(id);
  },

  async cancel(id) {
    const f = fetcher();
    const entry = entryById(id);
    if (!f || !entry) return;
    // Mark first: install()'s catch reads this to tell a cancel from a failure.
    set(id, { status: 'absent', progress: 0, error: null });
    try { await f.cancelFetching?.(...sourcesOf(entry)); } catch {}
  },

  /**
   * Delete the weights. The caller is responsible for not deleting the model
   * that is currently loaded — ModelsScreen refuses, because the engine would
   * keep answering from memory and come back missing on the next launch.
   */
  async remove(id) {
    const f = fetcher();
    const entry = entryById(id);
    if (!f || !entry) return false;
    try {
      await f.deleteResources?.(...sourcesOf(entry));
      asserted.delete(id);
      saveKnown();
      set(id, { status: 'absent', progress: 0, error: null });
      return true;
    } catch (e) {
      set(id, { status: 'error', error: e?.message || 'delete_failed' });
      return false;
    }
  },
};

const fileName = (u) => String(u).split('/').pop().split('?')[0];

/**
 * The fetcher stores a file under a name derived from its whole url (host and
 * path with separators replaced), so the url-derived form identifies ONE
 * model's file. The bare name is a fallback for fetchers that store by name
 * only — and then only when it isn't a generic name every model shares.
 */
const GENERIC = new Set(['tokenizer.json', 'tokenizer_config.json', 'config.json', 'model.pte']);
function onDisk(downloadedPath, url) {
  const d = String(downloadedPath);
  const bare = String(url).replace(/^https?:\/\//, '').split('?')[0];
  if (d.includes(bare) || d.includes(bare.replace(/\//g, '_'))) return true;
  const name = fileName(url);
  return !GENERIC.has(name) && d.endsWith(`/${name}`);
}

export default modelManager;
