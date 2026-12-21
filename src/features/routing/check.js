/**
 * "CHECK THE ORDER" (round 133): each step of a job's order, tried for real, one after another —
 * reachable, its key accepted, how quickly it answered. The same test as a provider's own Test button
 * (its provider.test()), so a broken fallback is found before the day it is needed.
 */
import { connectionById, resolveProvider } from '../../services/llm/registry';
import { describeLLMError } from '../../services/llm/errors';
import { t as tx } from '../../i18n';

/** A step's result: { ok, ms, text } (pure over the clock and the test — tested). */
export async function timed(run, now = () => Date.now()) {
  const t0 = now();
  try {
    const out = await run();
    return { ok: true, ms: Math.max(0, now() - t0), text: out?.model || '' };
  } catch (e) {
    return { ok: false, ms: Math.max(0, now() - t0), text: describeLLMError(e) + (e?.detail ? ` ${e.detail}` : '') };
  }
}

/** Jobs whose model is not a chat model: the provider is reached and its key accepted (its list of
 *  models) — a chat test would fail on an image-only or speech-only connection. */
const LIST_ONLY = new Set(['image', 'tts', 'stt', 'embed']);

/** One device connection: does it answer (for this job)? */
export function checkDeviceStep(id, job = 'chat') {
  return timed(async () => {
    const c = connectionById(id);
    if (!c) throw new Error(tx('errors.providerRemoved', 'This provider was removed.'));
    const provider = await resolveProvider(c);
    if (LIST_ONLY.has(job) && typeof provider.listModels === 'function') {
      const list = await provider.listModels();
      return { model: Array.isArray(list) ? `${list.length} models` : '' };
    }
    return provider.test();
  });
}

/** How a result reads in a line: "412 ms", "1.8 s". Pure. */
export const msText = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`);

/** The result kept on the connection (its badge in Providers, the ⚠ in Routing). */
export function statusAction(id, r) {
  return { type: 'connections/setConnectionStatus', payload: { id, ok: !!r?.ok, ...(r?.ok ? {} : { error: String(r?.text || '').slice(0, 300) }) } };
}
