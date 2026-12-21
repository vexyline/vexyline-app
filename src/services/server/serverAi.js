/**
 * A SERVER'S OWN AI, from the phone (round 39 S1–S8) — host: server_ai.rs.
 *
 *   secrets    hostRuns.listKeys / putKey / deleteKey with the server's id
 *              (values sealed to the host on this phone, never read back)
 *   providers  the providers its assistants answer with (a secret by NAME)
 *   mcp        its MCP servers (a token secret by NAME, an allow-list of tools)
 *   routing    which provider and model answer, in order (fallbacks)
 *   assistant  how one of its assistants answers (served, model, instructions,
 *              members' own provider, secrets, MCP, public, budget)
 *   public     assistants anyone on the host may find and talk to
 *
 * BRING FROM THIS PHONE: one of your providers, secrets or MCP servers copied
 * into the server — its key read from this phone's keychain and sealed to the
 * host right here (sealTo.js), so it is readable only by that host. The pure
 * mapping is `fromConnection` / `fromMcp` (tested).
 */
import { connectionOf } from './instances';
import { putKey, cleanKeyName, defaultBase } from './hostRuns';
import { loadKey } from '../llm/secrets';
import { readSecret } from '../secrets/envSecrets';
import { getPreset } from '../llm/types';
import { t as tx } from '../../i18n';

function conn(instanceId) {
  const c = connectionOf(instanceId);
  if (!c) throw new Error(tx('errors.hostNotLinked', 'That host is not linked on this phone.'));
  return c;
}
const call = (server, t, d = {}) => conn(server.instanceId).request(t, { server: server.id, ...d });

export const listProviders = async (server) => (await call(server, 'server.provider.list'))?.providers || [];
export const putProvider = async (server, p) => (await call(server, 'server.provider.put', p))?.provider;
export const deleteProvider = (server, id) => call(server, 'server.provider.delete', { id });

export const listMcp = async (server) => (await call(server, 'server.mcp.list'))?.mcp || [];
export const putMcp = async (server, m) => (await call(server, 'server.mcp.put', m))?.mcp;
export const deleteMcp = (server, id) => call(server, 'server.mcp.delete', { id });

export const getRouting = async (server) => (await call(server, 'server.routing.get'))?.routing || { chat: [], members: false };
export const setRouting = async (server, routing) => (await call(server, 'server.routing.set', { routing }))?.routing;

export const assistantSettings = async (server, id) => (await call(server, 'server.assistant.settings', { id }))?.settings || null;
export const setAssistantSettings = async (server, id, settings) => (await call(server, 'server.assistant.settings.set', { id, settings }))?.settings;

export const publicAssistants = async (instanceId, q = '', maxMaturity = 0) => (await conn(instanceId).request('assistant.public.list', { q, limit: 30, maxMaturity }))?.assistants || [];
export const publicAssistant = async (instanceId, server, id) => (await conn(instanceId).request('assistant.public.get', { server, id }))?.assistant || null;

/**
 * What a server may add: the app's own kinds (round 41 P1 — the host knows
 * them: server_ai::AI_KINDS / SEARCH_KINDS). Anything else the phone has
 * (an OpenRouter preset, a future one) goes as OpenAI-compatible ("custom").
 */
export const SERVER_AI_KINDS = ['openai', 'anthropic', 'groq', 'gemini', 'custom', 'vexyline'];
export const SERVER_SEARCH_KINDS = ['searxng', 'brave', 'tavily', 'duckduckgo', 'bing'];
export const serverKind = (k) => (SERVER_AI_KINDS.includes(k) || SERVER_SEARCH_KINDS.includes(k) || k === 'runner' ? k : 'custom');
export const slugOf = (name, fallback = 'provider') => String(name || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || fallback;
/** A server provider as the app's screens show a connection (pure). */
export const asConnection = (p) => ({
  id: p.id, kind: p.kind, label: p.name, baseUrl: p.baseUrl || getPreset(p.kind)?.baseUrl || null, model: (p.models || [])[0] || '', models: p.models || [],
  hasKey: !!p.secret, secret: p.secret || null, ...(p.extra || {}), capabilities: p.extra?.contextWindow ? { contextWindow: p.extra.contextWindow } : {},
});

/** One of your connections → the server provider it becomes (no key in it — pure). */
export function fromConnection(c) {
  const preset = getPreset(c.kind) || {};
  const name = c.label || preset.label || c.kind;
  const extra = {};
  for (const k of ['embedModel', 'ttsModel', 'sttModel', 'imageModel']) if (c[k]) extra[k] = c[k];
  if (c.capabilities?.contextWindow) extra.contextWindow = c.capabilities.contextWindow;
  return {
    id: slugOf(name),
    name,
    kind: serverKind(c.kind),
    baseUrl: c.baseUrl || preset.baseUrl || null,
    secret: cleanKeyName(`${name}_KEY`),
    models: [c.model, ...(c.models || [])].filter(Boolean).slice(0, 10),
    ...(Object.keys(extra).length ? { extra } : {}),
  };
}

/** One of your MCP servers → the server's (pure). */
export function fromMcp(m) {
  const name = m.name || 'MCP';
  return {
    id: String(name).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'mcp',
    name, url: m.url,
    secret: m.hasToken ? cleanKeyName(`${name}_TOKEN`) : null,
    tools: Array.isArray(m.tools) && m.tools.length ? m.tools.map(t => t.name || t).filter(Boolean) : null,
  };
}

/**
 * Each provider brought from the phone is its OWN entry (round 50): two of yours
 * named alike (two "OpenAI"s with other models) replaced each other — and their
 * keys. Its id and key name carry a short mark of the phone's connection (the same
 * one brought again updates itself); a name already taken gets a number. Pure — tested.
 */
export function withOwnId(p, c, existing = []) {
  const mark = shortMark(c?.id || p.name);
  const id = `${p.id}-${mark}`.slice(0, 48);
  const taken = new Set((existing || []).filter(x => x.id !== id).map(x => x.name));
  let name = p.name;
  for (let n = 2; taken.has(name) && n < 50; n += 1) name = `${p.name} (${n})`;
  return { ...p, id, name, secret: p.secret ? cleanKeyName(`${p.secret.replace(/_KEY$/, '')}_${mark}_KEY`) : p.secret };
}
function shortMark(v) {
  let h = 2166136261;
  for (const ch of String(v || '')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36).slice(0, 4);
}

/** Your provider into the server: its key sealed to the host, then the provider. */
export async function bringConnection(server, c, existing = null) {
  const p = withOwnId(fromConnection(c), c, existing || await listProviders(server).catch(() => []));
  const key = c.hasKey ? await loadKey(c.id) : null;
  if (key) await putKey(server.instanceId, p.secret, key, server.id, [p.baseUrl || defaultBase(p.kind)]);
  else p.secret = null;
  if (SERVER_SEARCH_KINDS.includes(p.kind)) delete p.models;   // a search engine has no models
  return putProvider(server, p);
}

/** Your MCP server into the server: its token sealed to the host. */
export async function bringMcp(server, m) {
  const x = fromMcp(m);
  const token = m.hasToken ? await loadKey(`mcp_${m.id}`) : null;
  if (token) await putKey(server.instanceId, x.secret, token, server.id, [x.url]);
  else x.secret = null;
  return putMcp(server, x);
}

/** One of your secrets (Settings → Passwords and secrets) into the server, sealed, for these addresses. */
export async function bringSecret(server, name, forUrls) {
  const v = await readSecret(name);
  if (!v) throw new Error(tx('errors.secretEmpty', 'That secret is empty on this phone.'));
  return putKey(server.instanceId, name, v, server.id, forUrls);
}

/** A provider with its key typed here: the key saved (sealed) for the provider's address, then the provider. */
export async function putProviderWithKey(server, p, key) {
  if (key && p.secret) await putKey(server.instanceId, p.secret, key, server.id, [p.baseUrl || defaultBase(p.kind)]);
  return putProvider(server, p);
}

/** An MCP server with its token typed here. */
export async function putMcpWithToken(server, m, token) {
  if (token && m.secret) await putKey(server.instanceId, m.secret, token, server.id, [m.url]);
  return putMcp(server, m);
}
