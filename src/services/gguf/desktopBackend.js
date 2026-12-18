/**
 * GGUF on the desktop app (round 117): the native side (desktop/src-tauri/src/models.rs) keeps the
 * files, downloads them (resuming, each part checked against its SHA-256) and runs llama.cpp's
 * llama-server on this computer only (127.0.0.1, a new key each start). The app then talks to it
 * like any OpenAI-compatible provider.
 */
import { invoke, channel } from '../../platform/desktop';

export default {
  kind: 'desktop',
  info: () => invoke('models_info'),
  list: () => invoke('models_list'),
  async download(spec, onProgress) {
    const ch = channel((m) => onProgress?.(m));
    try {
      return await invoke('models_download', { spec, onProgress: ch });
    } catch (e) {
      const msg = String(e?.message || e);
      throw Object.assign(new Error(msg), { code: /cancelled/.test(msg) ? 'cancelled' : 'download_failed' });
    }
  },
  cancel: (id) => invoke('models_cancel', { id }),
  remove: (id) => invoke('models_remove', { id }),
  importFile: () => invoke('models_import'),
  // gpu: 'auto' (the GPU when there is one — round 118) or 'cpu'.
  load: (id, { ctx = 8192, gpuLayers = null, gpu = 'auto' } = {}) => invoke('engine_start', { id, ctx, gpuLayers, gpu }),
  unload: () => invoke('engine_stop'),
  status: () => invoke('engine_status'),
  // Round 128: llama.cpp for this computer, when the app has none (→ the path of its llama-server).
  async install(onProgress) {
    const ch = channel((m) => onProgress?.(m));
    return invoke('engine_install', { onProgress: ch });
  },
};
