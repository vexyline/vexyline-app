/**
 * Anthropic Messages API.
 *
 * Not the SDK: it pulls in Node shims, and all we need is one POST. Shape
 * differences from the OpenAI-style adapter, all handled here so callers never
 * see them:
 *
 *  - the system prompt is a top-level field, not a message;
 *  - max_tokens is required;
 *  - roles must alternate. Consecutive turns of the same role (a user message
 *    whose reply failed, then another user message) are merged here, so a
 *    failed turn can never make the next one invalid;
 *  - there are no embeddings;
 *  - tools: neutral { name, description, parameters } → input_schema; a
 *    neutral assistant turn with `toolCalls` becomes tool_use blocks, and
 *    neutral { role: 'tool', toolCallId, content } becomes a tool_result block
 *    in a user turn. generate() returns `toolCalls` parsed from the stream
 *    (input_json_delta) or the JSON body.
 *
 * `request.model` overrides the connection's model for one call (an
 * assistant that picked a specific model on a shared connection).
 *
 * Streaming goes through transport.streamSSE (XMLHttpRequest): React Native's
 * fetch can't read a body incrementally. A user-supplied baseUrl is honoured
 * (a gateway or proxy in front of the API).
 */
import { CAPABILITY_DEFAULTS, normalizeUsage, estimateUsage } from '../types';
import { streamSSE, requestJSON } from '../transport';

const VERSION = '2023-06-01';
const trim = (u) => String(u || '').replace(/\/+$/, '');

/**
 * System text out, the rest as strictly alternating turns starting with user.
 * Consecutive turns of the same role are merged (a failed turn must never make
 * the next request invalid). Content stays a string unless a turn carries
 * tool blocks, in which case it becomes a block array.
 */
export function toAnthropicMessages(messages) {
  const system = messages.filter(m => m.role === 'system').map(m => m.content).filter(Boolean).join('\n\n');
  const turns = [];
  const blocksOf = (content) => (typeof content === 'string'
    ? (content.trim() ? [{ type: 'text', text: content.trim() }] : [])
    : content);
  const push = (role, content) => {
    const empty = typeof content === 'string' ? !content.trim() : !content.length;
    if (empty) return;
    const last = turns[turns.length - 1];
    if (last && last.role === role) {
      if (typeof last.content === 'string' && typeof content === 'string') last.content = `${last.content}\n\n${content.trim()}`;
      else last.content = [...blocksOf(last.content), ...blocksOf(content)];
    } else {
      turns.push({ role, content: typeof content === 'string' ? content.trim() : content });
    }
  };
  for (const m of messages) {
    if (m.role === 'system') continue;
    if (m.role === 'tool') {
      push('user', [{ type: 'tool_result', tool_use_id: m.toolCallId, content: String(m.content ?? '') }]);
    } else if (m.role === 'assistant' && m.toolCalls?.length) {
      push('assistant', [
        ...blocksOf(String(m.content ?? '')),
        ...m.toolCalls.map(tc => ({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.args || {} })),
      ]);
    } else if (Array.isArray(m.content)) {
      // Neutral parts: { type: 'text', text } | { type: 'image', mime, data (base64) }
      push(m.role === 'assistant' ? 'assistant' : 'user', m.content.map(p => (p.type === 'image'
        ? { type: 'image', source: { type: 'base64', media_type: p.mime || 'image/jpeg', data: p.data } }
        : { type: 'text', text: String(p.text ?? '') })));
    } else {
      push(m.role === 'assistant' ? 'assistant' : 'user', String(m.content ?? ''));
    }
  }
  if (turns[0]?.role === 'assistant') turns.unshift({ role: 'user', content: '(conversation continues)' });
  return { system, turns };
}

const toolsFor = (tools) => (tools?.length
  ? tools.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters || { type: 'object', properties: {} } }))
  : undefined);

const parseArgs = (s) => {
  // Arguments that do not parse were CUT (the reply hit its length limit
  // mid-call) — said so, never silently turned into {} (create_app then got
  // an empty html nine times in a row).
  try { return s ? JSON.parse(s) : {}; } catch { return { __cut: true, __chars: String(s || '').length, __raw: String(s || '') }; }
};

export function createAnthropic({
  id, apiKey, model, baseUrl, headers = {}, capabilities = {}, presetCapabilities = {},
}) {
  const root = trim(baseUrl || 'https://api.anthropic.com');

  const auth = () => ({
    'Content-Type': 'application/json',
    'x-api-key': apiKey || '',
    'anthropic-version': VERSION,
    // Required for requests that present as browser-origin, which RN's
    // networking does.
    'anthropic-dangerous-direct-browser-access': 'true',
    ...headers,
  });

  const caps = () => ({
    ...CAPABILITY_DEFAULTS,
    contextWindow: 200000,
    maxOutput: 4096,
    supportsTools: true,
    supportsVision: true,
    ...presetCapabilities,
    ...capabilities,
    model,
  });

  return {
    id: id || 'anthropic',
    kind: 'anthropic',
    capabilities: caps,

    async generate({ messages, temperature, maxTokens, stop, tools, model: modelOverride }, { onToken, onToolDelta, signal } = {}) {
      const { system, turns } = toAnthropicMessages(messages);
      const useModel = modelOverride || model;
      const body = {
        model: useModel,
        max_tokens: maxTokens || caps().maxOutput || 1024,
        messages: turns,
        ...(system ? { system } : {}),
        ...(temperature != null ? { temperature } : {}),
        ...(stop ? { stop_sequences: Array.isArray(stop) ? stop : [stop] } : {}),
        ...(tools?.length ? { tools: toolsFor(tools) } : {}),
      };
      const url = `${root}/v1/messages`;

      if (!onToken) {
        const j = await requestJSON({ url, method: 'POST', headers: auth(), body, signal, timeoutMs: 120000 });
        const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
        const toolCalls = (j.content || []).filter(c => c.type === 'tool_use')
          .map(c => ({ id: c.id, name: c.name, args: c.input || {} }));
        return {
          text,
          toolCalls,
          stopReason: j.stop_reason,
          usage: normalizeUsage(j.usage, estimateUsage(messages, text)),
          meta: { model: j.model || useModel, provider: id, streamed: false, stopReason: j.stop_reason },
        };
      }

      let text = '';
      let servedModel = null;
      let stopReason = null;
      const usage = { input_tokens: 0, output_tokens: 0 };
      const blocks = new Map();   // index -> { id, name, json }

      // Where the wait goes (sent → headers → first chunk → done): see transport.
      const timing = {};
      await streamSSE({
        timing,
        url,
        headers: { ...auth(), Accept: 'text/event-stream' },
        body: { ...body, stream: true },
        signal,
        onEvent: (event, data) => {
          let j;
          try { j = JSON.parse(data); } catch { return; }
          const type = j.type || event;
          if (type === 'error') {
            const e = new Error('llm_stream_error');
            e.detail = j.error?.message || 'stream error';
            if (j.error?.type === 'overloaded_error') e.status = 529;
            throw e;
          }
          if (type === 'message_start') {
            servedModel = j.message?.model || null;
            usage.input_tokens = j.message?.usage?.input_tokens || 0;
          } else if (type === 'content_block_start' && j.content_block?.type === 'tool_use') {
            blocks.set(j.index, { id: j.content_block.id, name: j.content_block.name, json: '' });
            if (onToolDelta) { try { onToolDelta(j.index, j.content_block.name, ''); } catch { /* */ } }
          } else if (type === 'content_block_delta' && j.delta?.type === 'input_json_delta') {
            const b = blocks.get(j.index);
            if (b) {
              b.json += j.delta.partial_json || '';
              if (onToolDelta) { try { onToolDelta(j.index, b.name, b.json); } catch { /* */ } }
            }
          } else if (type === 'content_block_delta' && j.delta?.type === 'text_delta' && j.delta.text) {
            text += j.delta.text;
            onToken(j.delta.text, text);
          } else if (type === 'message_delta') {
            if (j.usage?.output_tokens != null) usage.output_tokens = j.usage.output_tokens;
            if (j.delta?.stop_reason) stopReason = j.delta.stop_reason;
          }
        },
      });

      return {
        text,
        toolCalls: [...blocks.values()].map(b => ({ id: b.id, name: b.name, args: parseArgs(b.json) })),
        stopReason,
        usage: normalizeUsage(usage, estimateUsage(messages, text)),
        meta: { model: servedModel || useModel, provider: id, streamed: true, stopReason, timing },
      };
    },

    async listModels({ signal } = {}) {
      const j = await requestJSON({
        url: `${root}/v1/models?limit=100`, headers: auth(), signal, timeoutMs: 15000,
      });
      return (j.data || []).map(m => m.id).filter(Boolean);
    },

    async test({ signal } = {}) {
      const out = await this.generate(
        { messages: [{ role: 'user', content: 'Reply with the single word: ok' }], maxTokens: 16 },
        { signal },
      );
      return { ok: true, sample: out.text?.trim().slice(0, 40) || '(empty reply)', model: out.meta?.model };
    },
  };
}

export default createAnthropic;
