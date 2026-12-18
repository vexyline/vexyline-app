/**
 * GGUF MODELS ON THIS DEVICE (round 117) — what is installed, what is downloading, which one is loaded.
 * One store for the phone (llama.rn) and the desktop app (its llama-server); the platform part is a
 * BACKEND (desktopBackend.js / phoneBackend.js) with the same shape:
 *
 *   info()                     → { ram, cpus, os, arch, engine: { found, where } }
 *   list()                     → [model]  (model: { id, name, repo, quant, size, path, external, addedAt })
 *   download(spec, onProgress) → model    (spec: { id, repo, name, quant, parts: [{ url, path, size, sha256 }] })
 *   cancel(id), remove(id), importFile() → model | null
 *   load(id, { ctx, gpu })     → engine handle (desktop: { port, key, alias, ctx, on }; phone: a llama.rn context)
 *   runsOn(handle)             → { gpu, device, layers, fallback } — where the model runs (round 118)
 *   unload()
 *
 * The model a user picks becomes the device's assistant model: ui.activeLLMModel = 'gguf:<id>' — the
 * same "On this device" connection then answers with it (llm/providers/gguf.js).
 */
import { fileUrl } from './hf';
import { loadProblem, loadProblemText } from './kind';
import { t as tx } from '../../i18n';

export const PREFIX = 'gguf:';
export const isGgufActive = (activeId) => String(activeId || '').startsWith(PREFIX);
export const ggufIdOf = (activeId) => (isGgufActive(activeId) ? String(activeId).slice(PREFIX.length) : null);

/** A model's id from where it came from (repo + its first file). Pure — tested. */
export const modelIdOf = (repo, path) => `${repo}/${path}`;

/**
 * Round 130: a download's speed (bytes a second), smoothed — fed each progress tick's bytes so far.
 * `now` for tests.
 */
export function rateMeter(now = () => Date.now()) {
  let t0 = now(); let d0 = 0; let speed = 0;
  return (done) => {
    const t = now(); const dt = (t - t0) / 1000;
    if (dt >= 0.5) {
      const inst = Math.max(0, (done - d0) / dt);
      speed = speed ? speed * 0.7 + inst * 0.3 : inst;
      t0 = t; d0 = done;
    }
    return speed;
  };
}

/** What a download needs, from a repository's model (hf.ggufFilesFrom). Pure — tested. */
export function downloadSpec(repo, model, license = null) {
  return {
    id: modelIdOf(repo, model.path), repo, name: model.name, quant: model.quant, size: model.size, license,
    parts: model.parts.map(p => ({ url: fileUrl(repo, p.path), path: p.path, size: p.size, sha256: p.sha256 || null })),
  };
}

let backend = null;
let backendTried = false;
/** This platform's backend (null: none here — the web in a browser). */
export async function ggufBackend() {
  if (backendTried) return backend;
  backendTried = true;
  try {
    // eslint-disable-next-line global-require
    const { can, IS_DESKTOP } = require('../../platform/capabilities');
    if (!can('ggufModels')) return (backend = null);
    // eslint-disable-next-line global-require
    backend = IS_DESKTOP ? require('./desktopBackend').default : require('./phoneBackend').default;
  } catch (e) {
    console.warn('[gguf] no backend', e?.message);
    backend = null;
  }
  return backend;
}
/** Tests and the desktop's own tests put a backend in. */
export function setGgufBackend(b) { backend = b; backendTried = true; }

// ── state ────────────────────────────────────────────────────────────────
let state = { installed: [], downloads: {}, engine: { id: null, state: 'idle', error: null }, info: null, loaded: false, engineInstall: null };
const subs = new Set();
const emit = () => subs.forEach(f => { try { f(); } catch { /* its own */ } });
const set = (patch) => { state = { ...state, ...patch }; emit(); };
export const ggufSubscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const ggufSnapshot = () => state;

export async function refreshGguf() {
  const b = await ggufBackend();
  if (!b) return state;
  const [installed, info] = await Promise.all([b.list().catch(() => state.installed), state.info ? state.info : b.info().catch(() => null)]);
  set({ installed, info, loaded: true });
  return state;
}

export async function downloadGguf(spec) {
  const b = await ggufBackend();
  if (!b) throw Object.assign(new Error('not_here'), { code: 'not_here' });
  if (state.downloads[spec.id]?.state === 'downloading') return null;
  const put = (d) => set({ downloads: { ...state.downloads, [spec.id]: { ...(state.downloads[spec.id] || {}), ...d } } });
  put({ state: 'downloading', done: 0, total: spec.size, error: null, name: spec.name, speed: 0 });
  const rate = rateMeter();
  try {
    const model = await b.download(spec, ({ done, total }) => put({ done, total: total || spec.size, speed: rate(done) }));
    const downloads = { ...state.downloads }; delete downloads[spec.id];
    set({ downloads });
    await refreshGguf();
    return model;
  } catch (e) {
    put({ state: e?.code === 'cancelled' ? 'cancelled' : 'failed', error: e?.code === 'cancelled' ? null : String(e?.message || e) });
    throw e;
  }
}

export async function cancelGguf(id) {
  const b = await ggufBackend();
  await b?.cancel(id);
}
export function forgetFailedDownload(id) {
  const downloads = { ...state.downloads }; delete downloads[id];
  set({ downloads });
}

export async function removeGguf(id) {
  const b = await ggufBackend();
  if (!b) return;
  if (state.engine.id === id) await unloadGguf();
  await b.remove(id);
  await refreshGguf();
}

export async function importGguf() {
  const b = await ggufBackend();
  if (!b) return null;
  const m = await b.importFile();
  if (m) await refreshGguf();
  return m;
}

// ── the engine: one model loaded at a time ───────────────────────────────
let loading = null;
/**
 * The GPU (round 118 — "GPU should work as default"): 'auto' — llama.cpp puts as much of the model on
 * the GPU as fits (Metal, Vulkan; OpenCL on Adreno phones) and falls back to the CPU by itself; 'cpu' —
 * never the GPU. Settings → GGUF models; kept in ui.ggufGpu (RootNavigator hands it here).
 */
let gpuPref = 'auto';
export const GPU_CHOICES = ['auto', 'cpu'];
export const ggufGpuPref = () => gpuPref;
export function setGgufGpuPref(p) {
  const next = p === 'cpu' ? 'cpu' : 'auto';
  if (next === gpuPref) return;
  gpuPref = next;
  // The loaded model runs the old way: unloaded, the next answer loads it the new way.
  if (state.engine.id) unloadGguf().catch(() => {});
}
/** Where a handle runs, the same shape on both. Pure — tested. */
export function runsOnOf(handle) {
  if (!handle) return null;
  if (handle.on) return { gpu: !!handle.on.gpu, device: handle.on.device || null, layers: handle.on.layers || null, fallback: handle.on.fallback || null };
  if (typeof handle.gpu === 'boolean') {
    const dev = Array.isArray(handle.devices) ? handle.devices.filter(Boolean).join(', ') : null;
    return { gpu: handle.gpu, device: handle.gpu ? (dev || null) : null, layers: null, fallback: handle.vexyFallback || (handle.gpu ? null : handle.reasonNoGPU || null) };
  }
  return null;
}
/**
 * Round 128: the engine itself, where the app has none yet (the desktop app built without llama.cpp,
 * or a machine it was not bundled for): the backend gets llama.cpp's build for this computer. While it
 * downloads, `state.engineInstall` = { done, total } (the models screen and the model's loading show it).
 */
let installing = null;
export async function ensureEngine() {
  const b = await ggufBackend();
  if (!b?.install) return true;
  if (!state.info) await refreshGguf().catch(() => {});
  if (state.info?.engine?.found) return true;
  if (installing) return installing;
  installing = (async () => {
    set({ engineInstall: { done: 0, total: 0, error: null, speed: 0 } });
    const rate = rateMeter();
    try {
      const where = await b.install((p) => set({ engineInstall: { done: p?.done || 0, total: p?.total || 0, error: null, speed: rate(p?.done || 0) } }));
      set({ engineInstall: null, info: { ...(state.info || {}), engine: { found: true, where } } });
      refreshGguf().catch(() => {});
      return true;
    } catch (e) {
      set({ engineInstall: { done: 0, total: 0, error: String(e?.message || e) } });
      throw Object.assign(new Error(String(e?.message || e)), { code: 'engine_install_failed' });
    } finally { installing = null; }
  })();
  return installing;
}

/** The model loaded and ready (loads it, or switches to it). → the backend's handle. */
export async function ensureGguf(id, opts = {}) {
  const b = await ggufBackend();
  if (!b) throw Object.assign(new Error('local_model_unavailable'), { code: 'not_here' });
  if (state.engine.id === id && state.engine.state === 'ready' && state.engine.handle) return state.engine.handle;
  if (loading?.id === id) return loading.promise;
  const promise = (async () => {
    set({ engine: { id, state: 'loading', error: null, handle: null } });
    try {
      await ensureEngine();
      const handle = await b.load(id, { ...opts, gpu: gpuPref });
      set({ engine: { id, state: 'ready', error: null, handle, on: runsOnOf(handle) } });
      return handle;
    } catch (e) {
      const why = String(e?.message || e);
      set({ engine: { id, state: 'error', error: why, handle: null } });
      // Round 137: a model that can never answer (a speech model…) says so in words, wherever it's asked.
      if (loadProblem(why)) {
        const name = state.installed.find(m => m.id === id)?.name || id.split('/').pop();
        throw Object.assign(new Error(loadProblemText(why, name, tx)), { code: 'not_chat', cause: why });
      }
      throw e;
    } finally { loading = null; }
  })();
  loading = { id, promise };
  return promise;
}
/** This model is loaded and ready (nothing to load before it answers). */
export const ggufLoaded = (id) => state.engine.id === id && state.engine.state === 'ready' && !!state.engine.handle;
export async function unloadGguf() {
  const b = await ggufBackend();
  try { await b?.unload(); } finally { set({ engine: { id: null, state: 'idle', error: null, handle: null } }); }
}
/** The engine stopped by itself (crashed, killed): the next request loads it again. */
export function engineGone(id) {
  if (state.engine.id === id) set({ engine: { id: null, state: 'idle', error: null, handle: null } });
}
export const installedGguf = (id) => state.installed.find(m => m.id === id) || null;
