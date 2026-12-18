/**
 * Photo → look (vision model, photo + request only) → answer (description,
 * not image bytes) → look_again on demand; the trace records each step.
 * Plus: base64, canSee, and one synthesis at a time.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { configureRegistry } from '../../src/services/llm/registry.js';
import { saveKey } from '../../src/services/llm/secrets.js';
import { sendAssistantMessage } from '../../src/services/chat/assistantTurns.js';
import { whenFinished, bindJobs } from '../../src/services/jobs/jobs.js';
import { listMessages } from '../../src/db/messages.js';
import { snapshotForMessage } from '../../src/db/snapshots.js';
import { stepsForJob } from '../../src/db/jobs.js';
import { toBase64, canSee, visionTiers } from '../../src/services/vision/describe.js';
import ttsFileService from '../../src/services/ttsFileService.js';

const ok = (m) => console.log('  ✓', m);
bindJobs(() => {});

{
  const bytes = new Uint8Array(1000).map((_, i) => (i * 37) % 256);
  for (const n of [0, 1, 2, 3, 999, 1000]) assert.equal(toBase64(bytes.subarray(0, n)), Buffer.from(bytes.subarray(0, n)).toString('base64'));
  ok('toBase64 matches Node for every padding case (no btoa needed on Hermes)');
}

const photoPath = '/tmp/vx-photo.jpg';
fs.writeFileSync(photoPath, Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5]));
const photo = { type: 'image', artifactId: 'img1', uri: `file://${photoPath}`, mime: 'image/jpeg' };

// Anthropic can see; Groq llama-3.3 can't.
const claude = { id: 'c_cl', kind: 'anthropic', label: 'Claude', model: 'claude-x', hasKey: true };
const groq = { id: 'c_gq', kind: 'groq', label: 'Groq', model: 'llama-3.3-70b-versatile', hasKey: true };
await saveKey('c_cl', 'k'); await saveKey('c_gq', 'k');
configureRegistry({ getState: () => ({ connections: { connections: [groq, claude], roles: {} } }), dispatch: () => {} });
{
  assert.equal(canSee(groq), false); assert.equal(canSee(claude), true);
  assert.equal(canSee({ ...groq, model: 'meta-llama/llama-4-scout-17b' }), true);
  const assistant = { models: [{ connectionId: 'c_gq' }, { connectionId: 'c_cl' }] };
  assert.deepEqual(visionTiers(assistant).map(t => t.connectionId), ['c_cl']);
  ok('canSee: Claude yes, Groq llama-3.3 no, llama-4 yes; the assistant\'s tiers are filtered to models that can see');
}

// ── Network: scripted responses by endpoint ─────────────────────────────────
const calls = [];
let groqScript = [];
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  calls.push({ url, body });
  const text = body.messages.at(-1).content.find?.(p => p.type === 'text')?.text || '';
  const answer = /exact model number/.test(text)
    ? 'LABEL: WH-1000XM5'
    : 'WHAT: over-ear wireless headphones\nDETAILS: black, "SONY" printed on the band\nFOR THE REQUEST: search "Sony WH-1000XM5 black"';
  return { ok: true, status: 200, text: async () => JSON.stringify({ model: 'claude-x', content: [{ type: 'text', text: answer }], usage: { input_tokens: 900, output_tokens: 40 } }), headers: { get: () => null } };
};
const sse = (events) => events.map(d => `data: ${JSON.stringify(d)}\n\n`).join('');
globalThis.XMLHttpRequest = class {
  open(m, url) { this.url = url; }
  setRequestHeader() {}
  getResponseHeader() { return null; }
  send(body) {
    calls.push({ url: this.url, body: JSON.parse(body) });
    const r = groqScript.shift();
    this.status = 200; this.responseText = r;
    setTimeout(() => { this.onprogress?.(); this.onload?.(); }, 1);
  }
};
const toolCall = (name, args) => sse([{ choices: [{ delta: { tool_calls: [{ index: 0, id: `c_${name}`, function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }] }]) + 'data: [DONE]\n\n';
const say = (t) => sse([{ choices: [{ delta: { content: t } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }] }]) + 'data: [DONE]\n\n';

{
  // The assistant answers on Groq (can't see); Claude is the eyes.
  groqScript = [
    toolCall('look_again', { question: 'what exact model number is printed on the label?' }),
    say('Sony WH-1000XM5: https://www.amazon.com/s?k=Sony+WH-1000XM5+black'),
  ];
  const assistant = { id: 'shop', name: 'Shopper', contextStrategy: 'session', systemPrompt: 'You help shopping.', models: [{ connectionId: 'c_gq' }], blueprint: { name: 'Shopper', tracks: [] } };
  const { jobId, replyId } = sendAssistantMessage({
    roomId: 'R_img', assistant, text: 'find this on amazon', userId: 'u', attachments: [photo],
  });
  const settled = await whenFinished(jobId);
  assert.equal(settled.status, 'done', settled.error);

  const vision = calls.filter(cl => cl.url.includes('anthropic'));
  assert.equal(vision.length, 2, 'look + look_again');
  const first = vision[0].body;
  assert.equal(first.messages.length, 1, 'the eyes get ONE message: no conversation');
  assert.equal(first.messages[0].content[0].type, 'image');
  assert.equal(first.messages[0].content[0].source.data, Buffer.from(fs.readFileSync(photoPath)).toString('base64'));
  assert.match(first.messages[0].content[1].text, /find this on amazon/);
  // Who is looking, in one line — not the assistant's instructions.
  assert.match(first.messages[0].content[1].text, /^Looking for: Shopper/);
  assert(!/You help shopping/.test(first.messages[0].content[1].text));
  assert.match(first.system, /eyes for another assistant/);
  assert(first.max_tokens <= 300);

  const answerCall = calls.find(cl => cl.url.includes('groq'));
  const userTurn = JSON.stringify(answerCall.body.messages.find(m => m.role === 'user' && JSON.stringify(m).includes('amazon')));
  assert.match(userTurn, /as seen by Claude/);
  assert.match(userTurn, /Sony WH-1000XM5 black/);
  assert(!JSON.stringify(answerCall.body).includes('image_url'), 'the answering model never receives image bytes');
  assert(answerCall.body.tools.some(t => t.function.name === 'look_again'));
  ok('look step: photo + request only (1 message, ≤300 tokens); answer step: description, no image bytes; look_again offered');

  const msgs = await listMessages('R_img');
  const reply = msgs.find(m => m.id === replyId);
  assert.match(reply.originalText, /amazon\.com\/s\?k=Sony/);
  const user = msgs.find(m => m.role === 'user');
  assert.equal(user.attachments[0].artifactId, 'img1', 'photo persisted on the message (migration v4)');

  const snap = await snapshotForMessage(replyId);
  const kinds = snap.pointers.trace.map(st => st.kind === 'tool' ? st.name : st.kind);
  // 'lookup' is the (local) knowledge search, now recorded like any step.
  assert.deepEqual(kinds, ['vision', 'lookup', 'look_again', 'answer']);
  assert.equal(snap.pointers.trace[0].inImages, 1);
  assert.match(snap.pointers.trace[0].out, /WHAT: over-ear/);
  const steps = (await stepsForJob(jobId)).map(st => st.label);
  assert.deepEqual(steps, ['Looking at the photo', 'Looking again: what exact model number is printed on the label?']);
  ok('trace: vision → look_again → answer, with what each step received; job steps recorded');
}
{
  configureRegistry({ getState: () => ({ connections: { connections: [groq], roles: {} } }), dispatch: () => {} });
  groqScript = [say('I cannot see it.')];
  const assistant = { id: 'shop2', name: 'Shopper', contextStrategy: 'session', systemPrompt: 'x', models: [{ connectionId: 'c_gq' }], blueprint: { name: 'S', tracks: [] } };
  const { jobId, replyId } = sendAssistantMessage({ roomId: 'R_img2', assistant, text: 'what is this', userId: 'u', attachments: [photo] });
  await whenFinished(jobId);
  const reply = (await listMessages('R_img2')).find(m => m.id === replyId);
  assert.equal(reply.status, 'warning');
  assert.match(reply.notice, /Couldn't read the photo: None of your models can see images/);
  ok('no model can see → the reply still comes, with a warning saying why');
}
{
  globalThis.__ttsLang = 'en';
  let active = 0; let maxActive = 0;
  const orig = ttsFileService.renderPiece.bind(ttsFileService);
  ttsFileService.renderPiece = async (...a) => { active += 1; maxActive = Math.max(maxActive, active); await new Promise(r => setTimeout(r, 5)); const out = await orig(...a); active -= 1; return out; };
  const text = 'This is a sentence for the test. '.repeat(6);
  await Promise.all([ttsFileService.synthesizeToFile(text, 'en'), ttsFileService.synthesizeStreaming(text, 'en', {})]);
  assert.equal(maxActive, 1);
  ttsFileService.renderPiece = orig;
  ok('two speech requests at once run one after the other (was: the second failed as "Speech failed")');
}
console.log('\nALL VISION TESTS PASSED');
