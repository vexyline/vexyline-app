/**
 * WHAT A GGUF MODEL IS (round 137 — "No se pudo cargar Qwen3-ASR-1.7B-Q4_K_M.gguf: … unknown model
 * architecture: 'qwen3_asr'"). Hugging Face's GGUF search also finds speech, picture and embedding
 * models; llama.cpp's server answers only with chat (text) models. These say which is which — from
 * the repository's task, from the file's header (the desktop reads `general.architecture`), or from
 * llama.cpp's own words — so the app shows a speech model as one instead of a cryptic failure.
 * Pure — tested.
 */

const SPEECH_TASKS = new Set(['automatic-speech-recognition', 'text-to-speech', 'text-to-audio', 'audio-to-audio', 'audio-classification', 'voice-activity-detection']);
const PICTURE_TASKS = new Set(['text-to-image', 'image-to-image', 'unconditional-image-generation', 'image-classification', 'image-segmentation', 'object-detection', 'depth-estimation', 'text-to-video', 'image-to-video']);
const EMBEDDING_TASKS = new Set(['feature-extraction', 'sentence-similarity', 'text-ranking']);

/** A repository's Hugging Face task → 'speech' | 'picture' | 'embedding' | null (a chat model, or not said). */
export function kindOfTask(task) {
  const t = String(task || '').toLowerCase();
  if (SPEECH_TASKS.has(t)) return 'speech';
  if (PICTURE_TASKS.has(t)) return 'picture';
  if (EMBEDDING_TASKS.has(t)) return 'embedding';
  return null;
}

/** An architecture name (the GGUF header's) → the same kinds; mirrors desktop models.rs `not_chat`. */
export function kindOfArch(arch) {
  const a = String(arch || '').toLowerCase();
  if (!a) return null;
  if (/asr|whisper|tts|wav|audio/.test(a) || a === 'parakeet' || a === 'moonshine') return 'speech';
  if (a === 'clip' || a.includes('diffusion') || a.startsWith('sd') || a === 'flux' || a.includes('vae')) return 'picture';
  if (a.includes('bert') || a === 't5encoder' || a.includes('embed')) return 'embedding';
  return null;
}

/** A repository name that says "ASR", "whisper", "TTS"… (when it states no task). */
export function kindOfName(repo) {
  const n = String(repo || '').toLowerCase();
  if (/(^|[\W_])(asr|whisper|tts|parakeet|moonshine|speech)([\W_]|$)/.test(n)) return 'speech';
  if (/(^|[\W_])(embed|embedding|bge|e5|gte)([\W_]|$)/.test(n)) return 'embedding';
  return null;
}

/** Everything known about a model → its kind (null: a chat model). */
export const kindOf = ({ task, arch, repo } = {}) => kindOfArch(arch) || kindOfTask(task) || kindOfName(repo);

/**
 * Why a model did not load, made readable. → { kind, arch } when it is not a chat model (the
 * desktop's own `not_chat:<kind>:<arch>`, or llama.cpp's "unknown model architecture: 'x'"),
 * { arch, unknown: true } for an architecture this llama.cpp doesn't know yet; null otherwise.
 */
export function loadProblem(message) {
  const m = String(message || '');
  const own = /not_chat:(speech|picture|embedding):([\w.-]{1,64})/.exec(m);
  if (own) return { kind: own[1], arch: own[2] };
  const lc = /unknown model architecture:\s*'([\w.-]{0,64})'/.exec(m);
  // Round 138: '' — the file does not say what model it is (a damaged download, or an unusual quant).
  if (lc && !lc[1]) return { arch: '', unknown: true, missing: true };
  if (lc) { const kind = kindOfArch(lc[1]); return kind ? { kind, arch: lc[1] } : { arch: lc[1], unknown: true }; }
  return null;
}

/** The sentence shown for a load problem (or the raw reason). `t` is the app's translator. */
export function loadProblemText(message, name, t) {
  const p = loadProblem(message);
  if (!p) return t('gguf.loadFailed', 'Could not load {{name}}: {{why}}', { name, why: String(message || '').slice(0, 300) });
  if (p.kind === 'speech') return t('gguf.notChatSpeech', '{{name}} is a speech model ({{arch}}): it turns voice into text, it can\'t answer. llama.cpp runs chat models — pick one such as Qwen3. Voice typing already works with the app\'s own speech recognition.', { name, arch: p.arch });
  if (p.kind === 'picture') return t('gguf.notChatPicture', '{{name}} is a picture model ({{arch}}), not a chat model — llama.cpp can\'t answer with it. Pick a chat model such as Qwen3.', { name, arch: p.arch });
  if (p.kind === 'embedding') return t('gguf.notChatEmbedding', '{{name}} is an embedding model ({{arch}}): it compares texts, it can\'t answer. Pick a chat model such as Qwen3.', { name, arch: p.arch });
  if (p.missing) return t('gguf.archMissing', '{{name}} does not say what kind of model it is — the download may be damaged, or it is an unusual (pruned or experimental) build. Download it again, or pick another file of that model.', { name });
  return t('gguf.archUnknown', 'This llama.cpp doesn\'t know {{name}}\'s architecture ({{arch}}) yet. A newer llama.cpp may — or pick another model.', { name, arch: p.arch });
}

/** The short label shown beside a repository or a model of that kind. */
export function kindLabel(kind, t) {
  if (kind === 'speech') return t('gguf.kindSpeech', 'Speech model — not for chat');
  if (kind === 'picture') return t('gguf.kindPicture', 'Picture model — not for chat');
  if (kind === 'embedding') return t('gguf.kindEmbedding', 'Embedding model — not for chat');
  return null;
}
