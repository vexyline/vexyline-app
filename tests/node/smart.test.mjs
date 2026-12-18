/**
 * Language-aware speech, and the context engine's compact/expand behaviour.
 */
import assert from 'node:assert/strict';
import { detectLanguage, splitByLanguage } from '../../src/services/language/detect.js';
import ttsFileService from '../../src/services/ttsFileService.js';
import { configureRegistry } from '../../src/services/llm/registry.js';
import { runAgent } from '../../src/services/context/agent.js';
import { compactHistory, parseTokenLimit } from '../../src/services/context/compact.js';
import recall from '../../src/services/context/injectors/recall.js';
import app from '../../src/services/context/injectors/app.js';
import { insertMessage } from '../../src/db/messages.js';
import { seedAppDocs } from '../../src/services/rag/index.js';

const ok = (m) => console.log('  ✓', m);

// ── Detection ───────────────────────────────────────────────────────────────
{
  const cases = [
    ['El detective caminaba por las calles de Chicago bajo la lluvia, pensando en el caso.', 'es'],
    ['The detective walked the streets of Chicago in the rain, thinking about the case.', 'en'],
    ['Le détective marchait dans les rues de Chicago sous la pluie.', 'fr'],
    ['Detektyw szedł ulicami Chicago w deszczu i myślał o sprawie.', 'pl'],
    ['Der Detektiv ging im Regen durch die Straßen von Chicago und dachte an den Fall.', 'de'],
    ['जासूस बारिश में शिकागो की सड़कों पर चल रहा था।', 'hi'],
    ['Детектив шёл по улицам Чикаго под дождём.', 'ru'],
  ];
  for (const [text, lang] of cases) assert.equal(detectLanguage(text).lang, lang, text);
  ok(`detectLanguage: ${cases.map(c => c[1]).join(' ')} from one sentence each`);

  const runs = splitByLanguage('Buenas noches, señor. ¿Qué quiere saber del caso? He said: "I know nothing about the murder, officer." Bueno, gracias.');
  assert.deepEqual(runs.map(r => r.lang), ['es', 'en', 'es'], JSON.stringify(runs));
  const short = splitByLanguage('Hola. Sí. El caso está cerrado y el culpable está en la cárcel.');
  assert.deepEqual(short.map(r => r.lang), ['es'], 'short sentences inherit the language');
  ok('splitByLanguage: Spanish / quoted English / Spanish; "Hola. Sí." inherits Spanish');
}

// ── Voice routing: the reported bug ────────────────────────────────────────
{
  globalThis.__ttsLang = 'es';   // Spanish voice resident
  configureRegistry({ getState: () => ({ connections: { connections: [], roles: {} } }), dispatch: () => {} });
  const spanish = 'El detective encendió un cigarrillo y miró por la ventana. La noche era larga y el caso no tenía sentido.';
  const plan = ttsFileService.plan(spanish, null);     // no language given — as for an assistant reply
  assert(plan.pieces.length && plan.pieces.every(p => p.engine === 'device' && p.lang === 'es'));
  assert.deepEqual(plan.skipped, []);
  ok('Spanish reply, no language given, Spanish voice resident → all on the device voice (was: "cannot synthesize en")');

  const mixed = `${spanish} He whispered: "The money is hidden in the old warehouse by the river."`;
  const p2 = ttsFileService.plan(mixed, null);
  assert(p2.pieces.every(p => p.lang === 'es'));
  assert.deepEqual(p2.skipped.map(x => x.lang), ['en']);
  const e = ttsFileService.noVoiceError([{ lang: 'en', chars: 10 }]);
  assert.match(e.userMessage, /No voice for English \(the on-device voice speaks Spanish\)/);
  ok('mixed text with no speech provider → the English part is skipped and reported, never read by the Spanish voice');

  // A speech provider with per-language voices takes the English part.
  const bodies = [];
  globalThis.fetch = async (url, init) => {
    bodies.push({ url, body: JSON.parse(init.body) });
    const pcm = new Int16Array(2400).fill(8000);      // 0.1 s at 24 kHz
    return { ok: true, status: 200, arrayBuffer: async () => pcm.buffer, headers: { get: () => null } };
  };
  const kokoro = { id: 'k', kind: 'custom', label: 'Kokoro LAN', baseUrl: 'http://192.168.1.9:8880/v1', ttsModel: 'kokoro', ttsVoice: 'en=af_heart, es=ef_dora' };
  configureRegistry({ getState: () => ({ connections: { connections: [kokoro], roles: { tts: 'k' } } }), dispatch: () => {} });
  const p3 = ttsFileService.plan(mixed, null);
  assert.deepEqual([...new Set(p3.pieces.map(p => `${p.lang}:${p.engine}`))], ['es:device', 'en:hosted']);
  assert.deepEqual(p3.skipped, []);
  const out = await ttsFileService.synthesizeToFile(mixed, null);
  const hosted = bodies.filter(b => b.url === 'http://192.168.1.9:8880/v1/audio/speech');
  assert(hosted.length >= 1 && hosted.every(b => b.body.voice === 'af_heart' && b.body.response_format === 'pcm' && b.body.model === 'kokoro'));
  assert(out.durationMillis > 0 && out.skipped.length === 0);
  ok('speech provider (Kokoro on the LAN, per-language voices) reads the English part with en=af_heart; joined into one file');

  globalThis.__ttsLang = 'en';
  configureRegistry({ getState: () => ({ connections: { connections: [kokoro], roles: { tts: 'k' } } }), dispatch: () => {} });
  const p4 = ttsFileService.plan('Il detective guardava la strada. Era una notte fredda e silenziosa a Chicago.', null);
  assert.deepEqual(p4.skipped.map(x => x.lang), ['it'], 'the provider has no Italian voice in its map');
  ok('provider with a per-language map but no Italian voice → Italian skipped (no wrong-language reading)');
}

// ── Compact now, expand on demand ──────────────────────────────────────────
{
  const long = 'Clue. '.repeat(600);
  const history = [
    { id: 'm5', role: 'user', originalText: 'recent 1' }, { id: 'm4', role: 'assistant', originalText: long },
    { id: 'm3', role: 'user', originalText: 'recent 3' }, { id: 'm2', role: 'user', originalText: 'recent 4' },
    { id: 'm1', role: 'assistant', originalText: long },
  ];
  const { history: h, compacted } = compactHistory(history);
  assert.deepEqual(compacted, ['m1'], 'only old long messages; the last 4 stay whole');
  assert.equal(h[1].originalText, long);
  assert.match(h[4].originalText, /Long message shortened: 600 words\. To read it in full call recall_message with id="m1"/);
  assert(h[4].originalText.length < 700);

  await insertMessage({ id: 'm1', roomId: 'R_c', role: 'assistant', originalText: long });
  const tool = recall.tools()[0];
  const first = await tool.run({ id: 'm1' });
  assert.match(first, /Earlier reply \(3600 chars\)/);
  const second = await tool.run({ id: 'm1', offset: 5000 });
  assert.match(second, /^Earlier reply/);
  ok('old long messages → head + handle; recall_message reads the full text back from SQLite, paged');

  await seedAppDocs();
  const help = await app.tools()[0].run({ question: 'how do I add a web search engine' });
  assert.match(help, /Web search engines|Wikipedia and web search/);
  assert.match(app.system({ toolsOffered: true }), /call app_help instead of guessing/);
  ok('every assistant knows it is in Vexyline; app_help looks the manual up on demand');
}

// ── Agent: tool results shrink after use; a 413 is compacted and retried ──
{
  assert.equal(parseTokenLimit('Request too large for model `compound` on tokens per minute (TPM): Limit 6000, Requested 9832'), 6000);
  const sizes = [];
  let calls = 0;
  const provider = {
    async generate({ messages, tools }) {
      calls += 1;
      const size = messages.reduce((n, m) => n + String(m.content || '').length, 0);
      sizes.push(size);
      if (calls <= 2) return { text: '', toolCalls: [{ id: `t${calls}`, name: 'big', args: {} }], usage: {} };
      if (calls === 3) throw Object.assign(new Error('llm_http_413'), { status: 413, detail: 'Request too large: Limit 3000, Requested 5200' });
      return { text: 'answer', toolCalls: [], usage: {} };
    },
  };
  const big = { name: 'big', description: 'd', parameters: { type: 'object' }, run: async () => 'X'.repeat(6000) };
  const activities = [];
  const r = await runAgent({
    provider, messages: [{ role: 'user', content: 'q' }], tools: [big], maxTokens: 500,
    onActivity: a => activities.push(a), connectionId: 'groq_c',
    // The policy keeps results WHOLE while they fit (packages/vexy-agent
    // contextPolicy); this budget is tight, so the first one shrinks.
    requestChars: 9000,
  });
  assert.equal(r.text, 'answer');
  assert(sizes[2] < sizes[1] + 6000, 'the first result shrank once the request got tight');
  assert(sizes[3] < 3000 * 3.2, `retried within the learned limit (${sizes[3]} chars)`);
  assert(activities.some(a => /too large/.test(a)));
  ok(`tool results shrink after use (${sizes.join(' → ')} chars); a 413 learns the limit, compacts hard and retries`);
}
console.log('\nALL SMART TESTS PASSED');
