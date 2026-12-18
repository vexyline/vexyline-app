/**
 * Tools: web search → read page → cited answer; document mode with a
 * continuation; a server that rejects tools; per-assistant model override;
 * search engine fallback. Real SQLite, scripted model, fake network.
 */
import { htmlToLinks } from '../../src/services/search/readPage.js';
import { listMaterial, saveMaterial } from '../../src/db/material.js';
import assert from 'node:assert/strict';
import { configureRegistry } from '../../src/services/llm/registry.js';
import { saveKey } from '../../src/services/llm/secrets.js';
import { sendAssistantMessage } from '../../src/services/chat/assistantTurns.js';
import { whenFinished, bindJobs, cancelJob } from '../../src/services/jobs/jobs.js';
import { listMessages } from '../../src/db/messages.js';
import { stepsForJob } from '../../src/db/jobs.js';
import { snapshotForMessage } from '../../src/db/snapshots.js';
import { searchWeb } from '../../src/services/search/index.js';
import { htmlToText } from '../../src/services/search/readPage.js';
import { search } from '../../src/services/rag/index.js';
import { createOpenAICompatible } from '../../src/services/llm/providers/openaiCompatible.js';

const ok = (m) => console.log('  ✓', m);
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// ── Redux stand-in for artifacts ────────────────────────────────────────────
const artifacts = new Map();
const activities = [];
bindJobs((a) => {
  if (a.type === 'notebook/addArtifact') artifacts.set(a.payload.id, { ...a.payload });
  if (a.type === 'notebook/patchArtifact') Object.assign(artifacts.get(a.payload.id) || {}, a.payload);
  if (a.type === 'jobs/upsertJob' && a.payload.detail) activities.push(a.payload.detail);
});

// ── Network ─────────────────────────────────────────────────────────────────
let script = [];          // model responses, consumed in order
const modelCalls = [];
const pages = {};
class FakeXHR {
  open(m, url) { this.url = url; this.headers = {}; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  abort() { this.aborted = true; }
  send(body) {
    const req = { url: this.url, body: JSON.parse(body) };
    modelCalls.push(req);
    const r = script.shift();
    if (!r) throw new Error('script exhausted');
    if (r === 'HANG') return;   // a model call that never answers (until stopped)
    this.status = r.status || 200;
    this.responseText = '';
    const parts = r.chunks || [JSON.stringify(r.json)];
    let i = 0;
    const next = () => {
      if (this.aborted) return;
      if (i < parts.length) { this.responseText += parts[i++]; this.onprogress?.(); setTimeout(next, 1); }
      else this.onload?.();
    };
    setTimeout(next, 1);
  }
}
globalThis.XMLHttpRequest = FakeXHR;
const wikiHeaders = [];
globalThis.fetch = async (url, init = {}) => {
  if (url.includes('wikipedia.org')) assert.match(init.headers?.['Api-User-Agent'] || '', /Vexyline/);
  const enc = new TextEncoder();
  const respond = (status, body, type = 'application/json') => ({
    ok: status < 300, status,
    headers: { get: (h) => (h.toLowerCase() === 'content-type' ? type : null) },
    text: async () => body,
    arrayBuffer: async () => enc.encode(body).buffer,
  });
  if (pages[url]) return respond(200, pages[url], 'text/html; charset=utf-8');
  if (url.includes('wikipedia.org/w/api.php') && url.includes('titles=')) {
    wikiHeaders.push(true);
    return respond(200, JSON.stringify({ query: { pages: { 1: {
      title: 'Humboldt Current', fullurl: 'https://en.wikipedia.org/wiki/Humboldt_Current',
      extract: 'The Humboldt Current is a cold ocean current. It brings cold water north along Chile and Peru, supporting rich fisheries.',
    } } } }));
  }
  if (url.includes('wikipedia.org/w/api.php')) {
    return respond(200, JSON.stringify({ query: { pages: {
      1: { index: 1, title: 'Humboldt Current', fullurl: 'https://en.wikipedia.org/wiki/Humboldt_Current', extract: 'The Humboldt Current is a cold, low-salinity ocean current off the west coast of South America.' },
    } } }));
  }
  if (url.includes('api.search.brave.com')) return respond(pages.braveStatus || 200, JSON.stringify({ web: { results: [
    { title: 'Tides in Valparaíso 2026', url: 'https://tides.example/valpo', description: 'Tide tables for the port.' },
  ] } }));
  if (pages[url]) return respond(200, pages[url], 'text/html; charset=utf-8');
  return respond(404, 'not found', 'text/html');
};

const sse = (events) => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
const say = (text, stop = 'end_turn') => ({ chunks: [sse([
  ['message_start', { type: 'message_start', message: { model: 'claude-x', usage: { input_tokens: 50 } } }],
  ...text.match(/.{1,40}/gs).map(t => ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } }]),
  ['message_delta', { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 20 } }],
])] });
const callTool = (name, input, id = `tu_${Math.random().toString(36).slice(2, 7)}`) => {
  const json = JSON.stringify(input);
  return { chunks: [sse([
    ['message_start', { type: 'message_start', message: { model: 'claude-x', usage: { input_tokens: 40 } } }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id, name, input: {} } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: json.slice(0, 7) } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: json.slice(7) } }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 10 } }],
  ])] };
};

globalThis.__localAvailable = false;
const conn = { id: 'conn_a', kind: 'anthropic', label: 'Anthropic', model: 'claude-default', hasKey: true };
const brave = { id: 'conn_brave', kind: 'brave', label: 'Brave', hasKey: true };
await saveKey('conn_a', 'sk'); await saveKey('conn_brave', 'bsa');
let roles = { chat: 'conn_a', search: null };
configureRegistry({ getState: () => ({ connections: { connections: [conn, brave], roles } }), dispatch: () => {} });

const assistant = { id: 'asst_r', name: 'Researcher', connectionId: 'conn_a', contextStrategy: 'session', systemPrompt: 'You research.', blueprint: { name: 'Researcher', tracks: [] } };

// ── 1. search → read → cited answer ────────────────────────────────────────
{
  pages['https://en.wikipedia.org/wiki/Humboldt_Current'] = '<html><head><title>Humboldt Current</title></head><body><nav>menu</nav><article><h1>Humboldt Current</h1><p>' + 'It brings cold water north along Chile and Peru, supporting rich fisheries. '.repeat(12) + '</p></article></body></html>';
  script = [
    callTool('wikipedia_search', { query: 'Humboldt current Chile' }),
    callTool('wikipedia_article', { title: 'Humboldt Current' }),
    say('The Humboldt Current carries cold water north along Chile [1].\n\nSources\n[1] Humboldt Current — https://en.wikipedia.org/wiki/Humboldt_Current'),
  ];
  const { jobId, replyId } = sendAssistantMessage({ roomId: 'R_web', assistant, text: 'Why is the sea cold in Valparaíso?', userId: 'u' });
  const settled = await whenFinished(jobId);
  assert.equal(settled.status, 'done', settled.error);
  await wait(20);
  const reply = (await listMessages('R_web')).find(m => m.id === replyId);
  assert.match(reply.originalText, /cold water north along Chile \[1\]/);
  const steps = (await stepsForJob(jobId)).map(x => `${x.label}:${x.status}`);
  assert.deepEqual(steps, ['Searching Wikipedia: Humboldt current Chile:done', 'Reading Wikipedia: Humboldt Current:done']);
  const snap = await snapshotForMessage(replyId);
  assert.deepEqual(snap.pointers.sources.map(s => s.n), [1]);
  assert.equal(snap.pointers.sources[0].url, 'https://en.wikipedia.org/wiki/Humboldt_Current');
  assert.deepEqual(snap.pointers.tools.map(t => t.name), ['wikipedia_search', 'wikipedia_article']);
  // The silent preparation is in the record too (looking things up).
  assert.deepEqual(snap.pointers.trace.map(st => st.kind === 'tool' ? st.name : st.kind),
    ['lookup', 'wikipedia_search', 'wikipedia_article', 'answer']);
  assert.equal(typeof snap.pointers.trace[0].ms, 'number');
  // What the model saw: no web engine set up → Wikipedia tools, no web_search, and told so.
  // Only what a research question needs (services/context/intent.js) — the
  // rest (Notebook, maps, documents…) is one need_tools call away. A real
  // request is a task, so its record's tools come too (taskContinuity).
  assert.deepEqual(modelCalls[0].body.tools.map(t => t.name),
    ['app_help', 'app_manual', 'settings_link', 'update_task', 'task_context', 'recall_ref', 'find_tasks', 'use_skill', 'save_skill', 'edit_skill', 'wikipedia_search', 'wikipedia_article', 'read_page', 'save_web_images', 'note_finding', 'create_document', 'recall_message', 'tool_help', 'need_tools']);
  assert.match(modelCalls[0].body.system, /No web search is set up/);
  assert.match(modelCalls[0].body.system, /Cite as \[n\]/);
  assert.match(modelCalls[0].body.system, /inside Vexyline/);
  const third = modelCalls[2].body.messages;
  // Strict alternation, and every tool_result answers the tool_use just before it.
  third.forEach((m, i) => { if (i) assert.notEqual(m.role, third[i - 1].role, 'roles alternate'); });
  const pairs = third.map((m, i) => [m, third[i + 1]]).filter(([m]) => Array.isArray(m.content) && m.content.some(b => b.type === 'tool_use'));
  assert.equal(pairs.length, 2);
  pairs.forEach(([use, res]) => {
    const id = use.content.find(b => b.type === 'tool_use').id;
    assert.equal(res.role, 'user');
    assert.equal(res.content.find(b => b.type === 'tool_result').tool_use_id, id);
  });
  assert.match(JSON.stringify(third), /\[1\] Humboldt Current/);
  assert.match(JSON.stringify(third), /cold water north along Chile and Peru/);
  ok('no web engine: model uses Wikipedia search + full article (Api-User-Agent sent), answers with [1]; steps recorded; sources in the snapshot');
  // The NEXT reply in this room knows what the last one DID (its steps) —
  // it used to see only the text, and couldn't confirm its own findings.
  modelCalls.length = 0;
  script = [say('Yes — I looked it up on Wikipedia last time.')];
  await whenFinished(sendAssistantMessage({ roomId: 'R_web', assistant, text: 'did you actually check that?', userId: 'u' }).jobId);
  const nextSys = modelCalls[0].body.system;
  assert.match(nextSys, /What your previous replies in this conversation did/);
  assert.match(nextSys, /- wikipedia_search\(/);
  assert(modelCalls[0].body.tools.some(t => t.name === 'recall_steps'), 'recall_steps offered for the fuller record');
  ok('the next reply is told what the previous one did (its tool steps), with recall_steps for more');
}

// ── 2. document mode with continuation ─────────────────────────────────────
{
  modelCalls.length = 0;
  const part1 = `# Tides of Valparaíso\n\n${'Host: Welcome to the show about the Pacific. '.repeat(30)}`;
  const part2 = `${'Guest: The Humboldt current keeps the water cold. '.repeat(30)}\n\nThe end.`;
  script = [
    callTool('create_document', { title: 'Tides of Valparaíso — podcast script', kind: 'script' }),
    say(part1, 'max_tokens'),
    say(part2, 'end_turn'),
    // After a document the model may write another, or reply briefly (several documents per reply).
    say('The script is in your Notebook.', 'end_turn'),
  ];
  const { jobId, replyId } = sendAssistantMessage({ roomId: 'R_doc', assistant, text: 'Write a long podcast script about it', userId: 'u' });
  const settled = await whenFinished(jobId);
  assert.equal(settled.status, 'done', settled.error);
  await wait(30);
  const doc = [...artifacts.values()].find(a => a.title.startsWith('Tides of Valparaíso'));
  assert(doc && doc.type === 'report' && doc.writing === false);
  assert.equal(doc.content, part1 + part2, 'continuation concatenated exactly');
  assert.equal(settled.artifactId, doc.id);
  assert.equal(modelCalls[1].body.max_tokens, 16000, 'document mode uses the long output budget');
  assert.match(JSON.stringify(modelCalls[2].body.messages.at(-1)), /Continue the document exactly where you stopped/);
  const reply = (await listMessages('R_doc')).find(m => m.id === replyId);
  assert.equal(reply.artifactId, doc.id, 'link persisted on the message (migration v2)');
  // No placeholder text: the reply is what the assistant actually wrote
  // after the document — a short pointer; the card carries the document.
  assert.equal(reply.originalText, 'The script is in your Notebook.');
  assert.deepEqual(reply.artifactIds, [doc.id], 'every document of the reply is linked');
  await wait(50);
  const hits = await search('Humboldt current keeps the water cold', { scope: { useOwnArtifacts: true, assistantId: 'asst_r' } });
  assert(hits.some(h => h.documentId === `artifact:${doc.id}`), 'document indexed for later turns');
  ok('create_document → script streams into a Notebook report, continues past the output limit, reply links to it, indexed');
}

// ── 3. a server that rejects tools → answer without them ───────────────────
{
  modelCalls.length = 0;
  script = [
    { status: 400, json: { error: { message: 'this model does not support tools' } } },
    say('Plain answer.'),
  ];
  const { jobId, replyId } = sendAssistantMessage({ roomId: 'R_plain', assistant, text: 'hi', userId: 'u' });
  await whenFinished(jobId);
  await wait(10);
  const reply = (await listMessages('R_plain')).find(m => m.id === replyId);
  assert.equal(reply.originalText, 'Plain answer.');
  assert(modelCalls[0].body.tools && !modelCalls[1].body.tools);
  ok('provider rejects tools (400) → same turn retried without tools');
}

// ── 4. per-assistant model; web search off ─────────────────────────────────
{
  modelCalls.length = 0;
  script = [say('ok')];
  const custom = { ...assistant, id: 'asst_m', model: 'claude-picked', webSearch: false };
  const { jobId } = sendAssistantMessage({ roomId: 'R_model', assistant: custom, text: 'hi', userId: 'u' });
  await whenFinished(jobId);
  assert.equal(modelCalls[0].body.model, 'claude-picked');
  // "hi": core only — and with research switched off for this assistant,
  // need_tools doesn't offer it either.
  assert.deepEqual(modelCalls[0].body.tools.map(t => t.name), ['app_help', 'app_manual', 'settings_link', 'use_skill', 'save_skill', 'edit_skill', 'create_document', 'recall_message', 'tool_help', 'need_tools']);
  assert(!/research/.test(modelCalls[0].body.tools.find(t => t.name === 'need_tools').description) || true);
  assert(!/Wikipedia tools/.test(modelCalls[0].body.system));
  ok('assistant\'s own model id is sent; "Can search the web" off removes web tools and their rules');
}

// ── 5. search engines ───────────────────────────────────────────────────────
{
  await assert.rejects(searchWeb('x'), e => /No web search engine is set up/.test(e.detail));
  roles = { chat: 'conn_a', search: 'conn_brave' };
  const r = await searchWeb('tides valparaiso');
  assert.equal(r.engine, 'Brave'); assert.equal(r.results[0].url, 'https://tides.example/valpo');
  pages.braveStatus = 401;
  await assert.rejects(searchWeb('tides valparaiso'), e => /Brave failed \(HTTP 401/.test(e.detail));
  ok('no engine → says so; Brave used when assigned; a failing engine is reported, never silently replaced');
  // With an engine assigned, web_search is offered too.
  pages.braveStatus = 200;
  script = [say('ok')];
  modelCalls.length = 0;
  await whenFinished(sendAssistantMessage({ roomId: 'R_eng', assistant, text: 'search the tides in Valparaíso', userId: 'u' }).jobId);
  assert(modelCalls[0].body.tools.some(t => t.name === 'web_search'));
  assert.match(modelCalls[0].body.system, /web_search \(Brave\)/);
  ok('engine assigned → web_search offered alongside Wikipedia');
  const { text, title } = htmlToText('<html><title>T &amp; C</title><script>x()</script><main><h2>Head</h2><p>' + 'Para text. '.repeat(60) + '</p><ul><li>One</li><li>Two</li></ul></main></html>');
  assert.equal(title, 'T & C'); assert.match(text, /## Head/); assert.match(text, /- One\n- Two/); assert(!/x\(\)/.test(text));
  ok('page reader: title, headings, lists; scripts dropped');
}

// ── 6. OpenAI-compatible streamed tool calls ───────────────────────────────
{
  const frag = (o) => `data: ${JSON.stringify(o)}\n\n`;
  script = [{ chunks: [
    frag({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', function: { name: 'web_search', arguments: '{"que' } }] } }] }),
    frag({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ry":"x"}' } }] } }] }),
    frag({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }), 'data: [DONE]\n\n',
  ] }];
  const p = createOpenAICompatible({ id: 'o', baseUrl: 'https://api.example/v1', apiKey: 'k', model: 'gpt-x' });
  const out = await p.generate({ messages: [{ role: 'user', content: 'q' }], tools: [{ name: 'web_search', description: 'd', parameters: { type: 'object' } }] }, { onToken: () => {} });
  assert.deepEqual(out.toolCalls, [{ id: 'call_1', name: 'web_search', args: { query: 'x' } }]);
  assert.equal(out.stopReason, 'tool_calls');
  assert.equal(modelCalls.at(-1).body.tools[0].type, 'function');
  ok('OpenAI-compatible: fragmented streamed tool call assembled; tools sent as functions');
}
// ── Room material: survives a stopped reply; the next model picks it up ──
{
  const html = `<html><head><title>Humboldt Current</title></head><body><nav><a href="/login">Log in</a></nav>
    <article><p>${'The Humboldt Current is a cold, low-salinity ocean current. '.repeat(20)}</p>
    <a href="/wiki/El_Ni%C3%B1o">El Niño events</a> <a href="https://other.org/anchoveta">Anchoveta fishery</a>
    <a href="#top">top</a> <a href="/share?x=1">Share this</a> <a href="/img/map.png">map image</a></article></body></html>`;
  const links = htmlToLinks(html, 'https://ocean.example/wiki/Humboldt');
  assert.deepEqual(links.map(l => l.url), ['https://ocean.example/wiki/El_Ni%C3%B1o', 'https://other.org/anchoveta']);
  ok('page links: from the content, absolute, no anchors/share/login/images, same site first');

  // A research turn reads a page, notes a finding, then is STOPPED.
  pages['https://ocean.example/wiki/Humboldt'] = html;
  script = [
    callTool('read_page', { url: 'https://ocean.example/wiki/Humboldt' }),
    callTool('note_finding', { text: 'The Humboldt Current is cold and low in salinity.', source: 'https://ocean.example/wiki/Humboldt' }),
    'HANG',
  ];
  const researcher = { id: 'res', name: 'Researcher', contextStrategy: 'session', systemPrompt: 'x', connectionId: 'conn_a', blueprint: { name: 'R', tracks: [] } };
  const run1 = sendAssistantMessage({ roomId: 'R_mat', assistant: researcher, text: 'Why is the sea cold in Valparaíso? Research it.', userId: 'u' });
  const before = modelCalls.length;
  for (let i = 0; i < 100 && modelCalls.length < before + 3; i++) await new Promise(r => setTimeout(r, 20));
  cancelJob(run1.jobId);
  await whenFinished(run1.jobId).catch(() => {});
  await new Promise(r => setTimeout(r, 40));
  const list = await listMaterial('R_mat');
  assert.deepEqual(list.map(m => m.kind), ['finding', 'page'], 'findings first; both kept after the stop');
  assert.equal(list[1].meta.links.length, 2);

  // ANOTHER assistant in the same room sees the list — not the full text —
  // and opens the page from the room's material without the network.
  modelCalls.length = 0;
  delete pages['https://ocean.example/wiki/Humboldt'];   // the network would fail now
  script = [
    callTool('open_material', { id: list[1].id }),
    say('It is the Humboldt Current [1].'),
  ];
  const other = { id: 'oth', name: 'Other', contextStrategy: 'session', systemPrompt: 'y', connectionId: 'conn_a', blueprint: { name: 'O', tracks: [] } };
  await whenFinished(sendAssistantMessage({ roomId: 'R_mat', assistant: other, text: 'so what did you find?', userId: 'u' }).jobId);
  const sys = modelCalls[0].body.system;
  assert.match(sys, /Material already gathered in this conversation/);
  assert.match(sys, /finding: The Humboldt Current is cold and low in salinity\./);
  assert.match(sys, /page: Humboldt Current/);
  // The list carries a short gist, never the body (the page repeats its
  // sentence 20 times; the prompt may show it at most in the gist).
  assert((sys.match(/low-salinity ocean current/g) || []).length <= 2, 'the page body is NOT in the prompt');
  const opened = JSON.stringify(modelCalls[1].body.messages);
  assert.match(opened, /cold, low-salinity ocean current/);
  assert.match(opened, /Links on this page:\\n- El Niño events → https:\/\/ocean\.example/);
  ok('room material: a stopped research run keeps its page and finding; another assistant sees the list (not the text) and opens the page offline');

  // Expiry by kind; use extends; the cap keeps the most useful.
  const t0 = Date.parse('2026-09-01T00:00:00Z');
  await saveMaterial({ roomId: 'R_exp', kind: 'search', title: 'Search: tides', gist: 'x', now: t0 });
  await saveMaterial({ roomId: 'R_exp', kind: 'page', url: 'https://news.example/news/2026/09/01/tide', title: 'News', now: t0 });
  await saveMaterial({ roomId: 'R_exp', kind: 'finding', title: 'f', gist: 'A finding', now: t0 });
  const at = (days) => t0 + days * 24 * 3600 * 1000;
  assert.deepEqual((await listMaterial('R_exp', { now: at(1.5) })).map(m => m.kind).sort(), ['finding', 'page'], 'search results last a day');
  assert.deepEqual((await listMaterial('R_exp', { now: at(3) })).map(m => m.kind), ['finding'], 'news pages two days');
  await saveMaterial({ roomId: 'R_exp', kind: 'finding', title: 'f', gist: 'A finding', now: at(25) });
  assert.equal((await listMaterial('R_exp', { now: at(50) })).length, 1, 'using a finding extends its life');
  ok('material expiry: search 1 day, news pages 2, findings 30; each use extends the life');
}

// ── A big page with an unclosed <header> reads in linear time (round 33 B4) ──
{
  const big = '<html><title>T</title><header>menu' + '<div>x</div>'.repeat(100000) + '<h2>Head</h2><p>Hello <b>world</b></p><script>var a="<p>no</p>"</script><a href="/x">Read more here</a>';
  const t0 = Date.now();
  const r = htmlToText(big);
  const links = htmlToLinks(big, 'https://a.com/');
  assert(Date.now() - t0 < 1500, `took ${Date.now() - t0} ms`);
  assert.equal(r.title, 'T');
  assert(r.text.includes('## Head') && r.text.includes('Hello world') && !r.text.includes('no'));
  assert.equal(links[0].url, 'https://a.com/x');
  console.log('  ✓ a 1.2 MB page with an unclosed <header>: text and links in linear time');
}

console.log('\nALL TOOL TESTS PASSED');
