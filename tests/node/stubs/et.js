export const isLLMAvailable = () => globalThis.__localAvailable === true;
export const llmModelId = () => 'qwen-test';
export const llmLabel = () => 'Qwen test';
export const interruptOnDevice = () => {};
export async function generateOnDevice(system, rest, onToken) { const t = 'local answer'; onToken?.(t, t); return t; }
// TTS: one float per character of text, at 1 kHz → 1 s of "audio" per 1000 chars.
export const isTTSAvailable = () => true;
export const ttsLang = () => globalThis.__ttsLang || 'en';
export const ttsSampleRate = () => 1000;
export const ttsVoiceId = () => 'test-voice';
export async function synthesizeSpeechOnDevice(text) { return new Float32Array(text.length * 20).fill(0.5); }
export const getET = () => null;
export const isLLMAvailableFlag = false;

export async function translateOnDevice() { return globalThis.__ondeviceResult ?? null; }

// ── On-device text embeddings (RAG meaning search) ─────────────────────────
let _embed = null;          // { modelId, forward(text) → Float32Array|number[] }
let _embedStatus = { modelId: null, progress: 0, ready: false, error: null };
const embedSubs = new Set();
export function registerEmbed(handle) { _embed = handle; }
export function setEmbedStatus(patch) { _embedStatus = { ..._embedStatus, ...patch }; embedSubs.forEach(fn => fn(_embedStatus)); }
export const embedStatus = () => _embedStatus;
export function subscribeEmbedStatus(fn) { embedSubs.add(fn); return () => embedSubs.delete(fn); }
export const localEmbedReady = (modelId) => !!_embed && _embed.modelId === modelId && _embedStatus.ready;
/** Embed texts on the device, one by one (the model runs one input at a time). */
export async function embedLocal(modelId, texts, { signal } = {}) {
  if (!localEmbedReady(modelId)) throw new Error('local_embedder_not_ready');
  const out = [];
  for (const t of texts) {
    if (signal?.aborted) throw new Error('aborted');
    const v = await _embed.forward(String(t || '').slice(0, 2000));
    out.push(Array.from(v));
  }
  return out;
}
