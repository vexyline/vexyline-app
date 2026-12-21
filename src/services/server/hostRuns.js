/**
 * The HOST's background side, from the phone (round 37):
 *   keys      sealed on the host, used by NAME (secret.*) — values go up once, never come back
 *   assistant how one of your assistants answers on the host (assistant.config.*)
 *   jobs      what the host is doing for you (job.*), live through `job.event`
 *   tasks     a coding task on one of your projects (task.start)
 */
import { connectionOf, onServerEvent } from './instances';
import { sealTo } from './sealTo';
import { t as tx } from '../../i18n';

function conn(instanceId) {
  const c = connectionOf(instanceId);
  if (!c) throw new Error(tx('errors.hostNotLinked', 'That host is not linked on this phone.'));
  return c;
}
const scoped = (serverId) => (serverId ? { server: serverId } : {});

export const listKeys = async (instanceId, serverId = null) => (await conn(instanceId).request('secret.list', scoped(serverId)))?.secrets || [];
// The host's sealing key and your account there, from its hello (round 39 S6).
const sealing = new Map();   // instanceId → { x25519, fingerprint, accountId }
export const setHostSealing = (instanceId, sealKey, accountId) => { if (sealKey?.x25519) sealing.set(instanceId, { ...sealKey, accountId: accountId || null }); };
export const sealingOf = (instanceId) => sealing.get(instanceId) || null;

/**
 * A secret's value as it travels: sealed to the host (only it can open it —
 * services/server/sealTo.js), bound to where it goes and its name. A host
 * too old to have a sealing key gets it plain, over the authenticated link.
 */
/** scheme://host[:port], lowercase — the same as the host's secrets::origin_of. */
export function originOf(url) {
  const u = String(url || '').trim().toLowerCase();
  const [scheme, rest] = u.includes('://') ? [u.split('://')[0], u.split('://').slice(1).join('://')] : ['https', u];
  return `${scheme}://${rest.split(/[/?#]/)[0]}`;
}
/** The addresses a secret is saved for: origins, sorted, unique (as the host seals them in). */
export const originsOf = (urls = []) => [...new Set((urls || []).map(x => String(x || '').trim()).filter(Boolean).map(originOf))].sort().slice(0, 8);
/** Where a provider sends its key when it has no address of its own. */
// The same table as the host's server_ai::base_for (round 41 P1).
const BASES = {
  openai: 'https://api.openai.com/v1', anthropic: 'https://api.anthropic.com/v1', groq: 'https://api.groq.com/openai/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai', brave: 'https://api.search.brave.com', tavily: 'https://api.tavily.com',
};
export const defaultBase = (kind) => BASES[kind] || BASES.openai;

/**
 * `forUrls`: where it may be sent (round 40) — REQUIRED for a server's secret:
 * the host lets its providers, MCP servers and settings use it only there,
 * so nobody can point one at their own address to receive it. The addresses
 * are sealed in with the value (they cannot be swapped on the way).
 */
export function secretPayload(instanceId, name, value, serverId = null, forUrls = []) {
  const k = sealingOf(instanceId);
  const clean = cleanKeyName(name);
  const origins = originsOf(forUrls);
  const scope = serverId ? `srv:${serverId}` : (k?.accountId ? `acct:${k.accountId}` : null);
  const ctx = `secret:${scope}:${clean}${origins.length ? `|for=${origins.join(',')}` : ''}`;
  const base = { name: clean, ...(origins.length ? { for: origins } : {}) };
  if (k?.x25519 && scope) return { ...base, sealed: sealTo(k.x25519, String(value), ctx) };
  return { ...base, value: String(value) };
}

export const putKey = async (instanceId, name, value, serverId = null, forUrls = []) => (await conn(instanceId).request('secret.put', { ...secretPayload(instanceId, name, value, serverId, forUrls), ...scoped(serverId) }))?.secret;
export const deleteKey = async (instanceId, name, serverId = null) => conn(instanceId).request('secret.delete', { name, ...scoped(serverId) });

export const hostConfig = async (instanceId, id) => (await conn(instanceId).request('assistant.config.get', { id }))?.assistant || null;
export const setHostConfig = async (instanceId, cfg) => (await conn(instanceId).request('assistant.config.set', cfg))?.assistant;
export const hostUsage = async (instanceId, days = 30) => (await conn(instanceId).request('assistant.usage', { days }))?.usage || [];

export const listJobs = async (instanceId, { active = false, limit = 30 } = {}) => (await conn(instanceId).request('job.list', { active, limit }))?.jobs || [];
export const cancelHostJob = async (instanceId, job) => (await conn(instanceId).request('job.cancel', { job }))?.job;
export const startHostTask = async (instanceId, { workspace, prompt, assistant, allowShell = false }) =>
  (await conn(instanceId).request('task.start', { workspace, prompt, assistant, allowShell }))?.job;

/** Every `job.event` from any host: fn(instanceId, data). → unsubscribe */
export function onHostJobs(fn) {
  return onServerEvent((instanceId, e) => { if (e?.t === 'job.event') fn(instanceId, e.d || {}); });
}

export const startHostBuild = async (instanceId, workspace, { debug = false } = {}) =>
  (await conn(instanceId).request('build.start', { workspace, debug }))?.job;

// What your plan allows on each host (round 38 C1 / W4) — from its hello.
const limits = new Map();
export const setHostLimits = (instanceId, l) => { if (l) limits.set(instanceId, l); };
export const limitsOf = (instanceId) => limits.get(instanceId) || null;
/** The largest app / game file that syncs to this phone from a host (MB → bytes). */
export const maxSyncBytes = (instanceId) => Math.max(25, Number(limitsOf(instanceId)?.maxAppMb || limitsOf(instanceId)?.maxFileMb || 25)) * 1048576;

/** A key's name, as the host takes it (like an environment variable). */
export const cleanKeyName = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9_]/g, '_').replace(/^[0-9]+/, '').slice(0, 64);
