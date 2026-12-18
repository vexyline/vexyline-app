/**
 * executorchService — the seam between React and the on-device models.
 *
 * ExecuTorch exposes its models as React hooks, which can't run in a service.
 * So ETModelProvider (at the app root) loads them and REGISTERS the handles
 * here; everything else imports this plain module. Register at the root, not
 * in RoomScreen — audio artifacts are generated from the Notebook too, and
 * unmounting the room used to take the engines down with it.
 *
 * Two things every caller depends on:
 *
 *   Availability vs. failure. `null` means "no engine here, fall back a tier".
 *   A throw means "the engine is loaded and broke" — surface it instead of
 *   silently re-running the whole turn against the server.
 *
 *   Registered metadata. Kokoro presets bundle model + voice + phonemizer at
 *   load time, so the resident engine speaks exactly one language at one
 *   sample rate. `ttsLang()` / `ttsSampleRate()` let callers check before
 *   assuming, rather than producing English phonemes for Spanish text.
 */

let _et = null;
let _initAttempted = false;

let _generation = 0;

export function beginRegistration() { return ++_generation; }

/**
 * Try to load react-native-executorch. Works in dev builds and production,
 * returns null in Expo Go (native module not linked).
 */
export function getET() {
  if (_initAttempted) return _et;
  _initAttempted = true;
  try {
    _et = require('react-native-executorch');
    return _et;
  } catch (e) {
    if (__DEV__) console.log('[ET] not available (Expo Go or not installed):', e.message);
    return null;
  }
}

export const isExecutorchLinked = () => !!getET();

// ── Registered handles ──────────────────────────────────────────────────────
let _llmGenerate = null;
let _llmSubscribeTokens = null;
let _llmInterrupt = null;
let _llmMeta = null;          // { modelId, label }

let _ttsForward = null;
let _ttsStream = null;
let _ttsMeta = null;          // { lang, voiceId, sampleRate }

let _stt = null;              // { stream, insert, stop }
let _sttMeta = null;          // { modelId, sampleRate, multilingual }

/**
 * @param generateFn        (chat) => Promise<string>
 * @param subscribeTokensFn (cb) => unsubscribe   — cb receives ACCUMULATED text
 * @param interruptFn       () => void            — halts an in-flight decode
 * @param meta              { modelId, label }
 */
export function registerLLM(generateFn, subscribeTokensFn, interruptFn, meta = {}) {
  _llmGenerate = generateFn;
  _llmSubscribeTokens = subscribeTokensFn;
  _llmInterrupt = interruptFn || null;
  _llmMeta = meta;
}

/**
 * @param forwardFn ({ text, speed }) => Promise<Float32Array>
 * @param streamFn  ({ text, speed, onNext }) => Promise<void>
 * @param meta      { lang, voiceId, sampleRate }
 */
export function registerTTS(forwardFn, streamFn, meta = {}) {
  _ttsForward = forwardFn;
  _ttsStream = streamFn;
  _ttsMeta = meta;
}

/**
 * @param handles { stream(opts) -> AsyncIterable, insert(Float32Array), stop() }
 * @param meta    { modelId, sampleRate, multilingual }
 */
export function registerSTT(handles, meta = {}) {
  _stt = handles;                       // null while loading — callers fall back
  _sttMeta = meta;
}

export function unregisterModels(gen) {
  if (gen !== undefined && gen !== _generation) return;
  _llmGenerate = null;
  _llmSubscribeTokens = null;
  _llmInterrupt = null;
  _llmMeta = null;
  _ttsForward = null;
  _ttsStream = null;
  _ttsMeta = null;
  _stt = null;
  _sttMeta = null;
}

// ── Availability probes ─────────────────────────────────────────────────────
export const isLLMAvailable = () => !!_llmGenerate;
export const isTTSAvailable = () => !!_ttsForward;
export const isTTSStreamAvailable = () => !!_ttsStream;

export const llmModelId = () => _llmMeta?.modelId || null;
export const llmLabel = () => _llmMeta?.label || null;
export const llmStatus = () => ({
  available: !!_llmGenerate,
  progress: _llmMeta?.downloadProgress ?? 0,
  error: _llmMeta?.error || null,
  modelId: _llmMeta?.modelId || null,
  label: _llmMeta?.label || null,
});

export const ttsStatus = () => ({
  available: !!_ttsForward,
  streaming: !!_ttsStream,
  progress: _ttsMeta?.downloadProgress ?? 0,
  error: _ttsMeta?.error || null,
  lang: ttsLang(),
  voiceId: ttsVoiceId(),
  sampleRate: ttsSampleRate(),
});

export const isSTTAvailable = () => !!_stt;
export const sttHandles = () => _stt;
export const sttSampleRate = () => _sttMeta?.sampleRate || 16000;
export const sttModelId = () => _sttMeta?.modelId || null;
export const sttIsMultilingual = () => !!_sttMeta?.multilingual;
export const sttStatus = () => ({
  available: !!_stt,
  ready: !!_sttMeta?.ready,
  progress: _sttMeta?.downloadProgress ?? 0,
  error: _sttMeta?.error || null,
  multilingual: !!_sttMeta?.multilingual,
  hasVAD: !!_sttMeta?.hasVAD,
  modelId: _sttMeta?.modelId || null,
});

export const ttsLang = () => _ttsMeta?.lang || null;
export const ttsVoiceId = () => _ttsMeta?.voiceId || null;
export const ttsSampleRate = () => _ttsMeta?.sampleRate || 24000;

/** 'en-US' / 'en_us' → 'en'. Kokoro presets are per-language, not per-region. */
const baseLang = (code) => String(code || '').toLowerCase().split(/[-_]/)[0];

/**
 * Can the resident voice speak this language? False → use expo-speech, which
 * covers every locale in speechService's LANG_TO_LOCALE map.
 */
export function canSpeakOnDevice(lang) {
  if (!_ttsForward) return false;
  const loaded = _ttsMeta?.lang;
  if (!loaded) return true;             // engine didn't report — assume yes
  return baseLang(loaded) === baseLang(lang);
}

// ── LLM ─────────────────────────────────────────────────────────────────────
/**
 * Generate a response using the on-device LLM.
 * `messages` should NOT include the system message — it's prepended here.
 *
 * NOTE ON THE TOKEN CALLBACK: react-native-executorch's `response` is the
 * ACCUMULATED text, not a delta. We pass it as both arguments so existing
 * `(token, full)` consumers keep working — never do `full += token` with this.
 *
 * @returns final text, or null when no on-device model is registered.
 * @throws  if the model is registered but generation fails — the caller
 *          decides whether to retry elsewhere or keep the partial output.
 */
export async function generateOnDevice(systemPrompt, messages, onToken) {
  if (!_llmGenerate) return null;

  const chat = systemPrompt
    ? [{ role: 'system', content: systemPrompt }, ...messages]
    : messages;

  let unsubscribe = null;
  let lastPartial = '';

  if (onToken && _llmSubscribeTokens) {
    unsubscribe = _llmSubscribeTokens((partial) => {
      lastPartial = partial ?? lastPartial;
      onToken(lastPartial, lastPartial);
    });
  }

  try {
    const full = await _llmGenerate(chat);
    // The subscription can miss the final emission; keep the longer of the two.
    if (full && full.length >= lastPartial.length) return full;
    return lastPartial || full || '';
  } catch (e) {
    console.warn('[ET] generateOnDevice error:', e.message);
    if (lastPartial) return lastPartial;   // interrupted mid-stream: keep it
    throw e;
  } finally {
    unsubscribe?.();
  }
}

/**
 * Translate via the on-device LLM. Tier 4 of the translation chain, and the
 * cheapest one that can honour register and domain.
 *
 * Returns null when no model is registered (fall back a tier). Throws only if
 * a registered model actually fails, per the availability-vs-failure rule.
 *
 * The strict output contract matters: a small model will happily answer
 * "Sure! Here's the translation: ..." and that string would be cached, spoken
 * and shown as if it were the translation.
 */
export async function translateOnDevice(text, from, to, hints = null) {
  if (!_llmGenerate) return null;
  if (!text?.trim() || !to) return null;

  const style = hints
    ? ` Register: ${hints.formality === 'auto' ? 'match the source' : hints.formality}.` +
      ` Domain: ${hints.domain}. Prefer literal accuracy over fluency.`
    : '';

  const system =
    `You are a translation engine. Translate the user's text from ${from} to ${to}.` +
    ` Output ONLY the translation. No quotes, no explanation, no notes,` +
    ` no source text.${style}`;

  const out = await generateOnDevice(system, [{ role: 'user', content: text }], null);
  if (!out) return null;

  const clean = out
    .trim()
    .replace(/^["'`]|["'`]$/g, '')
    // Strip a leading "Translation:" / "Spanish:" style preamble.
    .replace(/^(translation|traducción|перевод)\s*:\s*/i, '')
    .trim();

  if (!clean) return null;
  // Refusals and echoes are worse than falling through to the next tier.
  if (clean.toLowerCase() === text.trim().toLowerCase()) return null;
  if (clean.length > text.length * 4) return null;    // it started explaining

  return clean;
}

/** Halt an in-flight decode. Safe to call when nothing is running. */
export function interruptOnDevice() {
  try {
    _llmInterrupt?.();
  } catch (e) {
    console.warn('[ET] interrupt error:', e.message);
  }
}

// ── TTS ─────────────────────────────────────────────────────────────────────
/**
 * Synthesize one chunk of speech.
 *
 * There is NO voice parameter: the Kokoro preset chosen at load time carries
 * the voice. To change voice, change the loaded model (see ETModelProvider and
 * the `key` on ETModelHost).
 *
 * @returns Float32Array waveform, or null when no engine is registered.
 * @throws  if the engine is registered but synthesis fails.
 */
export async function synthesizeSpeechOnDevice(text, { speed = 1.0 } = {}) {
  if (!_ttsForward) return null;
  try {
    const waveform = await _ttsForward({ text, speed });
    return waveform ?? null;
  } catch (e) {
    console.warn('[ET] synthesizeSpeechOnDevice error:', e.message);
    throw e;
  }
}

/**
 * Stream TTS — calls onChunk with each Float32Array chunk as it arrives.
 *
 * `shouldContinue` lets the caller bail out mid-stream (stop button). Without
 * it, every queued chunk still plays after you've asked it to stop, which is
 * how an interrupted message ends up playing underneath the next one.
 *
 * @returns true if the on-device path ran, false if no engine (caller falls
 *          back to expo-speech).
 */
export async function streamSpeechOnDevice(text, onChunk, { speed = 1.0, shouldContinue } = {}) {
  if (!_ttsStream) return false;
  try {
    await _ttsStream({
      text,
      speed,
      onNext: async (chunk) => {
        if (shouldContinue && !shouldContinue()) return;
        await onChunk(chunk);
      },
    });
    return true;
  } catch (e) {
    console.warn('[ET] streamSpeechOnDevice error:', e.message);
    return false;
  }
}

// ── Diagnostics ─────────────────────────────────────────────────────────────
/** Snapshot for a Settings "on-device AI" panel or a bug report. */
export function executorchStatus() {
  return { linked: isExecutorchLinked(), llm: llmStatus(), tts: ttsStatus(), stt: sttStatus() };
}


// ── On-device text embeddings (RAG semantic search) ─────────────────────────
let _embed = null;          // { modelId, forward(text) → Float32Array|number[] }
let _embedStatus = { modelId: null, progress: 0, ready: false, error: null };
const embedSubs = new Set();
export function registerEmbed(handle) { _embed = handle; }
export function setEmbedStatus(patch) { _embedStatus = { ..._embedStatus, ...patch }; embedSubs.forEach(fn => fn(_embedStatus)); }
export const embedStatus = () => _embedStatus;
export function subscribeEmbedStatus(fn) { embedSubs.add(fn); return () => embedSubs.delete(fn); }
export const localEmbedReady = (modelId) => !!_embed && _embed.modelId === modelId && _embedStatus.ready;
/** Embed texts on the device, one by one (the model runs one input at a time). */
import { embedSafeText } from './rag/embedText';

export async function embedLocal(modelId, texts, { signal } = {}) {
  if (!localEmbedReady(modelId)) throw new Error('local_embedder_not_ready');
  const out = [];
  for (const t of texts) {
    if (signal?.aborted) throw new Error('aborted');
    const v = await _embed.forward(embedSafeText(t));
    out.push(Array.from(v));
    await new Promise(r => setTimeout(r, 0));   // the UI gets its frames between passages
  }
  return out;
}
