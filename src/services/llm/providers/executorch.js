/**
 * The on-device model behind the same interface as every hosted one.
 *
 * This is the point of the registry: a room using the local model and a room
 * using someone's vLLM box run identical code, and the snapshot panel reports
 * both the same way. `usage` is estimated here — ExecuTorch doesn't report
 * token counts — and flagged `estimated: true` so the UI can say "≈".
 *
 * Availability is checked at CALL time, not at build time: the engine may
 * still have been downloading when the screen mounted.
 */
import {
  generateOnDevice, interruptOnDevice, isLLMAvailable, llmModelId, llmLabel,
} from '../../executorchService';
import { CAPABILITY_DEFAULTS, estimateUsage } from '../types';

export function createExecuTorch({ id, model, capabilities = {} } = {}) {
  return {
    id: id || 'local',
    kind: 'local',

    capabilities: () => ({
      ...CAPABILITY_DEFAULTS,
      contextWindow: 4096,
      maxOutput: 512,
      supportsTools: false,
      supportsStreaming: true,
      costPer1kIn: 0,
      costPer1kOut: 0,
      ...capabilities,
      model: model || llmModelId(),
      label: llmLabel(),
    }),

    available: () => isLLMAvailable(),

    async generate({ messages }, { onToken, signal } = {}) {
      if (!isLLMAvailable()) throw new Error('local_model_unavailable');

      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      const rest = messages.filter(m => m.role !== 'system');

      // The abort signal maps onto the decoder's interrupt; without this a
      // stopped generation keeps burning the CPU with nobody reading it.
      const onAbort = () => interruptOnDevice();
      signal?.addEventListener?.('abort', onAbort);

      try {
        const text = await generateOnDevice(system, rest, onToken
          ? (token, full) => onToken(token, full)
          : null);
        const out = text || '';
        return {
          text: out,
          usage: estimateUsage(messages, out),
          meta: { model: llmModelId(), label: llmLabel(), provider: 'local', onDevice: true },
        };
      } finally {
        signal?.removeEventListener?.('abort', onAbort);
      }
    },

    async test() {
      if (!isLLMAvailable()) return { ok: false, error: 'not_loaded' };
      return { ok: true, sample: llmLabel() || 'on-device' };
    },
  };
}

export default createExecuTorch;
