/**
 * Proxy pool, fallback tiers, and reply warnings.
 */
import assert from 'node:assert/strict';
import { configureNetwork, throughPool } from '../../src/services/network/proxy.js';
import { requestJSON, streamLines } from '../../src/services/llm/transport.js';
import { saveKey } from '../../src/services/llm/secrets.js';
import { configureRegistry, withRole } from '../../src/services/llm/registry.js';
import { noticeFor } from '../../src/services/chat/assistantTurns.js';

const ok = (m) => console.log('  ✓', m);
let privacy = { enabled: true, proxies: [], allowDirect: false, bypassLocal: true };
configureNetwork({ getState: () => ({ privacy }) });

// Fake internet: relays A (down), B (works), C (answers 502 on its own);
// target api.example: echoes, or 401 when asked.
const hits = [];
globalThis.fetch = async (url, init = {}) => {
  const h = init.headers || {};
  hits.push({ url, h });
  const target = h['X-Target-URL'] || url.replace(/^https:\/\/relay-[a-z]+\.test\//, '');
  const via = /^https:\/\/relay-([a-z]+)\.test/.exec(url)?.[1];
  const res = (status, body, headers = {}) => ({
    ok: status < 300, status, text: async () => JSON.stringify(body),
    headers: { get: k => headers[k.toLowerCase()] ?? null },
  });
  if (via === 'a') throw new TypeError('Network request failed');
  if (via === 'c') return res(502, { error: 'bad gateway' });                      // relay's own failure
  if (via === 'b' && h['X-Relay-Token'] !== 'tok') return res(403, { error: 'forbidden' });
  const relayed = via ? { 'x-relay': 'ok' } : {};
  if (target.includes('/deny')) return res(401, { error: { message: 'bad key' } }, relayed);
  if (target.includes('/boom')) return res(503, { error: { message: 'overloaded' } }, relayed);
  return res(200, { via: via || 'direct', target }, relayed);
};

await saveKey('proxy_b', 'tok');
privacy.proxies = [
  { id: 'a', label: 'A', url: 'https://relay-a.test', mode: 'header' },
  { id: 'c', label: 'C', url: 'https://relay-c.test', mode: 'prefix' },
  { id: 'b', label: 'B', url: 'https://relay-b.test', mode: 'header', hasToken: true },
];
{
  const r = await requestJSON({ url: 'https://api.example/v1/models' });
  assert.equal(r.via, 'b'); assert.equal(r.target, 'https://api.example/v1/models');
  assert.equal(hits.at(-1).h['X-Relay-Token'], 'tok');
  ok('A unreachable, C answers 502 itself → both skipped, B (with token) carries the request');
}
{
  hits.length = 0;
  await requestJSON({ url: 'https://api.example/v1/models' });
  assert.equal(hits[0].url, 'https://relay-b.test', 'failed relays cool down: B tried first now');
  ok('failed relays are put on cooldown; the working one goes first');
}
{
  await assert.rejects(requestJSON({ url: 'https://api.example/deny' }), e => e.status === 401 && !e.relayFailure);
  await assert.rejects(requestJSON({ url: 'https://api.example/boom' }), e => e.status === 503 && !e.relayFailure);
  ok("the TARGET's errors (401, a forwarded 503) pass through — not treated as relay failures");
}
{
  privacy = { ...privacy, proxies: [privacy.proxies[0]] };   // only A (down)
  await assert.rejects(requestJSON({ url: 'https://api.example/x' }), e => /Every proxy failed/.test(e.detail));
  privacy = { ...privacy, allowDirect: true };
  assert.equal((await requestJSON({ url: 'https://api.example/x' })).via, 'direct');
  ok('all relays down → stop by default; direct only when allowed');
}
{
  hits.length = 0;
  privacy = { ...privacy, allowDirect: false };
  const r = await requestJSON({ url: 'http://192.168.1.20:11434/v1/models' });
  assert.equal(r.via, 'direct'); assert.equal(hits[0].url, 'http://192.168.1.20:11434/v1/models');
  privacy = { ...privacy, enabled: false };
  assert.equal((await requestJSON({ url: 'https://api.example/y' })).via, 'direct');
  ok('local network bypasses relays; Privacy off → direct');
}
{
  // Streaming through a relay: XHR goes to the relay with the target header.
  privacy = { enabled: true, allowDirect: false, bypassLocal: true, proxies: [{ id: 'b', label: 'B', url: 'https://relay-b.test', mode: 'header', hasToken: true }] };
  let opened = null;
  globalThis.XMLHttpRequest = class {
    open(m, u) { opened = { u, h: {} }; }
    setRequestHeader(k, v) { opened.h[k] = v; }
    getResponseHeader() { return 'ok'; }
    send() { this.status = 200; this.responseText = 'data: {"a":1}\n\n'; setTimeout(() => { this.onprogress?.(); this.onload?.(); }, 1); }
  };
  const lines = [];
  await streamLines({ url: 'https://api.anthropic.com/v1/messages', headers: { 'x-api-key': 'k' }, body: {}, onLine: l => lines.push(l) });
  assert.equal(opened.u, 'https://relay-b.test');
  assert.equal(opened.h['X-Target-URL'], 'https://api.anthropic.com/v1/messages');
  assert.equal(opened.h['x-api-key'], 'k');
  assert.deepEqual(lines, ['data: {"a":1}', '']);
  ok('streaming requests (SSE over XHR) go through the relay with the target in a header');
}

// ── Fallback tiers ──────────────────────────────────────────────────────────
{
  privacy = { enabled: false, proxies: [] };
  const conns = [
    { id: 'c1', kind: 'anthropic', label: 'Anthropic', model: 'default-a', hasKey: false },
    { id: 'c2', kind: 'openai', label: 'OpenAI', model: 'default-o', hasKey: false },
  ];
  configureRegistry({ getState: () => ({ connections: { connections: conns, roles: {} } }), dispatch: () => {} });
  const tried = [];
  const out = await withRole('chat', async (provider, connection, attempts) => {
    tried.push(`${connection.id}:${connection.model}`);
    if (connection.id === 'c1') throw Object.assign(new Error('x'), { status: 529, detail: 'overloaded' });
    return { answeredBy: connection.id, attempts };
  }, { tiers: [{ connectionId: 'c1', model: 'picked-a' }, { connectionId: 'gone' }, { connectionId: 'c2', model: 'picked-o' }] });
  assert.deepEqual(tried, ['c1:picked-a', 'c2:picked-o'], 'each tier with ITS model; deleted connection skipped');
  assert.equal(out.answeredBy, 'c2');
  assert.match(out.attempts[0].error, /529/);
  ok('tiers: #1 (its own model) fails → #2 answers with its own model; a deleted tier is skipped; attempts recorded');

  const n = noticeFor({ attempts: out.attempts, connection: conns[1], toolLog: [], toolsOffered: true }, { assistant: {}, userText: 'hi' });
  assert.match(n, /Anthropic failed \(HTTP 529 — overloaded\); answered by OpenAI/);
  const n2 = noticeFor({ attempts: [], connection: { id: 'local' }, toolLog: [], toolsOffered: false }, { assistant: {}, userText: 'search wikipedia for sentinel islands' });
  assert.match(n2, /Can't search with the on-device model/);
  assert.equal(noticeFor({ attempts: [], connection: conns[0], toolLog: [], toolsOffered: true }, { assistant: {}, userText: 'hello' }), null);
  ok('warnings: fallback named with the reason; "can\'t search" when asked to search without tools; none otherwise');
}
{
  const { parseProxyString } = await import('../../src/services/network/proxy.js');
  assert.deepEqual((({ kind, host, port, user, pass, supported }) => ({ kind, host, port, user, pass, supported }))(parseProxyString('http://bob:s3cret@10.0.0.2:8080')),
    { kind: 'http', host: '10.0.0.2', port: 8080, user: 'bob', pass: 's3cret', supported: true });
  assert.equal(parseProxyString('socks5://u:p@proxy.example:1080').kind, 'socks');
  assert.deepEqual((({ host, port, user, pass }) => ({ host, port, user, pass }))(parseProxyString('1.2.3.4:3128:alice:pw')), { host: '1.2.3.4', port: 3128, user: 'alice', pass: 'pw' });
  assert.equal(parseProxyString('https://relay.me.workers.dev/').kind, 'relay');
  assert.equal(parseProxyString('https://relay.me.workers.dev/').supported, true);
  assert.equal(parseProxyString('nonsense here').kind, 'unknown');
  console.log('  ✓ proxy strings recognised: relay, http/socks with credentials, host:port:user:pass');

  // The native proxy (modules/vexy-proxy): config from a string + form, exit IP, safe without the module.
  const np = await import('../../src/services/network/nativeProxy.js');
  assert.deepEqual(np.proxyConfigFrom('socks5://alice:pw@proxy.example:1080'),
    { type: 'socks', host: 'proxy.example', port: 1080, username: 'alice', password: 'pw', bypassLocal: true });
  assert.deepEqual(np.proxyConfigFrom('10.1.1.1:3128', { username: 'bob', password: 'x', bypassLocal: false }),
    { type: 'http', host: '10.1.1.1', port: 3128, username: 'bob', password: 'x', bypassLocal: false }, 'form fields fill or override the string');
  assert.equal(np.proxyConfigFrom('socks5://u:old@h:1080', { password: 'new' }).password, 'new');
  assert.match(np.proxyConfigFrom('https://relay.example.workers.dev').error, /relay/);
  assert.match(np.proxyConfigFrom('what is this').error, /Not a proxy address/);
  assert.equal(np.exitIpOf('{"ip":"203.0.113.7"}'), '203.0.113.7');
  assert.equal(np.exitIpOf('203.0.113.9\n'), '203.0.113.9');
  assert.equal(np.proxyModuleAvailable(), false);
  assert.equal(np.applyProxy({ type: 'socks', host: 'h', port: 1 }), false, 'no module: a safe no-op');
  assert.equal(np.proxyStatus().available, false);
  assert.match((await np.runProxyTest({})).error, /rebuild/);
  console.log('  ✓ native proxy: config from string + form (form wins), exit IP parsed, safe no-op on a build without the module');
}

// ── Proxy list: first that works; none works → stay on the first; off → cleared ─
{
  const { configureAppState } = await import('../../src/services/appState.js');
  let st = { privacy: { netProxyOn: true, netProxies: [
    { id: 'a', type: 'socks', host: 'dead.example', port: 1080, enabled: true },
    { id: 'b', type: 'http', host: 'ok.example', port: 8080, enabled: true },
    { id: 'c', type: 'http', host: 'skipped.example', port: 3128, enabled: false },
  ] } };
  const actions = [];
  configureAppState({ getState: () => st, dispatch: (a) => actions.push(a) });
  const pm = await import('../../src/services/network/proxyManager.js');
  let applied = null; let cleared = 0;
  const deps = (okHosts) => ({ available: () => true, test: async (cfg) => ({ ok: okHosts.includes(cfg.host), ms: 5 }), apply: (cfg) => { applied = cfg.host; }, clear: () => { cleared += 1; } });
  let r = await pm.checkProxies(deps(['ok.example', 'skipped.example']));
  assert.equal(r.active, 'b', 'the first WORKING proxy is used (a failed, b works)');
  assert.equal(applied, 'ok.example');
  r = await pm.checkProxies(deps([]));
  assert.equal(r.allFailed, true);
  assert.equal(applied, 'dead.example', 'none works → stay on the first: fail closed, never direct');
  st = { privacy: { ...st.privacy, netProxyOn: false } };
  r = await pm.checkProxies(deps(['ok.example']));
  assert.equal(cleared, 1, 'switched off → the native proxy is cleared');
  assert.equal(st.privacy.netProxies.length, 3, '— and the list is kept');
  console.log('  ✓ proxy list: first working proxy used, disabled ones skipped, none working → first stays (fail closed), off → cleared with the list kept');
}

console.log('\nALL NETWORK TESTS PASSED');
