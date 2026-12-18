/**
 * Jobs that talk to a model: assistant design (incl. the "one provider, not
 * assigned, no device model" case that used to produce a keyword design),
 * chat replies as jobs (finish, cancel mid-stream), and note-taking with the
 * reply it came from.
 */
import assert from 'node:assert/strict';
import { configureRegistry } from '../../src/services/llm/registry.js';
import { saveKey } from '../../src/services/llm/secrets.js';
import { startAssistantDesign } from '../../src/services/assistants/designJob.js';
import { sendAssistantMessage } from '../../src/services/chat/assistantTurns.js';
import { whenFinished, cancelJob } from '../../src/services/jobs/jobs.js';
import { listMessages } from '../../src/db/messages.js';
import { memoryForMessages } from '../../src/db/snapshots.js';
import { onNoted } from '../../src/services/context/memoryWriter.js';
import { reviewBlueprint } from '../../src/features/assistants/blueprint.js';

const ok = (m) => console.log('  ✓', m);
let route = null;
const seen = [];

// ── Fake network (same shape as llm.test) ──────────────────────────────────
class FakeXHR {
  open(m, url) { this.url = url; this.headers = {}; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  abort() { this.aborted = true; clearTimeout(this.t); }
  send(body) {
    const req = { url: this.url, body: JSON.parse(body) };
    seen.push(req);
    const r = route(req);
    this.status = r.status; this.responseText = '';
    const parts = r.chunks || [JSON.stringify(r.json)];
    let i = 0;
    const next = () => {
      if (this.aborted) return;
      if (i < parts.length) { this.responseText += parts[i++]; this.onprogress?.(); this.t = setTimeout(next, r.delay ?? 2); }
      else this.onload?.();
    };
    this.t = setTimeout(next, 2);
  }
}
globalThis.XMLHttpRequest = FakeXHR;
globalThis.fetch = async (url, init) => {
  const req = { url, body: init.body ? JSON.parse(init.body) : null };
  seen.push(req);
  const r = route(req);
  const text = r.chunks ? r.chunks.join('') : JSON.stringify(r.json);
  return { ok: r.status < 300, status: r.status, text: async () => text };
};
const sse = (events) => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
const stream = (text) => [
  sse([['message_start', { type: 'message_start', message: { model: 'claude-x', usage: { input_tokens: 10 } } }]]),
  ...text.split(' ').map((w, i) => sse([['content_block_delta', { type: 'content_block_delta', delta: { type: 'text_delta', text: (i ? ' ' : '') + w } }]])),
  sse([['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }]]),
];
const anthropicJSON = (obj) => ({ status: 200, json: { model: 'claude-x', content: [{ type: 'text', text: JSON.stringify(obj) }], usage: {} } });

// One provider, NOT assigned to any role, and no device model loaded.
globalThis.__localAvailable = false;
const conn = { id: 'conn_a', kind: 'anthropic', label: 'Anthropic', model: 'claude-x', hasKey: true };
await saveKey('conn_a', 'sk-ant');
configureRegistry({ getState: () => ({ connections: { connections: [conn], roles: { chat: null, intent: null } } }) });

// ── Assistant design ────────────────────────────────────────────────────────
{
  route = () => anthropicJSON({
    kind: 'tutor', name: 'Lingo', description: 'Spanish tutor for beginners',
    avatarIcon: 'book', persona: 'You are Lingo, a patient Spanish tutor who corrects gently and explains why.',
    goals: ['grammar', 'vocabulary'], style: { tone: 'warm', length: 'short', language: 'Spanish' },
    tracks: [{ key: 'level', label: 'Level', hint: 'current level' }], contextStrategy: 'persistent',
    greeting: '¡Hola!', starters: ['Correct my sentence'],
  });
  const job = startAssistantDesign({ prompt: 'a spanish tutor' });
  const settled = await whenFinished(job.id);
  assert.equal(settled.status, 'done');
  assert.equal(settled.result.source, 'model', 'designed by the provider, not keywords');
  assert.equal(settled.result.answeredBy.connectionId, 'conn_a');
  assert.equal(settled.result.blueprint.name, 'Lingo');
  assert.deepEqual(settled.result.review, []);
  ok('design with one unassigned provider and no device model → the provider designs it (was: keyword fallback)');
}
{
  route = () => anthropicJSON({ kind: 'coach', name: 'Fit', persona: '' });
  const settled = await whenFinished(startAssistantDesign({ prompt: 'fitness coach' }).id);
  const fields = settled.result.review.map(r => r.field);
  for (const f of ['description', 'persona', 'goals', 'tracks', 'greeting']) assert(fields.includes(f), f);
  const fixed = reviewBlueprint({ ...settled.result.blueprint, goals: ['running'] }, { raw: settled.result.raw });
  assert(!fixed.some(r => r.field === 'goals'));
  ok(`sparse design → "needs a look" lists ${fields.join(', ')}; filling a field clears it`);
}
{
  route = () => ({ status: 401, json: { error: { message: 'invalid x-api-key' } } });
  const settled = await whenFinished(startAssistantDesign({ prompt: 'a travel helper' }).id);
  assert.equal(settled.result.source, 'heuristic');
  assert.equal(settled.result.error, 'Anthropic: The API key was rejected.');
  ok('provider refuses → keyword design, and the editor gets the exact reason');
}

// ── Chat replies as jobs ────────────────────────────────────────────────────
const assistant = {
  id: 'asst_lingo', name: 'Lingo', type: 'assistant', connectionId: 'conn_a', contextStrategy: 'session',
  systemPrompt: 'You are Lingo.',
  blueprint: { name: 'Lingo', kind: 'tutor', tracks: [{ key: 'level', label: 'Level', hint: 'level' }] },
};
const notes = [];
onNoted(e => notes.push(e));
{
  route = (req) => (req.body.system?.includes('maintain short notes')
    ? anthropicJSON({ add: [{ track: 'level', text: 'The user is a beginner in Spanish.' }], update: [], remove: [] })
    : { status: 200, chunks: stream('Claro, empecemos con los saludos básicos.') });
  const { jobId, replyId } = sendAssistantMessage({ roomId: 'R_chat', assistant, text: 'I am a beginner, teach me greetings', userId: 'u1' });
  const settled = await whenFinished(jobId);
  assert.equal(settled.status, 'done');
  await new Promise(r => setTimeout(r, 150));   // the note is written after the turn
  const msgs = await listMessages('R_chat');
  const reply = msgs.find(m => m.id === replyId);
  assert.equal(reply.originalText, 'Claro, empecemos con los saludos básicos.');
  ok('reply runs as a job and lands in the stored conversation');
  const noted = await memoryForMessages([replyId]);
  assert.equal(noted.length, 1); assert.equal(noted[0].track, 'level');
  assert.equal(notes.at(-1).messageId, replyId);
  ok('note written by the assistant\'s provider (device unavailable), linked to the reply → "Noted" chip');
}
{
  route = () => ({ status: 200, delay: 15, chunks: stream('one two three four five six seven eight nine ten eleven twelve') });
  const { jobId, replyId } = sendAssistantMessage({ roomId: 'R_stop', assistant, text: 'count', userId: 'u1' });
  await new Promise(r => setTimeout(r, 60));
  cancelJob(jobId);
  const settled = await whenFinished(jobId);
  assert.equal(settled.status, 'cancelled');
  await new Promise(r => setTimeout(r, 30));
  const reply = (await listMessages('R_stop')).find(m => m.id === replyId);
  assert(reply.originalText.length > 0 && reply.originalText.length < 55, reply.originalText);
  ok(`cancelled from outside the room (as the Notebook does) → partial reply kept: "${reply.originalText}"`);
}
console.log('\nALL JOB TESTS PASSED');
