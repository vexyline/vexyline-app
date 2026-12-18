import { t as tx } from '../../i18n';
/**
 * Every backend implements this and nothing else. The context manager builds
 * a request; it never knows whether the answer came from ExecuTorch, a BYOK
 * key, or the user's own gateway.
 *
 *   generate(request, { onToken, signal }) -> { text, usage, meta }
 *   embed(texts, { signal })               -> { vectors, usage }   (optional)
 *   capabilities()                         -> ModelCapabilities
 *
 * request: {
 *   messages: [{ role: 'system'|'user'|'assistant', content }],
 *   temperature, maxTokens, stop, tools, responseFormat
 * }
 *
 * usage is ALWAYS returned, even when the backend doesn't report one: the
 * snapshot panel shows token counts for every message, and an on-device turn
 * with a blank row looks like a bug. Estimated counts are flagged as such.
 */

/**
 * A model's context window from its NAME, when nothing states it. The old
 * default (4096) made every unknown hosted model look tiny — tool results,
 * document reads and budgets were all cut to fit 4k. Explicit values
 * (preset, the connection's own) still win. Unknown hosted: 32k, conservative.
 */
export function inferContextWindow(model) {
  const m = String(model || '').toLowerCase();
  if (!m) return 32768;
  if (/gemini/.test(m)) return 1000000;
  if (/claude/.test(m)) return 200000;
  if (/gpt-?5|gpt-?4\.1|o[134](-|$)|o[134]-mini/.test(m)) return 200000;
  if (/gpt-?4o|gpt-?4-turbo|gpt-?4\.5/.test(m)) return 128000;
  if (/llama-?3\.[1-9]|llama-?4|llama3\.[1-9]/.test(m)) return 128000;
  if (/deepseek/.test(m)) return 64000;
  if (/qwen-?3|qwen2\.5|qwq/.test(m)) return 32768;
  if (/mistral-large|mistral-medium|mixtral|codestral|ministral/.test(m)) return 128000;
  if (/grok/.test(m)) return 128000;
  if (/kimi|moonshot/.test(m)) return 128000;
  if (/gpt-?3\.5/.test(m)) return 16384;
  return 32768;
}

export const CAPABILITY_DEFAULTS = {
  contextWindow: 4096,
  // 4096, not 1024: reasoning models spend output tokens THINKING, and 1024
  // could all go there — an empty reply "1024 tokens out". (On-device models
  // set their own limits.)
  maxOutput: 4096,
  supportsTools: false,
  supportsVision: false,
  supportsStreaming: true,
  supportsEmbeddings: false,
  costPer1kIn: 0,
  costPer1kOut: 0,
};

/**
 * The roles a connection can be assigned to. A role is what the app asks for;
 * the user decides which connection answers it. Adding a capability later
 * means adding a role here and a picker row — no call-site changes.
 */
export const ROLES = [
  { id: 'chat',      get label() { return tx('settings.roles.chat', 'Assistant replies'); },  kinds: ['llm'] },
  { id: 'translate', get label() { return tx('settings.roles.translate', 'Translation'); },        kinds: ['llm'] },
  { id: 'intent',    get label() { return tx('settings.roles.intent', 'Intent detection'); },   kinds: ['llm'] },
  { id: 'embed',     get label() { return tx('settings.roles.embed', 'Embeddings (search)'); }, kinds: ['embedding'] },
  { id: 'stt',       get label() { return tx('settings.roles.stt', 'Speech to text'); },     kinds: ['stt'] },
  { id: 'tts',       get label() { return tx('settings.roles.tts', 'Text to speech'); },     kinds: ['tts'] },
  { id: 'search',    get label() { return tx('settings.roles.search', 'Web search'); },         kinds: ['search'] },
  { id: 'vision',    get label() { return tx('settings.roles.vision', 'Seeing images'); },      kinds: ['llm'] },
  { id: 'image',     get label() { return tx('settings.roles.image', 'Image generation'); },    kinds: ['image'] },
];

/**
 * Presets only fill the form in. The stored connection is always explicit
 * (kind + baseUrl + model), so a preset changing upstream can never silently
 * repoint a connection the user already made.
 *
 * `models` are suggestions shown before the user taps "Fetch models", which
 * lists what their key can actually use. Model names change faster than app
 * releases; the fetched list is the source of truth, these are placeholders.
 *
 * `capabilities` are the service's usual limits, used for budgeting when the
 * connection doesn't set its own. Without them every hosted model was budgeted
 * like a 4k-token on-device model and long threads were summarised early.
 *
 * `wire` holds per-service request quirks the OpenAI-compatible adapter needs:
 *   tokenParam      'max_completion_tokens' for OpenAI (newer models reject
 *                   max_tokens), 'max_tokens' elsewhere
 *   sendTemperature false where some models reject non-default temperature
 *   streamUsage     whether `stream_options.include_usage` is understood
 */
export const PROVIDER_PRESETS = [
  {
    kind: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1',
    models: ['gpt-4.1-mini', 'gpt-4.1'], embedModels: ['text-embedding-3-small'],
    ttsModels: ['gpt-4o-mini-tts'], ttsVoices: ['alloy'], sttModels: ['gpt-4o-mini-transcribe', 'whisper-1'], imageModels: ['gpt-image-1'],
    keyHint: 'sk-…', docs: 'https://platform.openai.com/api-keys',
    capabilities: { contextWindow: 128000, maxOutput: 4096, maxLongOutput: 16000, supportsVision: true },
    wire: { tokenParam: 'max_completion_tokens', sendTemperature: false, streamUsage: true },
  },
  {
    kind: 'anthropic', label: 'Anthropic', baseUrl: 'https://api.anthropic.com',
    models: ['claude-sonnet-5', 'claude-opus-5', 'claude-haiku-4-5'],
    keyHint: 'sk-ant-…', docs: 'https://console.anthropic.com/settings/keys',
    capabilities: { contextWindow: 200000, maxOutput: 4096, maxLongOutput: 16000, supportsEmbeddings: false },
  },
  {
    // Round 66: the models of your Vexyline Cloud plan (Free included), no key of your own — the app
    // gets a models key from your Cloud account (services/server/cloudServices.js).
    kind: 'vexyline', label: 'Vexyline Cloud', baseUrl: 'https://cloud.vexyline.com/v1/cloud/v1',
    models: ['auto'], keyHint: 'vxc_…',
    capabilities: { contextWindow: 32768, maxOutput: 4096, maxLongOutput: 8000 },
    wire: { tokenParam: 'max_tokens', sendTemperature: true, streamUsage: false },
  },
  {
    kind: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1',
    models: ['llama-3.3-70b-versatile'], keyHint: 'gsk_…',
    // Round 138: Groq's Whisper — offered for Speech to text in Routing without setting it first.
    sttModels: ['whisper-large-v3-turbo', 'whisper-large-v3'],
    capabilities: { contextWindow: 128000, maxOutput: 4096, maxLongOutput: 8000 },
    wire: { tokenParam: 'max_tokens', sendTemperature: true, streamUsage: false },
  },
  {
    kind: 'gemini', label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: ['gemini-2.5-flash'], embedModels: ['text-embedding-004'],
    capabilities: { contextWindow: 1000000, maxOutput: 8192, maxLongOutput: 16000, supportsVision: true },
    wire: { tokenParam: 'max_tokens', sendTemperature: true, streamUsage: false },
  },
  {
    kind: 'custom', label: 'Custom / self-hosted', baseUrl: '',
    models: [], hint: 'Anything that speaks the OpenAI chat API: Ollama, vLLM, LM Studio, your own gateway.',
    capabilities: { contextWindow: 8192, maxOutput: 1024 },
    wire: { tokenParam: 'max_tokens', sendTemperature: true, streamUsage: false },
  },
  {
    kind: 'local', label: 'On this device', baseUrl: null, models: [],
    hint: 'ExecuTorch. No key, works offline.',
  },

  // ── Web search engines (purpose: 'search') — services/search/engines.js ──
  {
    kind: 'brave', purpose: 'search', label: 'Brave Search', baseUrl: null,
    keyHint: 'BSA…', docs: 'https://brave.com/search/api/',
    hint: 'General web search. Needs a Brave Search API key (free tier available).',
  },
  {
    kind: 'tavily', purpose: 'search', label: 'Tavily', baseUrl: null,
    keyHint: 'tvly-…', docs: 'https://app.tavily.com',
    hint: 'Search built for assistants: returns page text with each result.',
  },
  {
    kind: 'runner', purpose: 'runner', label: 'Command runner', baseUrl: 'http://192.168.1.10:8765',
    hint: 'A machine on your network that runs commands for assistants, with your approval each time. Start runner.py from github.com/vexyline/vexyline-tools there; the key is its token.',
  },
  {
    kind: 'duckduckgo', purpose: 'search', label: 'DuckDuckGo', baseUrl: null, noKey: true,
    hint: 'No key: reads DuckDuckGo\'s plain results page. Good relevance; it may slow down many searches in a row.',
  },
  {
    kind: 'bing', purpose: 'search', label: 'Bing', baseUrl: null, noKey: true,
    hint: 'No key: reads Bing\'s results page. Short queries are searched as written.',
  },
  {
    kind: 'searxng', purpose: 'search', label: 'SearXNG', baseUrl: '',
    hint: 'Your own SearXNG instance, no key. Enable JSON output on the instance.',
    // Public instances change often and many disable the JSON output this
    // needs — these are suggestions to try, not a promise. The current list
    // lives at searx.space; your own instance is the reliable option.
    instances: [
      'https://searx.be',
      'https://search.inetol.net',
      'https://baresearch.org',
      'https://priv.au',
      'https://searxng.site',
    ],
  },
];

/** Search engines are connections too, but never answer as a model. */
export const isSearchKind = (kind) => PROVIDER_PRESETS.find(p => p.kind === kind)?.purpose === 'search';
/** A machine that runs commands (tools/vexyline-runner), not a model. */
export const isRunnerKind = (kind) => PROVIDER_PRESETS.find(p => p.kind === kind)?.purpose === 'runner';

export const getPreset = (kind) => PROVIDER_PRESETS.find(p => p.kind === kind) || null;

/** chars/4 is close enough for budgeting and for a usage row marked "≈". */
export const estimateTokens = (text) => Math.ceil((String(text || '').length) / 4);

export function estimateUsage(messages, output) {
  const promptTokens = messages.reduce((n, m) => n + estimateTokens(m.content), 0);
  return {
    promptTokens,
    completionTokens: estimateTokens(output),
    totalTokens: promptTokens + estimateTokens(output),
    estimated: true,
  };
}

export function normalizeUsage(raw, fallback) {
  if (!raw) return fallback;
  // All zeros is no report (round 83: some Cloud models said 0 in · 0 out for real answers) — the estimate.
  const said = (raw.prompt_tokens ?? raw.input_tokens ?? 0) + (raw.completion_tokens ?? raw.output_tokens ?? 0) + (raw.total_tokens ?? 0);
  if (!said && fallback) return fallback;
  const promptTokens = raw.prompt_tokens ?? raw.input_tokens ?? fallback?.promptTokens ?? 0;
  const completionTokens = raw.completion_tokens ?? raw.output_tokens ?? fallback?.completionTokens ?? 0;
  return {
    promptTokens,
    completionTokens,
    totalTokens: raw.total_tokens ?? (promptTokens + completionTokens),
    estimated: false,
  };
}

/**
 * A model's job from its name — so a provider added with just
 * "gpt-image-2" or "gpt-4o-transcribe" as its model can be picked for Image
 * generation / Speech to text in Routing with no extra settings. Generic on
 * purpose: any OpenAI-compatible service (or a bridge that speaks the same
 * format) works the same way.
 */
export const isTranscribeModel = (m) => /transcri|whisper|(^|[-_/])stt([-_/]|$)/i.test(String(m || ''));
export const isImageModel = (m) => /(^|[-_/.])image([-_/.]|$)|dall-?e|flux|sdxl|stable-?diffusion|imagen|(^|[-_/])sd-?\d/i.test(String(m || ''))
  && !/vision|embed/i.test(String(m || ''));
export const isSpeechModel = (m) => /(^|[-_/])tts([-_/]|$)|kokoro/i.test(String(m || ''));
/** The model a connection uses for a task (null: it can't do it). */
export function taskModel(c, task) {
  if (!c) return null;
  // Round 138 ("in routing I am not even able to select the model for voice to text or text to voice"):
  // a provider that has such models (its preset's) does the job with its first one unless another is set.
  if (task === 'stt') return c.sttModel || (isTranscribeModel(c.model) ? c.model : null) || getPreset(c.kind)?.sttModels?.[0] || null;
  if (task === 'image') return c.imageModel || (isImageModel(c.model) ? c.model : null);
  if (task === 'tts') return c.ttsModel || (isSpeechModel(c.model) ? c.model : null) || getPreset(c.kind)?.ttsModels?.[0] || null;
  if (task === 'embed') return c.embedModel || null;
  return c.model || null;
}
/** Whether a connection's main model is for one special task only (not chat). */
export const isTaskOnlyModel = (m) => isTranscribeModel(m) || isImageModel(m) || isSpeechModel(m);
