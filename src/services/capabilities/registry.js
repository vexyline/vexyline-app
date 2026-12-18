/**
 * CAPABILITIES (round 54) — one contract for what assistants AND workflows can ask the app
 * to do, whoever the provider:
 *
 *   invoke(capabilityId, inputs, context) → record
 *
 *   record = {
 *     ok, requestId, capability, at,               // what was asked, when
 *     provider, model,                             // who did it (labels, not keys)
 *     inputs,                                      // normalised, with provenance (reference ids + roles)
 *     outputs: [{ id, type, title, folderId, folderPath }],
 *     review: 'candidate',                         // ALWAYS: a result is never an approval
 *     notGuaranteed: [...],                        // what success does NOT mean
 *     error: { code, message, retry } | null,      // a stable code — never an opaque crash
 *   }
 *
 * A failed call has no outputs and creates nothing. A capability is registered once
 * (id, title, inputs, available(), run()); its run is loaded on first use.
 */
import { generateLocalId } from '../../utils/guestId';

const REGISTRY = new Map();

export function registerCapability(def) {
  if (!def?.id || typeof def.run !== 'function') throw new Error('a capability needs an id and run()');
  REGISTRY.set(def.id, def);
}

export const capabilityOf = (id) => REGISTRY.get(String(id || '').trim().toLowerCase()) || null;

/** What can be invoked here, for an assistant's or a workflow's list. */
export function listCapabilities(ctx = {}) {
  return [...REGISTRY.values()].map(d => ({ id: d.id, title: d.title, inputs: d.inputs || {}, available: safeAvailable(d, ctx) }));
}

function safeAvailable(d, ctx) {
  try { return d.available ? d.available(ctx) : { ok: true }; } catch (e) { return { ok: false, reason: e?.message || 'unavailable' }; }
}

/** A capability's failure with a stable code (CapabilityError.code). */
export class CapabilityError extends Error {
  constructor(code, message, { retry = null, detail = null } = {}) { super(message); this.code = code; this.retry = retry; this.detail = detail; }
}

/** Out-of-memory and similar device failures, told apart from the provider's (round 54). */
export function codeOf(e) {
  if (e instanceof CapabilityError || e?.code && /^[A-Z_]+$/.test(e.code)) return e.code;
  const m = String(e?.message || e || '');
  if (e?.name === 'AbortError') return 'CANCELLED';
  if (/OutOfMemory|out of memory|failed to allocate|image_memory/i.test(m)) return 'DEVICE_OUT_OF_MEMORY';
  if (/network|timed out|timeout|Failed to fetch/i.test(m)) return 'NETWORK';
  if (/40[13]|api key|unauthor/i.test(m)) return 'PROVIDER_AUTH';
  if (/429|rate limit|quota|exhausted/i.test(m)) return 'PROVIDER_BUSY';
  if (/50\d|overloaded/i.test(m)) return 'PROVIDER_UNAVAILABLE';
  return 'PROVIDER_ERROR';
}

const RETRY = {
  DEVICE_OUT_OF_MEMORY: 'Close other apps or restart Vexyline, then try ONE picture with fewer references.',
  NETWORK: 'Check the connection and try again.',
  PROVIDER_AUTH: 'Check the key of the connection used for this in Settings → Routing.',
  PROVIDER_BUSY: 'Wait a minute, or route this to another provider.',
  PROVIDER_UNAVAILABLE: 'The provider is down or overloaded — try again later or route to another one.',
  NO_PROVIDER: 'Route a model for it in Settings → Routing.',
  CANCELLED: null,
};

export async function invoke(id, inputs = {}, ctx = {}) {
  const requestId = generateLocalId().replace(/^local_/, 'req_');
  const at = new Date().toISOString();
  const d = capabilityOf(id);
  const base = { requestId, capability: d?.id || String(id || ''), at, provider: null, model: null, inputs, outputs: [], review: 'candidate', notGuaranteed: d?.notGuaranteed || [] };
  if (!d) return { ...base, ok: false, error: { code: 'UNKNOWN_CAPABILITY', message: `No capability "${id}". Known: ${[...REGISTRY.keys()].join(', ') || 'none'}.`, retry: null } };
  const av = safeAvailable(d, ctx);
  if (!av.ok) return { ...base, ok: false, error: { code: av.code || 'NO_PROVIDER', message: av.reason || 'Not available here.', retry: RETRY[av.code || 'NO_PROVIDER'] } };
  try {
    const r = await d.run(inputs, { ...ctx, requestId });
    return { ...base, ok: true, provider: r.provider || null, model: r.model || null, inputs: r.inputs || inputs, outputs: r.outputs || [], error: null, ...(r.extra ? { extra: r.extra } : {}) };
  } catch (e) {
    if (e?.name === 'AbortError' && ctx.rethrowAbort) throw e;
    const code = codeOf(e);
    return { ...base, ok: false, error: { code, message: String(e?.detail || e?.message || e).slice(0, 400), retry: e?.retry ?? RETRY[code] ?? 'Try again; if it repeats, stop and report it.' } };
  }
}

/** One line for a model or a log: what happened, and what NOT to assume. */
export function recordLine(r) {
  if (!r.ok) return `CAPABILITY_FAILED ${r.capability} [${r.requestId}] ${r.error.code}: ${r.error.message}${r.error.retry ? ` Retry: ${r.error.retry}` : ''} Nothing was created.`;
  return `${r.capability} [${r.requestId}] ok via ${r.model || r.provider || 'provider'} → ${r.outputs.map(o => `${o.id}${o.folderPath ? ` in ${o.folderPath}` : ''}`).join(', ') || 'no output'} · review: candidate (not approved)`;
}

// ── Registered here (their runs load on first use) ─────────────────────────────
registerCapability({
  id: 'image-generation',
  title: 'Image generation',
  inputs: {
    prompt: 'string (required)',
    references: '[id | "id:role" | { id, role }] — role: identity · environment · pose · style',
    size: 'square | landscape | portrait',
    title: 'string', folder: 'Library folder id, name or path',
  },
  notGuaranteed: ['identity consistency', 'reference fidelity', 'quality', 'cropping or detection', 'dataset or training approval', 'provider availability'],
  available: (ctx) => require('../llm/imageGen').imageConnectionReady(ctx?.assistant || null),   // eslint-disable-line global-require
  run: (inputs, ctx) => require('../context/injectors/images').runImageGeneration(inputs, ctx),   // eslint-disable-line global-require
});
