/**
 * LLM registry — the single place that knows which on-device models exist.
 *
 * Assistants store `model: 'lfm2-350m'` — the ID STRING, never the factory.
 * Factories aren't serialisable and would poison redux-persist.
 *
 * Accessor naming: react-native-executorch's `pair(base, quant)` defaults to
 * the QUANTIZED variant (`opts.quant !== false`), so there is no `_quantized`
 * suffix on the accessor. Pass `{ quant: false }` for full precision.
 */
import { models } from 'react-native-executorch';

export const LLM_MODELS = [
  {
    id: 'smollm2-360m',
    label: 'SmolLM2 360M',
    mb: 270,
    tier: 'fastest',
    desc: 'Smallest and quickest. Short replies, limited reasoning.',
    factory: () => models.llm.smollm2_1_360m(),
  },
  {
    id: 'lfm2-350m',
    label: 'LFM2.5 350M',
    mb: 260,
    tier: 'fast',
    desc: 'Good default. Fast on mid-range phones.',
    factory: () => models.llm.lfm2_5_350m(),
  },
  {
    id: 'qwen2.5-0.5b',
    label: 'Qwen2.5 0.5B',
    mb: 390,
    tier: 'balanced',
    desc: 'Better multilingual coverage than LFM2.',
    factory: () => models.llm.qwen2_5_0_5b(),
  },
  {
    id: 'qwen3-0.6b',
    label: 'Qwen3 0.6B',
    mb: 420,
    tier: 'quality',
    desc: 'Stronger reasoning, noticeably slower to first token.',
    factory: () => models.llm.qwen3_0_6b(),
  },
  {
    id: 'lfm2-1.2b',
    label: 'LFM2.5 1.2B',
    mb: 900,
    tier: 'quality',
    desc: 'Best quality on device. Needs a recent phone and patience.',
    factory: () => models.llm.lfm2_5_1_2b_instruct(),
  },
];

export const DEFAULT_LLM_ID = 'lfm2-350m';

export const getLLMModel = (id) =>
  LLM_MODELS.find(m => m.id === id) ||
  LLM_MODELS.find(m => m.id === DEFAULT_LLM_ID);

export const STT_MODELS = [
  { id: 'whisper-tiny-en',  label: 'Whisper tiny (English)', mb: 75,  multilingual: false,
    factory: (m) => m.speech_to_text.whisper_tiny_en() },
  { id: 'whisper-tiny',     label: 'Whisper tiny',           mb: 150, multilingual: true,
    factory: (m) => m.speech_to_text.whisper_tiny() },
  { id: 'whisper-base',     label: 'Whisper base',           mb: 290, multilingual: true,
    factory: (m) => m.speech_to_text.whisper_base() },
];
export const DEFAULT_STT_ID = 'whisper-tiny';
export const getSTTModel = (id) => STT_MODELS.find(m => m.id === id) || STT_MODELS[1];

export const LLM_TIERS = ['fastest', 'fast', 'balanced', 'quality'];
