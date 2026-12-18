/**
 * MCP client — the Model Context Protocol over Streamable HTTP (JSON-RPC 2.0
 * POSTed to one URL; the answer is JSON, or an event stream carrying it).
 *
 *   initialize → (Mcp-Session-Id) → notifications/initialized
 *   tools/list (paged by cursor) · tools/call
 *
 * One session per server, reused; a 404 on a stale session starts a new one
 * once. Through the privacy relays like every request (throughPool). The
 * server's token is the connection's key (keychain), sent as the header the
 * server asks for (Authorization: Bearer … by default) — never shown.
 *
 * ECONOMY: the tool LIST (names, one line each) is cached per server; a
 * tool's full parameter schema is fetched from that cache only when asked;
 * results are cut to MAX_RESULT characters with a note saying so.
 */
import { throughPool, isRelayFailure } from '../network/proxy';

export const PROTOCOL = '2025-06-18';
export const MAX_RESULT = 6000;
const LIST_TTL_MS = 10 * 60 * 1000;
const CALL_TIMEOUT_MS = 60000;

const sessions = new Map();   // serverId → { id, protocol }
const toolCache = new Map();  // serverId → { at, tools }
let rpcId = 0;

export class McpError extends Error {
  constructor(message, { code = null, status = null, server = null } = {}) {
    super(message);
    this.name = 'McpError'; this.code = code; this.status = status; this.server = server;
  }
}

/** The JSON-RPC message answering `id` in a JSON body or an SSE stream. */
export function pickResponse(text, contentType, id) {
  const body = String(text || '');
  const fromJson = (v) => (Array.isArray(v) ? v.find(m => m && m.id === id) : (v && (v.id === id || v.id == null) ? v : null));
  if (/text\/event-stream/i.test(contentType || '') || /^\s*(event|data|id|retry):/m.test(body) && !/^\s*[{[]/.test(body)) {
    // Events are separated by a blank line; a data: field may span lines.
    for (const block of body.split(/\r?\n\r?\n/)) {
      const data = block.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
      if (!data) continue;
      try { const m = fromJson(JSON.parse(data)); if (m && m.id === id) return m; } catch { /* not JSON: skip */ }
    }
    return null;
  }
  try { return fromJson(JSON.parse(body)); } catch { return null; }
}

function headersFor(server, token, session) {
  const h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (token) {
    const name = String(server.authHeader || 'Authorization').trim() || 'Authorization';
    h[name] = name.toLowerCase() === 'authorization' && !/^(bearer|basic|token)\s/i.test(token) ? `Bearer ${token}` : token;
  }
  if (session?.id) h['Mcp-Session-Id'] = session.id;
  if (session?.protocol) h['MCP-Protocol-Version'] = session.protocol;
  return h;
}

/** One POST; → { status, text, type, session } (raw — callers decide). */
async function post(server, headers, payload, { signal, timeoutMs }) {
  return throughPool(server.url, headers, async (routed) => {
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    signal?.addEventListener?.('abort', onAbort);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeoutMs);
    try {
      const res = await fetch(routed.url, { method: 'POST', headers: routed.headers, body: JSON.stringify(payload), signal: ctl.signal });
      const text = await res.text();
      if (routed.proxy && isRelayFailure(res.status, h => res.headers?.get?.(h))) throw Object.assign(new Error(`relay HTTP ${res.status}`), { relayFailure: true, detail: `HTTP ${res.status}` });
      return { status: res.status, text, type: res.headers?.get?.('content-type') || '', session: res.headers?.get?.('mcp-session-id') || null };
    } catch (e) {
      if ((e?.name === 'AbortError' && !timedOut) || e?.relayFailure) throw e;
      if (routed.proxy) throw Object.assign(e instanceof Error ? e : new Error(String(e)), { relayFailure: true, detail: timedOut ? 'timed out' : 'unreachable' });
      let host = server.url;
      try { host = new URL(server.url).host; } catch { /* keep */ }
      throw new McpError(timedOut ? `${server.name || host} did not answer within ${Math.round(timeoutMs / 1000)} s.` : `Can't reach ${server.name || host} (${host}). Check the address and that this phone can reach it.`,
        { code: timedOut ? 'timeout' : 'unreachable', server: server.id });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener?.('abort', onAbort);
    }
  });
}

const httpProblem = (server, r) => {
  const who = server.name || server.url;
  if (r.status === 401 || r.status === 403) return new McpError(`${who} refused the token (HTTP ${r.status}). Check it in Settings → MCP servers.`, { code: 'auth', status: r.status, server: server.id });
  if (r.status === 404) return new McpError(`${who}: no MCP endpoint at this address (HTTP 404). The URL usually ends in /mcp.`, { code: 'not_found', status: 404, server: server.id });
  return new McpError(`${who} answered HTTP ${r.status}: ${String(r.text || '').slice(0, 160)}`, { code: 'http', status: r.status, server: server.id });
};

async function rpc(server, token, method, params, { signal, timeoutMs = 20000, notify = false, retried = false } = {}) {
  const session = sessions.get(server.id);
  if (!session && method !== 'initialize') {
    await initialize(server, token, { signal });
    return rpc(server, token, method, params, { signal, timeoutMs, notify, retried });
  }
  const id = notify ? undefined : ++rpcId;
  const payload = notify ? { jsonrpc: '2.0', method, ...(params ? { params } : {}) } : { jsonrpc: '2.0', id, method, ...(params ? { params } : {}) };
  const r = await post(server, headersFor(server, token, method === 'initialize' ? null : session), payload, { signal, timeoutMs });
  // An expired session: start a new one, once.
  if (r.status === 404 && session && !retried && method !== 'initialize') {
    sessions.delete(server.id);
    return rpc(server, token, method, params, { signal, timeoutMs, notify, retried: true });
  }
  if (notify) return null;
  if (r.status < 200 || r.status >= 300) throw httpProblem(server, r);
  const m = pickResponse(r.text, r.type, id);
  if (!m) throw new McpError(`${server.name || server.url} sent an answer that is not MCP (${String(r.text || '').slice(0, 120) || 'empty'}).`, { code: 'protocol', server: server.id });
  if (m.error) throw new McpError(`${server.name || server.url}: ${m.error.message || 'error'}${m.error.code != null ? ` (${m.error.code})` : ''}`, { code: 'rpc', server: server.id });
  if (method === 'initialize') return { result: m.result, session: r.session };
  return m.result;
}

export async function initialize(server, token, { signal } = {}) {
  const { result, session } = await rpc(server, token, 'initialize', {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: 'Vexyline', version: '1' },
  }, { signal });
  const s = { id: session || null, protocol: result?.protocolVersion || PROTOCOL, info: result?.serverInfo || null, instructions: result?.instructions || '' };
  sessions.set(server.id, s);
  await rpc(server, token, 'notifications/initialized', null, { signal, notify: true }).catch(() => {});
  return s;
}

/** Short form kept for listing (and in the Settings screen). */
export const briefTool = (t) => ({
  name: t.name,
  description: String(t.description || '').split(/\n/)[0].slice(0, 140),
  readOnly: t.annotations?.readOnlyHint === true,
  destructive: t.annotations?.destructiveHint === true,
});

/** Every tool, paged; cached LIST_TTL_MS. → [{ name, description, inputSchema, annotations }] */
export async function listTools(server, token, { signal, fresh = false } = {}) {
  const hit = toolCache.get(server.id);
  if (!fresh && hit && Date.now() - hit.at < LIST_TTL_MS) return hit.tools;
  const tools = [];
  let cursor;
  for (let page = 0; page < 20; page++) {
    const r = await rpc(server, token, 'tools/list', cursor ? { cursor } : {}, { signal });
    tools.push(...(r?.tools || []));
    cursor = r?.nextCursor;
    if (!cursor) break;
  }
  toolCache.set(server.id, { at: Date.now(), tools });
  return tools;
}

/** A tool's result as text for the model (cut to MAX_RESULT, with a note). */
export function resultText(res, max = MAX_RESULT) {
  const parts = [];
  for (const c of res?.content || []) {
    if (c.type === 'text') parts.push(c.text);
    else if (c.type === 'resource' && c.resource?.text) parts.push(c.resource.text);
    else if (c.type === 'resource_link') parts.push(`[resource] ${c.name || ''} ${c.uri || ''}`.trim());
    else if (c.type === 'image' || c.type === 'audio') parts.push(`[${c.type} ${c.mimeType || ''} — not shown]`);
  }
  if (!parts.length && res?.structuredContent) parts.push(JSON.stringify(res.structuredContent));
  let text = parts.join('\n').trim() || '(no content)';
  if (text.length > max) text = `${text.slice(0, max)}\n… (cut: ${text.length} characters in all — ask the tool for less, e.g. a filter, a page or a limit)`;
  return res?.isError ? `The tool reported an error:\n${text}` : text;
}

export async function callTool(server, token, name, args, { signal } = {}) {
  return rpc(server, token, 'tools/call', { name, arguments: args || {} }, { signal, timeoutMs: CALL_TIMEOUT_MS });
}

/** Settings → Test: connect and list. → { ok, text, tools } */
export async function testServer(server, token) {
  try {
    sessions.delete(server.id);
    const s = await initialize(server, token);
    const tools = await listTools(server, token, { fresh: true });
    const who = s.info?.name ? `${s.info.name}${s.info.version ? ` ${s.info.version}` : ''}` : (server.name || 'Server');
    return { ok: true, text: `${who}: ${tools.length} tool${tools.length === 1 ? '' : 's'}`, tools: tools.map(briefTool) };
  } catch (e) {
    return { ok: false, text: e?.message || String(e), tools: null };
  }
}

/** Forget a server's session and tools (edited or removed). */
export function forgetServer(id) { sessions.delete(id); toolCache.delete(id); }

/** Tests only. */
export const _internals = { sessions, toolCache };
