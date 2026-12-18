/**
 * A GGUF model on this device, behind the same interface as every other model (round 117).
 *
 *   desktop  the app's llama-server on 127.0.0.1 — an OpenAI-compatible endpoint; tool calls work
 *            (llama.cpp's --jinja templates);
 *   phone    llama.rn in the app — text in, tokens out (no tools: small phone models use them badly).
 *
 * The model loads on the first request (gguf/store.ensureGguf) and stays loaded; a stopped desktop
 * engine (killed, crashed) is started again once.
 */
import { CAPABILITY_DEFAULTS, estimateUsage } from '../types';
import { createOpenAICompatible } from './openaiCompatible';
import { ensureGguf, installedGguf, engineGone, ggufSnapshot } from '../../gguf/store';

/** Neutral messages → plain chat messages for llama.rn (text parts only; tool turns as text). Pure — tested. */
export function plainMessages(messages) {
  const text = (c) => (Array.isArray(c) ? c.map(p => (typeof p === 'string' ? p : p?.type === 'text' ? p.text : '')).filter(Boolean).join('\n') : String(c ?? ''));
  const out = [];
  for (const m of messages || []) {
    if (m.role === 'tool') { out.push({ role: 'user', content: `[tool result] ${text(m.content)}` }); continue; }
    const role = m.role === 'system' || m.role === 'assistant' ? m.role : 'user';
    const content = text(m.content);
    if (!content && role !== 'system') continue;
    out.push({ role, content });
  }
  return out;
}

const STOP = ['</s>', '<|end|>', '<|eot_id|>', '<|end_of_text|>', '<|im_end|>', '<|EOT|>', '<|END_OF_TURN_TOKEN|>', '<|end_of_turn|>', '<|endoftext|>', '<end_of_turn>'];

export function createGguf({ id = 'local', ggufId, desktop = false, ctx = null } = {}) {
  const asked = ctx || (desktop ? 8192 : 4096);
  // What the engine really has (llama.cpp caps it at the model's own length): the app's prompt is
  // fitted to it.
  let contextWindow = asked;
  let remote = null;   // { port, key, provider }
  const viaServer = async () => {
    const h = await ensureGguf(ggufId, { ctx: asked });
    if (h.ctx) contextWindow = h.ctx;
    if (!remote || remote.port !== h.port || remote.key !== h.key) {
      remote = { port: h.port, key: h.key, provider: createOpenAICompatible({ id, kind: 'custom', baseUrl: `http://127.0.0.1:${h.port}/v1`, apiKey: h.key, model: h.alias || 'local' }) };
    }
    return remote.provider;
  };
  const label = () => installedGguf(ggufId)?.name || ggufId;
  // Loaded already (Settings → Use loads it): its real context, before the first message is built.
  const loadedCtx = () => { const e = ggufSnapshot().engine; return e?.id === ggufId && e.handle?.ctx ? e.handle.ctx : null; };

  return {
    id, kind: 'local',
    capabilities: () => ({
      ...CAPABILITY_DEFAULTS, contextWindow: loadedCtx() || contextWindow, maxOutput: desktop ? 2048 : 768,
      supportsTools: desktop, supportsStreaming: true, costPer1kIn: 0, costPer1kOut: 0, model: ggufId, label: label(),
    }),
    // Installed = it can answer (it loads on the first request).
    available: () => !!installedGguf(ggufId) || !ggufSnapshot().loaded,

    async generate(request, opts = {}) {
      if (desktop) {
        let p = await viaServer();
        try {
          const r = await p.generate(request, opts);
          return { ...r, meta: { ...(r.meta || {}), model: ggufId, label: label(), provider: 'local', onDevice: true } };
        } catch (e) {
          if (e?.name === 'AbortError' || opts.signal?.aborted) throw e;
          // The engine is gone (closed, crashed): started again, once.
          if (!/ECONNREFUSED|Network|fetch|Failed|status 0|unreachable/i.test(String(e?.message || e?.detail || ''))) throw e;
          engineGone(ggufId); remote = null;
          p = await viaServer();
          const r = await p.generate(request, opts);
          return { ...r, meta: { ...(r.meta || {}), model: ggufId, label: label(), provider: 'local', onDevice: true } };
        }
      }
      const context = await ensureGguf(ggufId, { ctx: asked });
      const { signal } = opts;
      const onAbort = () => { context.stopCompletion?.().catch?.(() => {}); };
      signal?.addEventListener?.('abort', onAbort);
      let full = '';
      try {
        const r = await context.completion({
          messages: plainMessages(request.messages),
          n_predict: request.maxTokens || 768,
          temperature: request.temperature ?? 0.7,
          stop: STOP,
        }, (d) => { if (d?.token) { full += d.token; opts.onToken?.(d.token, full); } });
        if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        const out = r?.text ?? full;
        return { text: out, usage: estimateUsage(request.messages, out), meta: { model: ggufId, label: label(), provider: 'local', onDevice: true } };
      } finally {
        signal?.removeEventListener?.('abort', onAbort);
      }
    },

    async test() {
      if (!installedGguf(ggufId)) return { ok: false, error: 'not_downloaded' };
      await ensureGguf(ggufId, { ctx: asked });
      return { ok: true, sample: label() };
    },
  };
}

export default createGguf;
