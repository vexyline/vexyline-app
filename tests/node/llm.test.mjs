import assert from 'node:assert/strict';
import { createAnthropic, toAnthropicMessages } from '../../src/services/llm/providers/anthropic.js';
import { configureRegistry, withRole, buildProvider } from '../../src/services/llm/registry.js';
import { describeLLMError } from '../../src/services/llm/errors.js';
import { saveKey } from '../../src/services/llm/secrets.js';
import { runTurn } from '../../src/services/context/contextManager.js';
import { snapshotForMessage } from '../../src/db/snapshots.js';
import { seedAppDocs } from '../../src/services/rag/index.js';

const ok = (m) => console.log('  ✓', m);
let route = null;      // (url, body) -> { status, chunks: [string], json? }
const seen = [];

class FakeXHR {
  open(m, url) { this.url = url; this.headers = {}; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  abort() { this.aborted = true; clearTimeout(this.t); }
  send(body) {
    const req = { url: this.url, headers: this.headers, body: JSON.parse(body) };
    seen.push(req);
    const r = route(req);
    this.status = r.status; this.responseText = '';
    const parts = r.chunks || [JSON.stringify(r.json)];
    let i = 0;
    const next = () => {
      if (this.aborted) return;
      if (i < parts.length) { this.responseText += parts[i++]; this.onprogress?.(); this.t = setTimeout(next, 2); }
      else this.onload?.();
    };
    this.t = setTimeout(next, 2);
  }
}
globalThis.XMLHttpRequest = FakeXHR;
globalThis.fetch = async (url, init) => {
  const req = { url, headers: init.headers, body: init.body ? JSON.parse(init.body) : null };
  seen.push(req);
  const r = route(req);
  const text = r.chunks ? r.chunks.join('') : JSON.stringify(r.json);
  return { ok: r.status < 300, status: r.status, text: async () => text };
};

// Split SSE into ugly fragments: mid-line, mid-JSON.
const shred = (s, n = 7) => { const out = []; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out; };
const sse = (events) => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
const anthropicStream = (text) => shred(sse([
  ['message_start', { type: 'message_start', message: { model: 'claude-sonnet-5', usage: { input_tokens: 42 } } }],
  ...text.split(' ').map((w, i) => ['content_block_delta', { type: 'content_block_delta', delta: { type: 'text_delta', text: (i ? ' ' : '') + w } }]),
  ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } }],
  ['message_stop', { type: 'message_stop' }],
]));

// ── Anthropic streaming
route = () => ({ status: 200, chunks: anthropicStream('Open Settings then Providers and keys.') });
const a = createAnthropic({ id: 'c1', apiKey: 'sk-ant-x', model: 'claude-sonnet-5' });
const tokens = [];
const out = await a.generate({ messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }] },
  { onToken: (d, full) => tokens.push(full) });
assert.equal(out.text, 'Open Settings then Providers and keys.');
assert.equal(tokens.at(-1), out.text); assert(tokens.length > 3);
assert.deepEqual([out.usage.promptTokens, out.usage.completionTokens, out.usage.estimated], [42, 9, false]);
const req = seen.at(-1);
assert.equal(req.body.stream, true); assert.equal(req.body.system, 'sys'); assert.equal(req.headers['x-api-key'], 'sk-ant-x');
ok(`Anthropic streams through XHR in ${tokens.length} updates, real usage (42 in / 9 out)`);

// alternation fix
const { turns } = toAnthropicMessages([{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }, { role: 'assistant', content: '' }, { role: 'user', content: 'c' }]);
assert.deepEqual(turns, [{ role: 'user', content: 'a\n\nb\n\nc' }]); ok('consecutive user turns merged, empty turns dropped');

// errors
route = () => ({ status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } });
const e401 = await a.generate({ messages: [{ role: 'user', content: 'hi' }] }, { onToken: () => {} }).catch(e => e);
assert.equal(e401.status, 401); assert.equal(e401.detail, 'invalid x-api-key');
assert.equal(describeLLMError(e401, { connectionLabel: 'Anthropic' }), 'Anthropic: The API key was rejected.');
ok('401 → "Anthropic: The API key was rejected." (detail kept for Message info)');

route = () => ({ status: 200, chunks: shred(sse([['error', { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }]])) });
const eOver = await a.generate({ messages: [{ role: 'user', content: 'hi' }] }, { onToken: () => {} }).catch(e => e);
assert.equal(eOver.status, 529); ok('mid-stream error event surfaces as overloaded');

// abort
route = () => ({ status: 200, chunks: anthropicStream('one two three four five six seven eight nine ten eleven twelve') });
const ctl = new AbortController();
const p = a.generate({ messages: [{ role: 'user', content: 'hi' }] }, { onToken: () => ctl.abort(), signal: ctl.signal }).catch(e => e);
assert.equal((await p).name, 'AbortError'); ok('stop aborts the request with AbortError');

// list models
route = () => ({ status: 200, json: { data: [{ id: 'claude-opus-5' }, { id: 'claude-sonnet-5' }] } });
assert.deepEqual(await a.listModels(), ['claude-opus-5', 'claude-sonnet-5']); ok('Anthropic listModels');

// ── OpenAI-compatible via registry presets
const oa = buildProvider({ id: 'o1', kind: 'openai', model: 'gpt-4.1-mini', embedModel: 'text-embedding-3-small' }, 'sk-x');
const oaChunks = shred([
  ...['Hello', ' there'].map(t => `data: ${JSON.stringify({ model: 'gpt-4.1-mini-2025', choices: [{ delta: { content: t } }] })}\n\n`),
  `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 11, completion_tokens: 2 } })}\n\n`, 'data: [DONE]\n\n'].join(''), 5);
route = () => ({ status: 200, chunks: oaChunks });
const o = await oa.generate({ messages: [{ role: 'user', content: 'hi' }], maxTokens: 100, temperature: 0.3 }, { onToken: () => {} });
assert.equal(o.text, 'Hello there'); assert.equal(o.usage.promptTokens, 11); assert.equal(o.meta.model, 'gpt-4.1-mini-2025');
const ob = seen.at(-1).body;
assert.equal(ob.max_completion_tokens, 100); assert.equal(ob.max_tokens, undefined); assert.equal(ob.temperature, undefined);
assert.deepEqual(ob.stream_options, { include_usage: true }); assert.equal(seen.at(-1).url, 'https://api.openai.com/v1/chat/completions');
ok('OpenAI: streamed, max_completion_tokens, no temperature, usage from final chunk');
assert.equal(oa.capabilities().contextWindow, 128000); ok('preset capabilities: 128k window instead of 4k default');

// server that ignores stream:true
const ol = buildProvider({ id: 'ol', kind: 'custom', baseUrl: 'http://192.168.1.2:11434/v1/', model: 'llama3.1' }, null);
route = () => ({ status: 200, json: { choices: [{ message: { content: 'plain json' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } } });
const pj = []; const ro = await ol.generate({ messages: [{ role: 'user', content: 'hi' }], maxTokens: 50 }, { onToken: (d, f) => pj.push(f) });
assert.equal(ro.text, 'plain json'); assert.deepEqual(pj, ['plain json']);
assert.equal(seen.at(-1).url, 'http://192.168.1.2:11434/v1/chat/completions'); assert.equal(seen.at(-1).body.max_tokens, 50);
ok('custom server that ignores stream:true still answers; trailing slash in base URL handled');

// ── Full turn through registry + context manager, with fallback trail
globalThis.__localAvailable = true;
const conn = { id: 'conn_a', kind: 'anthropic', label: 'Anthropic', model: 'claude-sonnet-5', hasKey: true };
await saveKey('conn_a', 'sk-ant-real');
configureRegistry({ getState: () => ({ connections: { connections: [conn], roles: { chat: null } } }) });
await seedAppDocs();

const vexy = { id: 'assistant_brand', name: 'Vexy', contextStrategy: 'persistent',
  knowledge: { useOwnArtifacts: true, corpora: ['app_docs'] }, connectionId: 'conn_a', systemPrompt: 'You are Vexy.' };
route = () => ({ status: 200, chunks: anthropicStream('Go to Settings, then Providers and keys.') });
const turn = await runTurn({ assistant: vexy, roomId: 'R1', messageId: 'reply1',
  turnMessages: [{ id: 'q1', role: 'user', originalText: 'How do I add my Anthropic API key?' }],
  history: [], memory: [], summarize: async () => null, onToken: () => {} });
assert.equal(turn.text, 'Go to Settings, then Providers and keys.');
const sentSystem = seen.at(-1).body.system;
assert.match(sentSystem, /Add a provider/); assert.match(sentSystem, /Fetch models/);
const snap = await snapshotForMessage('reply1');
assert.equal(snap.connectionId, 'conn_a'); assert.equal(snap.model, 'claude-sonnet-5'); assert(snap.pointers.chunkIds.length > 0);
ok(`Vexy on Anthropic: manual passage in the system prompt, snapshot has ${snap.pointers.chunkIds.length} chunk pointer(s)`);

route = () => ({ status: 401, json: { error: { message: 'invalid x-api-key' } } });
const fb = await runTurn({ assistant: vexy, roomId: 'R1', messageId: 'reply2',
  turnMessages: [{ id: 'q2', role: 'user', originalText: 'hello' }], history: [], memory: [], summarize: async () => null, onToken: () => {} });
const snap2 = await snapshotForMessage('reply2');
assert.equal(fb.text, 'local answer'); assert.equal(snap2.connectionId, 'local'); assert.equal(snap2.error, null);
assert.match(snap2.attempts[0].error, /HTTP 401 — invalid x-api-key/);
ok('provider 401 → device answered, snapshot records the failed attempt');

globalThis.__localAvailable = false;
const fail = await runTurn({ assistant: vexy, roomId: 'R1', messageId: 'reply3',
  turnMessages: [{ id: 'q3', role: 'user', originalText: 'hello' }], history: [], memory: [], summarize: async () => null, onToken: () => {} }).catch(e => e);
assert.equal(fail.status, 401); assert.equal(fail.connectionId, 'conn_a'); assert(fail.snapshotId);
const snap3 = await snapshotForMessage('reply3');
assert.equal(snap3.connectionId, null); assert.match(snap3.error, /401/); assert.equal(snap3.attempts.length, 2);
ok('nothing answers → the PROVIDER\'s error is thrown (not "no local model"), failed snapshot linked');
console.log('\nALL LLM TESTS PASSED');
