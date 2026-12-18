/**
 * One adapter for every backend that speaks the OpenAI chat API: OpenAI,
 * Groq, Gemini's compatibility endpoint, Ollama, vLLM, LM Studio, and whatever
 * the user runs on their own domain. The differences are a base URL and a few
 * request quirks (`wire`, from the preset — see types.js).
 *
 * Streaming goes through transport.streamSSE (XMLHttpRequest), because React
 * Native's fetch cannot read a response body incrementally. A server that
 * ignores `stream: true` and answers with one JSON object still works: the
 * full text is parsed at the end.
 *
 * TOOLS: neutral { name, description, parameters } → { type: 'function' };
 * neutral assistant `toolCalls` → tool_calls, neutral { role: 'tool' } →
 * { role: 'tool', tool_call_id }. Streamed tool calls arrive as fragments per
 * index and are assembled here. `request.model` overrides the model per call.
 *
 * GEMINI THOUGHT SIGNATURES. Gemini's thinking models attach
 * `extra_content.google.thought_signature` to every tool call and reject the
 * next request (HTTP 400 "function call is missing a thought signature")
 * unless it is sent back unchanged. Any `extra_content` on a tool call is
 * therefore kept (toolCall.extra) and echoed in the assistant turn.
 *
 * `onToken(delta, full)`: both, because the on-device path emits accumulated
 * text and callers that read only the second argument must behave the same on
 * either path.
 */
import { CAPABILITY_DEFAULTS, normalizeUsage, estimateUsage, inferContextWindow } from '../types';
import { streamSSE, requestJSON } from '../transport';

const trim = (u) => String(u || '').replace(/\/+$/, '');
const DEFAULT_WIRE = { tokenParam: 'max_tokens', sendTemperature: true, streamUsage: false };

export function createOpenAICompatible({
  id, kind = 'custom', baseUrl, apiKey, model, embedModel, headers = {}, capabilities = {},
  wire = {}, presetCapabilities = {},
}) {
  const root = trim(baseUrl);
  const w = { ...DEFAULT_WIRE, ...wire };

  const auth = () => ({
    'Content-Type': 'application/json',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...headers,
  });

  const wireMessages = (messages) => messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: String(m.content ?? '') };
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map(tc => ({
          id: tc.id, type: 'function', function: { name: tc.name, arguments: JSON.stringify(tc.args || {}) },
          ...(tc.extra ? { extra_content: tc.extra } : {}),
        })),
      };
    }
    if (Array.isArray(m.content)) {
      // Neutral parts → OpenAI content parts (images as data URLs).
      return {
        role: m.role,
        content: m.content.map(p => (p.type === 'image'
          ? { type: 'image_url', image_url: { url: `data:${p.mime || 'image/jpeg'};base64,${p.data}` } }
          : { type: 'text', text: String(p.text ?? '') })),
      };
    }
    return { role: m.role, content: m.content };
  });
  const wireTools = (tools) => tools.map(t => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters || { type: 'object', properties: {} } },
  }));
  const parseArgs = (s) => {
  // Arguments that do not parse were CUT (the reply hit its length limit
  // mid-call) — said so, never silently turned into {} (create_app then got
  // an empty html nine times in a row).
  try { return s ? JSON.parse(s) : {}; } catch { return { __cut: true, __chars: String(s || '').length, __raw: String(s || '') }; }
};

  const requestBody = ({ messages, temperature, maxTokens, stop, tools, model: modelOverride }, stream) => ({
    model: modelOverride || model,
    messages: wireMessages(messages),
    ...(w.sendTemperature && temperature != null ? { temperature } : {}),
    ...(maxTokens ? { [w.tokenParam]: maxTokens } : {}),
    ...(stop ? { stop } : {}),
    ...(tools?.length ? { tools: wireTools(tools) } : {}),
    ...(stream ? { stream: true } : {}),
    ...(stream && w.streamUsage ? { stream_options: { include_usage: true } } : {}),
  });

  const fromJSON = (j) => ({
    text: j?.choices?.[0]?.message?.content || '',
    toolCalls: (j?.choices?.[0]?.message?.tool_calls || []).map(tc => ({
      id: tc.id, name: tc.function?.name, args: parseArgs(tc.function?.arguments),
      ...(tc.extra_content ? { extra: tc.extra_content } : {}),
    })),
    stopReason: j?.choices?.[0]?.finish_reason || null,
    usage: j?.usage || j?.x_groq?.usage || null,
  });

  return {
    id: id || 'openai-compatible',
    kind,

    capabilities: () => ({
      ...CAPABILITY_DEFAULTS,
      contextWindow: inferContextWindow(model),   // from the model's name; explicit values below win
      supportsTools: true,
      supportsEmbeddings: !!embedModel,
      ...presetCapabilities,
      ...capabilities,
      model,
    }),

    async generate(request, { onToken, onToolDelta, signal } = {}) {
      const { messages } = request;
      const url = `${root}/chat/completions`;

      if (!onToken) {
        const j = await requestJSON({
          url, method: 'POST', headers: auth(), body: requestBody(request, false), signal, timeoutMs: 120000,
        });
        const { text, usage, toolCalls, stopReason } = fromJSON(j);
        return {
          text,
          toolCalls,
          stopReason,
          usage: normalizeUsage(usage, estimateUsage(messages, text)),
          meta: { model: j?.model || model, provider: id, streamed: false },
        };
      }

      let text = '';
      let usage = null;
      let servedModel = null;
      let stopReason = null;
      const calls = new Map();   // index -> { id, name, args }
      // Where the wait goes (sent → headers → first chunk → done): see transport.
      const timing = {};
      const { text: raw, sawData } = await streamSSE({
        timing,
        url,
        headers: { ...auth(), Accept: 'text/event-stream' },
        body: requestBody(request, true),
        signal,
        onEvent: (_event, data) => {
          if (data === '[DONE]') return;
          let j;
          try { j = JSON.parse(data); } catch { return; }
          if (j.error) {
            // An error AFTER the answer finished (some routers — OpenRouter's free one — send "upstream
            // sent a delta after the choice finished" once the reply is complete): the answer stands
            // (round 73). Before the end, it is a real failure.
            if (stopReason) return;
            const e = new Error('llm_stream_error');
            e.detail = j.error.message || String(j.error);
            throw e;
          }
          if (j.model) servedModel = j.model;
          if (j.usage) usage = j.usage;
          if (j.x_groq?.usage) usage = j.x_groq.usage;
          const choice = j.choices?.[0];
          if (choice?.finish_reason) stopReason = choice.finish_reason;
          (choice?.delta?.tool_calls || []).forEach((tc) => {
            const k = tc.index ?? 0;
            const cur = calls.get(k) || { id: null, name: '', args: '', extra: null };
            if (tc.id) cur.id = tc.id;
            if (tc.extra_content) cur.extra = { ...(cur.extra || {}), ...tc.extra_content };
            if (tc.function?.name) cur.name += tc.function.name;
            if (tc.function?.arguments) cur.args += tc.function.arguments;
            calls.set(k, cur);
            // The arguments as they arrive: "Writing src/x.js" shows when the write STARTS.
            if (onToolDelta && cur.name) { try { onToolDelta(k, cur.name, cur.args); } catch { /* the caller's problem */ } }
          });
          const delta = choice?.delta?.content;
          if (delta) { text += delta; onToken(delta, text); }
        },
      });

      let toolCalls = [...calls.values()].map((c, i) => ({
        id: c.id || `call_${i}`, name: c.name, args: parseArgs(c.args),
        ...(c.extra ? { extra: c.extra } : {}),
      }));
      if (!sawData && raw) {
        // The server answered without streaming.
        try {
          const parsed = fromJSON(JSON.parse(raw));
          text = parsed.text; usage = parsed.usage; toolCalls = parsed.toolCalls; stopReason = parsed.stopReason;
          if (text) onToken(text, text);
        } catch { /* leave text empty */ }
      }

      return {
        text,
        toolCalls,
        stopReason,
        usage: normalizeUsage(usage, estimateUsage(messages, text)),
        meta: { model: servedModel || request.model || model, provider: id, streamed: sawData, timing },
      };
    },

    async embed(texts, { signal } = {}) {
      if (!embedModel) throw new Error('embeddings_not_configured');
      const j = await requestJSON({
        url: `${root}/embeddings`, method: 'POST', headers: auth(),
        body: { model: embedModel, input: texts }, signal, timeoutMs: 30000,
      });
      const data = (j.data || []).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      return {
        vectors: data.map(d => d.embedding),
        usage: normalizeUsage(j.usage, null),
        meta: { model: embedModel, provider: id },
      };
    },

    /** Model ids the key can use, sorted. Not every server implements this. */
    async listModels({ signal } = {}) {
      const j = await requestJSON({ url: `${root}/models`, headers: auth(), signal, timeoutMs: 15000 });
      return (j.data || j.models || [])
        .map(m => (typeof m === 'string' ? m : m.id || m.name))
        .filter(Boolean)
        .map(x => x.replace(/^models\//, ''))   // Gemini prefixes ids
        .sort();
    },

    /** Cheapest call that proves the URL, the key and the model all work. */
    async test({ signal } = {}) {
      const out = await this.generate(
        { messages: [{ role: 'user', content: 'Reply with the single word: ok' }], maxTokens: 16 },
        { signal },
      );
      return { ok: true, sample: out.text?.trim().slice(0, 40) || '(empty reply)', model: out.meta?.model };
    },
  };
}

export default createOpenAICompatible;
