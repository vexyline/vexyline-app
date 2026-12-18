/**
 * MCP servers: a real (local) Streamable-HTTP MCP server spoken to by the
 * app's client — session, paged tools/list, JSON and event-stream answers,
 * an expired session — and the two assistant tools on top: which servers an
 * assistant sees, parameters checked before the network, approval by the
 * server's setting, reuse of a read-only result, cut results, and the
 * "two identical failures → stop" rule.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { pickResponse, testServer, listTools, resultText, forgetServer, MAX_RESULT, _internals } from '../../src/services/mcp/client.js';
import mcpInjector, { mcpServersFor, mcpNeedsApproval, missingArgs, _mcpMemory } from '../../src/services/context/injectors/mcp.js';
import { selectGroups, capabilityMap, resolveGroupNames } from '../../src/services/context/intent.js';
import { pendingApprovals, answerApproval } from '../../src/services/approvals.js';
import { configureAppState } from '../../src/services/appState.js';
import { saveKey } from '../../src/services/llm/secrets.js';
import { messageStore } from '../../src/db/store.js';
import { configureNetwork } from '../../src/services/network/proxy.js';

const ok = (m) => console.log('  ✓', m);
configureNetwork({ getState: () => ({ privacy: { enabled: false, proxies: [] } }) });

// ── answers: JSON and event streams ────────────────────────────────────────
{
  assert.deepEqual(pickResponse('{"jsonrpc":"2.0","id":3,"result":{"a":1}}', 'application/json', 3).result, { a: 1 });
  const sse = 'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\nevent: message\ndata: {"jsonrpc":"2.0","id":7,\ndata: "result":{"ok":true}}\n\n';
  assert.deepEqual(pickResponse(sse, 'text/event-stream', 7).result, { ok: true }, 'the answer among other events; data split over lines');
  assert.equal(pickResponse('<html>nope</html>', 'text/html', 1), null);
  assert.match(resultText({ content: [{ type: 'text', text: 'x'.repeat(MAX_RESULT + 50) }] }), /cut: 6050 characters/);
  assert.match(resultText({ isError: true, content: [{ type: 'text', text: 'bad id' }] }), /^The tool reported an error:\nbad id/);
  assert.equal(resultText({ content: [], structuredContent: { n: 2 } }), '{"n":2}');
  ok('answers: JSON or an event stream (the right id, multi-line data); results cut with a note; errors and structured content');
}

// ── a local MCP server ─────────────────────────────────────────────────────
const TOKEN = 'tok_secret_123';
const seen = { calls: [], auth: new Set(), sessions: new Set(), inits: 0 };
let killSession = false;
const TOOLS = [
  { name: 'search_notes', description: 'Find notes by words.\nMore text.', inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words' }, limit: { type: 'number' } }, required: ['query'] }, annotations: { readOnlyHint: true } },
  { name: 'create_note', description: 'Create a note.', inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] }, annotations: { destructiveHint: false } },
  { name: 'big_dump', description: 'Returns a lot.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
  { name: 'always_fails', description: 'Fails.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (req.url !== '/mcp') { res.writeHead(404).end('not here'); return; }
    seen.auth.add(req.headers.authorization);
    const msg = JSON.parse(body || '{}');
    const sid = req.headers['mcp-session-id'];
    if (msg.method !== 'initialize' && killSession && sid) { killSession = false; seen.sessions.delete(sid); res.writeHead(404).end('no session'); return; }
    if (msg.method !== 'initialize' && !seen.sessions.has(sid)) { res.writeHead(400).end('missing session'); return; }
    const send = (result, sse = false) => {
      const payload = JSON.stringify({ jsonrpc: '2.0', id: msg.id, result });
      if (sse) { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.end(`event: message\ndata: ${payload}\n\n`); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(payload);
    };
    if (msg.method === 'initialize') {
      seen.inits += 1;
      const id = `s${seen.inits}`; seen.sessions.add(id);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Mcp-Session-Id': id });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'Notes MCP', version: '1.2' }, capabilities: { tools: {} } } }));
      return;
    }
    if (msg.method === 'notifications/initialized') { res.writeHead(202).end(); return; }
    if (msg.method === 'tools/list') {
      const page = msg.params?.cursor === 'p2' ? 1 : 0;
      send(page ? { tools: TOOLS.slice(2) } : { tools: TOOLS.slice(0, 2), nextCursor: 'p2' }, page === 1);
      return;
    }
    if (msg.method === 'tools/call') {
      seen.calls.push(msg.params);
      const { name, arguments: a } = msg.params;
      if (name === 'search_notes') send({ content: [{ type: 'text', text: `found 2 for ${a.query}` }] }, true);
      else if (name === 'create_note') send({ content: [{ type: 'text', text: `created ${a.title}` }] });
      else if (name === 'big_dump') send({ content: [{ type: 'text', text: 'y'.repeat(9000) }] });
      else send({ isError: true, content: [{ type: 'text', text: 'it broke' }] });
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Method not found' } }));
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/mcp`;

try {
  const sv = { id: 'notes', name: 'Notes', url, authHeader: 'Authorization', hasToken: true, enabled: true, everyone: false, approval: 'writes', tools: [] };

  // ── client ──────────────────────────────────────────────────────────────
  const t1 = await testServer(sv, TOKEN);
  assert.equal(t1.ok, true, t1.text);
  assert.equal(t1.text, 'Notes MCP 1.2: 4 tools', 'both pages listed');
  assert.deepEqual(t1.tools.map(x => x.name), ['search_notes', 'create_note', 'big_dump', 'always_fails']);
  assert.equal(t1.tools[0].description, 'Find notes by words.', 'one line kept');
  assert.equal(t1.tools[0].readOnly, true);
  assert(seen.auth.has(`Bearer ${TOKEN}`), 'the token goes as Bearer');
  const bad = await testServer({ ...sv, url: `http://127.0.0.1:${server.address().port}/nothing-here`, id: 'x' }, null);
  assert.equal(bad.ok, false);
  assert.match(bad.text, /no MCP endpoint at this address \(HTTP 404\)/);
  const inits = seen.inits;
  await listTools(sv, TOKEN);
  assert.equal(seen.inits, inits, 'the list is cached (no new session, no new call)');
  ok('client: session started (initialize → Mcp-Session-Id), tools listed over two pages (JSON and stream), token as Bearer, list cached');

  // ── which servers an assistant sees ────────────────────────────────────
  await saveKey('mcp_notes', TOKEN);
  const servers = [
    { ...sv, tools: t1.tools },
    { id: 'gh', name: 'GitHub', url: 'https://example.invalid/mcp', everyone: true, enabled: true, tools: [] },
    { id: 'off', name: 'Old', url: 'https://example.invalid/mcp', everyone: true, enabled: false, tools: [] },
  ];
  const dispatched = [];
  configureAppState({ getState: () => ({ mcp: { servers } }), dispatch: (a) => dispatched.push(a) });
  const alice = { id: 'alice', name: 'Alice', mcpServers: ['notes'] };
  const bob = { id: 'bob', name: 'Bob' };
  assert.deepEqual(mcpServersFor(alice).map(s => s.id), ['notes', 'gh'], 'its own choice + every-assistant ones; never a disabled one');
  assert.deepEqual(mcpServersFor(bob).map(s => s.id), ['gh']);
  assert.equal(mcpInjector.applies({ assistant: alice, toolsOffered: false }), false, 'no tools offered → nothing about MCP');
  const sys = mcpInjector.system({ assistant: alice, toolsOffered: true });
  assert.match(sys, /- Notes: search_notes, create_note, big_dump, always_fails/);
  assert.match(sys, /- GitHub: tools not listed yet — call mcp_tools first/);
  assert(!/inputSchema|properties/.test(sys), 'no schemas in the prompt — names only');
  ok('who sees what: chosen servers + "every assistant" ones, never disabled ones; the prompt carries tool NAMES only');

  // ── the tools ───────────────────────────────────────────────────────────
  await messageStore.prefetch('R_mcp');
  const [toolsTool, callToolTool] = mcpInjector.tools({ assistant: alice, roomId: 'R_mcp', toolsOffered: true });
  const one = await toolsTool.run({ server: 'notes', tool: 'search_notes' }, {});
  assert.match(one, /search_notes: Find notes by words/);
  assert.match(one, /query: string — Words/);
  assert.match(one, /limit\?: number/);
  assert.match(await toolsTool.run({ server: 'Notes' }, {}), /4 tools:\n- search_notes \(read-only\): Find notes by words\./);

  const before = seen.calls.length;
  const missing = await callToolTool.run({ server: 'Notes', tool: 'search_notes', arguments: {} }, {});
  assert.match(missing, /Missing required argument\(s\): query\. Nothing was run\./);
  assert.equal(seen.calls.length, before, 'never reached the server');

  const r1 = await callToolTool.run({ server: 'Notes', tool: 'search_notes', arguments: { query: 'chile' } }, {});
  assert.equal(r1.content, 'found 2 for chile', 'a read-only tool runs at once (stream answer)');
  const r2 = await callToolTool.run({ server: 'Notes', tool: 'search_notes', arguments: { query: 'chile' } }, {});
  assert.match(r2, /reused/);
  assert.equal(seen.calls.length, before + 1, 'the same read-only call a moment later is not sent again');

  const w = callToolTool.run({ server: 'Notes', tool: 'create_note', arguments: { title: 'Trip' } }, {});
  for (let k = 0; k < 150 && !messageStore.snapshot('R_mcp').data.some(m => m.approval); k++) await new Promise(res => setTimeout(res, 20));
  const card = messageStore.snapshot('R_mcp').data.find(m => m.approval);
  assert(card && /Notes → create_note/.test(card.approval.detail) && /"title": "Trip"/.test(card.approval.detail), 'the card shows server, tool and arguments');
  answerApproval(pendingApprovals()[0], true);
  assert.equal((await w).content, 'created Trip');
  const d = callToolTool.run({ server: 'Notes', tool: 'create_note', arguments: { title: 'No' } }, {});
  for (let k = 0; k < 100 && !pendingApprovals().length; k++) await new Promise(res => setTimeout(res, 10));
  answerApproval(pendingApprovals()[0], false);
  assert.match(await d, /did not approve/);
  assert(!seen.calls.some(c => c.arguments?.title === 'No'), 'a refused call never reaches the server');

  const big = await callToolTool.run({ server: 'Notes', tool: 'big_dump', arguments: {} }, {});
  assert.match(big.content, /cut: 9000 characters/);

  const f1 = await callToolTool.run({ server: 'Notes', tool: 'always_fails', arguments: {} }, {});
  assert.match(f1.content, /The tool reported an error/);
  await callToolTool.run({ server: 'Notes', tool: 'always_fails', arguments: {} }, {});
  const f3 = await callToolTool.run({ server: 'Notes', tool: 'always_fails', arguments: {} }, {});
  assert.match(f3, /already failed twice\. Do NOT retry it the same way/);
  assert.equal(seen.calls.filter(c => c.name === 'always_fails').length, 2, 'the third identical try is not sent');

  assert.match(await callToolTool.run({ server: 'Nope', tool: 'x' }, {}), /No MCP server "Nope"\. Use one of: Notes, GitHub/);
  ok('mcp_tools / mcp_call: parameters on demand; required ones checked before the network; read-only runs and is reused; a change waits for approval (refused = never sent); results cut; 2 identical failures → stop');

  // ── an expired session is renewed once ─────────────────────────────────
  killSession = true;
  _mcpMemory.recent.clear();
  const again = await callToolTool.run({ server: 'Notes', tool: 'search_notes', arguments: { query: 'peru' } }, {});
  assert.equal(again.content, 'found 2 for peru');
  ok('an expired session (404) is renewed once and the call goes through');

  // ── approval rules ─────────────────────────────────────────────────────
  const ro = { annotations: { readOnlyHint: true } };
  assert.equal(mcpNeedsApproval({ approval: 'writes' }, ro), false);
  assert.equal(mcpNeedsApproval({ approval: 'writes' }, {}), true, 'not marked read-only → asks');
  assert.equal(mcpNeedsApproval({ approval: 'ask' }, ro), true);
  assert.equal(mcpNeedsApproval({ approval: 'never' }, {}), false);
  assert.deepEqual(missingArgs({ inputSchema: { required: ['a', 'b'] } }, { a: 1, b: '' }), ['b']);
  ok('approval: every call / changes only (read-only hint) / never');
} finally {
  server.close();
  forgetServer('notes');
  _internals.sessions.clear();
}

// ── groups: only for assistants with servers ─────────────────────────────
{
  assert(!selectGroups('use mcp please').has('mcp'), 'no servers → never');
  assert(selectGroups('use mcp please', { mcpNames: ['Notes'] }).has('mcp'));
  assert(selectGroups('look it up in notes', { mcpNames: ['Notes'] }).has('mcp'), 'naming a server loads it');
  assert(!selectGroups('hello there', { mcpNames: ['Notes'] }).has('mcp'), 'otherwise one need_tools away');
  assert.deepEqual(resolveGroupNames(['mcp_call']), ['mcp']);
  assert(!/mcp:/.test(capabilityMap(new Set())), 'not in the map without servers');
  assert.match(capabilityMap(new Set(), { mcpNames: ['Notes', 'GitHub'] }), /○ mcp: .*servers: Notes, GitHub/);
  ok('the mcp group: only with servers; loaded by "MCP" or a server\'s name; in the capability map with the server names');
}
