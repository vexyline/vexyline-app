import { t as tx } from '../../i18n';
/**
 * The registry answers one question: "who handles this role right now?"
 *
 * Call sites ask for a ROLE ('chat', 'translate', 'intent', 'embed'), never
 * for a provider. The user assigns a connection to a role in Settings (or an
 * assistant picks its own), and every caller follows with no branches
 * anywhere else in the app.
 *
 * FALLBACK. For generation roles the chain is: the chosen connection, then
 * the on-device model. A hosted failure does not take the turn down when the
 * device can answer. Every connection that failed before the one that
 * answered is reported as an ATTEMPT, so the snapshot can show the user that
 * their provider refused and the device answered instead. A fallback that
 * leaves no trace is indistinguishable from the provider working.
 *
 * NO SIMULATED TAIL. A fake reply after every real engine failed hides the
 * failure behind plausible text. When nothing answers, withRole throws the
 * FIRST real error (the chosen provider's, not "no local model"), with
 * `err.attempts` attached.
 *
 * 'embed' never falls back: vectors from another model would be tagged
 * differently and split the index. rag/embed.js resolves its provider itself.
 *
 * Keys are read from secure storage at resolve time and never cached in
 * redux. Providers are cached per (connection id, model, key presence) and
 * invalidated when the connection is edited.
 */
import { createOpenAICompatible } from './providers/openaiCompatible';
import { createAnthropic } from './providers/anthropic';
import { createExecuTorch } from './providers/executorch';
import { createGguf } from './providers/gguf';
import { isGgufActive, ggufIdOf, ensureGguf, ggufLoaded } from '../gguf/store';
import { can, IS_DESKTOP } from '../../platform/capabilities';
import { loadKey } from './secrets';
import { getPreset, isSearchKind, isRunnerKind, isTaskOnlyModel } from './types';
import { ENGINES } from '../search/engines';
import { runnerInfo } from '../runner/client';
import { errorSummary } from './errors';

export const LOCAL_CONNECTION = {
  id: 'local',
  kind: 'local',
  label: 'On this device',
  model: null,
  builtIn: true,
  hasKey: false,
};

const withPreset = (c) => {
  const p = getPreset(c.kind) || {};
  return {
    ...c,
    baseUrl: c.baseUrl || p.baseUrl || '',
    presetCapabilities: p.capabilities || {},
    wire: p.wire || {},
  };
};

/** A command runner as a "provider": its test asks the machine who it is. */
const runnerProvider = (c) => ({
  id: c.id, kind: c.kind,
  async test({ signal } = {}) {
    const info = await runnerInfo({ baseUrl: c.baseUrl, token: c.apiKey, signal });
    return { ok: true, model: `${info.user}@${info.host}`, sample: `${info.platform} · ${info.cwd}${info.readonly ? ' · read-only' : ''}` };
  },
});

const BUILDERS = {
  runner: runnerProvider,
  // Round 117: the device's model is a GGUF one (llama.cpp) when that is the one chosen.
  local: (c) => (isGgufActive(c.model) ? createGguf({ id: 'local', ggufId: ggufIdOf(c.model), desktop: IS_DESKTOP }) : createExecuTorch(c)),
  anthropic: (c) => createAnthropic(withPreset(c)),
  openai: (c) => createOpenAICompatible(withPreset(c)),
  groq: (c) => createOpenAICompatible(withPreset(c)),
  vexyline: (c) => createOpenAICompatible(withPreset(c)),
  gemini: (c) => createOpenAICompatible(withPreset(c)),
  custom: (c) => createOpenAICompatible(withPreset(c)),
  server: (c) => createOpenAICompatible(withPreset({ ...c, kind: 'custom' })),
  // Search engines: not models. Only test() is meaningful here.
  brave: (c) => searchProvider(c),
  tavily: (c) => searchProvider(c),
  searxng: (c) => searchProvider(c),
};

function searchProvider(c) {
  return {
    id: c.id,
    kind: c.kind,
    purpose: 'search',
    capabilities: () => ({ supportsTools: false }),
    async generate() { throw new Error('search_engine_is_not_a_model'); },
    /** A real search, so "it works" means the engine answered with results. */
    async test({ signal } = {}) {
      try {
        const results = await ENGINES[c.kind].search({
          query: 'tide tables Valparaíso', count: 3, key: c.apiKey, baseUrl: c.baseUrl, signal,
        });
        if (!results.length) {
          throw Object.assign(new Error('no_results'), {
            detail: 'The engine answered but returned no results. Check the key or the instance.',
          });
        }
        return {
          ok: true,
          model: `${results.length} result${results.length === 1 ? '' : 's'}`,
          sample: results[0].title || results[0].url,
        };
      } catch (e) {
        // SearXNG's JSON output is off by default: say so instead of "invalid JSON".
        if (c.kind === 'searxng' && /invalid JSON|Unexpected/i.test(e?.detail || e?.message || '')) {
          throw Object.assign(new Error('searxng_no_json'), {
            detail: 'This instance did not return JSON. Enable the json format on the instance (search.formats), or use another one.',
          });
        }
        throw e;
      }
    },
  };
}

/** LLM connections only: search engines never answer, and never appear in a model chain. */
// A chat model: not a search engine, machine, or a provider set up with only an
// image / speech model (those serve their own task — types.taskModel).
export const isModelConnection = (c) => !!c && !isSearchKind(c.kind) && !isRunnerKind(c.kind) && !isTaskOnlyModel(c.model);

/** A fresh provider, never cached. For the connection editor's draft. */
export function buildProvider(connection, apiKey) {
  const build = BUILDERS[connection.kind];
  if (!build) throw new Error(`unknown_provider_${connection.kind}`);
  return build({ ...connection, apiKey });
}

const cache = new Map();

export function getProvider(connection, apiKey) {
  // The key's own tail is part of it (round 82): a renewed key made a new client — the cached one
  // went on sending the old, revoked key ("That key is not valid"), e.g. on a second Cloud model.
  const k = `${connection.id}:${connection.model || ''}:${apiKey ? `k${String(apiKey).slice(-8)}` : 'n'}`;
  if (!cache.has(k)) cache.set(k, buildProvider(connection, apiKey));
  return cache.get(k);
}

/** Call after editing or deleting a connection, or the old client lives on. */
export function invalidateProvider(id) {
  [...cache.keys()].filter(k => k.startsWith(`${id}:`)).forEach(k => cache.delete(k));
}

/** The device's own model right now (ExecuTorch's id, or 'gguf:<id>'). */
const deviceModel = () => getState().ui?.activeLLMModel || null;
/** Can this device answer itself? Phones (ExecuTorch, GGUF); the desktop app with a GGUF model chosen. */
export const deviceAnswers = (active = deviceModel()) => can('localModels') || (can('ggufModels') && isGgufActive(active));

export async function resolveProvider(connection) {
  // The device's connection is keyed on its model (round 117): switching ExecuTorch ↔ GGUF makes a new one.
  if (!connection || connection.id === 'local') return getProvider({ ...LOCAL_CONNECTION, model: deviceModel() }, null);
  const apiKey = connection.hasKey ? await loadKey(connection.id) : null;
  return getProvider(connection, apiKey);
}

/**
 * The store is injected rather than imported so services/ stays free of a
 * redux dependency. RootNavigator calls configureRegistry(store) once at boot.
 */
let getState = () => ({ connections: { connections: [], roles: {} } });
let dispatch = () => {};
export function configureRegistry(store) {
  getState = () => store.getState();
  dispatch = store.dispatch || (() => {});
}

/**
 * An assistant may name a specific ON-DEVICE model. Only one is loaded at a
 * time, so this switches the app's active model and waits for the engine to
 * load it. The switch is app-wide on purpose (the engine can't hold two), and
 * visible: the Models page shows the new one as in use.
 */
export async function ensureLocalModel(modelId, { onActivity, signal, timeoutMs = 180000 } = {}) {
  if (!modelId) return;
  // Round 117: a GGUF model — chosen app-wide like any device model, then loaded (llama.cpp).
  if (isGgufActive(modelId)) {
    if (deviceModel() !== modelId) dispatch({ type: 'ui/setActiveLLMModel', payload: modelId });
    // Round 132: said only when it really loads ("each time I write … it does Loading the on-device model")
    // — a model already in memory answers at once.
    if (!ggufLoaded(ggufIdOf(modelId))) onActivity?.(tx('steps.loadingTheOnDeviceModel', 'Loading the on-device model…'));
    await ensureGguf(ggufIdOf(modelId));
    return;
  }
  // Lazy: executorchService/modelManager pull in native modules.
  const et = await import('../executorchService');
  const { default: modelManager } = await import('../models/modelManager');
  if (et.llmModelId?.() === modelId && et.isLLMAvailable?.()) return;
  const snap = modelManager.snapshot?.(modelId);
  if (snap && snap.status !== 'ready') {
    throw Object.assign(new Error('local_model_not_downloaded'), {
      detail: 'That on-device model is not downloaded. Download it in Settings → Models on this device.',
    });
  }
  onActivity?.(tx('steps.loadingTheOnDeviceModel', 'Loading the on-device model…'));
  // uiSlice action by type: services/ stays free of slice imports.
  dispatch({ type: 'ui/setActiveLLMModel', payload: modelId });
  const started = Date.now();
  while (!(et.llmModelId?.() === modelId && et.isLLMAvailable?.())) {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    if (Date.now() - started > timeoutMs) throw new Error('local_model_load_timeout');
    await new Promise(r => setTimeout(r, 300));
  }
}

export function connectionsList() {
  const slice = getState().connections || {};
  return [LOCAL_CONNECTION, ...(slice.connections || [])];
}

export function connectionById(id) {
  return connectionsList().find(c => c.id === id) || null;
}

/** The jobs an assistant can route its own way (rounds 132–133). Chat is its models and web search its
 *  engines — both its own already; the Library's embeddings are the app's (one index for all). */
export const ASSISTANT_ROLES = ['vision', 'translate', 'image', 'tts', 'stt', 'intent'];

/** A stored order: one id (rounds ≤ 132) or a list (round 133). Pure. */
export const stepIds = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(x => typeof x === 'string' && x);

/** The app's order for a job (Settings → Routing): its first, then its fallbacks. */
export function appRoleIds(role) {
  const slice = getState().connections || {};
  return [...new Set([...stepIds(slice.roles?.[role]), ...stepIds(slice.fallbacks?.[role])])];
}

/**
 * Who does this job, in order (round 133 — "if routing is more enhanced … we could have fallback for
 * any routing"): the assistant's own order when it has one (`assistant.roles[role]`), else the app's
 * (Settings → Routing). Connections that no longer exist are left out; none at all → this device.
 */
export function connectionsForRole(role, assistant = null) {
  const own = ASSISTANT_ROLES.includes(role) ? stepIds(assistant?.roles?.[role]).map(connectionById).filter(Boolean) : [];
  const list = own.length ? own : appRoleIds(role).map(connectionById).filter(Boolean);
  return list.length ? list : [LOCAL_CONNECTION];
}

/** The first of them (round 132's single choice). */
export function connectionForRole(role, assistant = null) {
  return connectionsForRole(role, assistant)[0];
}

/** Try `fn(connection)` on each in order until one gives an answer (round 133); the last error when none
 *  does. An AbortError (the person pressed stop) ends it at once. */
export async function eachForRole(list, fn) {
  let last = null;
  for (const c of list) {
    try { return await fn(c); } catch (e) {
      if (e?.name === 'AbortError') throw e;
      last = e;
    }
  }
  throw last || new Error('no_connection');
}

export const connectionLabel = (c) => (c ? (c.label || getPreset(c.kind)?.label || c.kind) : null);

/**
 * Ordered candidates. `connectionId` (an assistant's own choice) wins over the
 * role's assignment; a connectionId that no longer exists falls back to the
 * role rather than failing.
 *
 * `extra` appends more connections after the usual chain:
 *   'hosted'   every provider the user added, in the order they were added.
 *              For work where ANY real model beats none: designing an
 *              assistant, taking notes. Without it, a user with one provider
 *              that wasn't assigned to "Assistant replies" got a keyword-only
 *              design — the chain was just [device], and the device had no
 *              model loaded.
 *   [ids]      specific connections, e.g. the assistant's own for notes.
 */
export function chainFor(role, connectionId = null, extra = null, assistant = null) {
  const pickedOne = connectionId && connectionById(connectionId);
  // Round 133: the job's whole order (an assistant's own, else the app's), then the device.
  const order = pickedOne ? [pickedOne] : connectionsForRole(role, assistant);
  const picked = order[0];
  if (role === 'embed') return [picked];
  // The web has no on-device models (round 73: a failed Cloud reply was labelled "answered by this
  // device" with an empty answer): there the chain is the connections themselves. The desktop app
  // (round 117) answers itself once a GGUF model is chosen.
  const chain = [...order];
  if (deviceAnswers() && !chain.some(c => c.id === 'local')) chain.push(LOCAL_CONNECTION);
  const more = extra === 'hosted'
    ? connectionsList().filter(c => c.id !== 'local' && isModelConnection(c))
    : (Array.isArray(extra) ? extra.map(connectionById).filter(Boolean) : []);
  for (const c of more) if (!chain.some(x => x.id === c.id)) chain.push(c);
  return chain;
}

export const chainForRole = (role) => chainFor(role, null);

/**
 * Run `fn(provider, connection, attempts)` against the chain, falling through
 * on failure. `attempts` lists connections that failed or were unavailable
 * before this one — pass it into the snapshot.
 *
 * An AbortError is the user pressing stop and must never re-run the turn on
 * another provider.
 */
/**
 * An assistant's own FALLBACK TIERS: [{ connectionId, model?, localModelId? }]
 * in order. #1 answers; if it fails, #2 is tried, and so on — each with its
 * own model. Exactly the tiers the user listed: no hidden extra connection is
 * added (an empty list means "same as the app" and uses the role chain).
 * Tiers whose connection was deleted are skipped.
 */
function tierChain(tiers) {
  return tiers.map((tr) => {
    const base = tr.connectionId === 'local' ? LOCAL_CONNECTION : connectionById(tr.connectionId);
    if (!base || !isModelConnection(base)) return null;
    return { connection: tr.model && base.id !== 'local' ? { ...base, model: tr.model, pinnedModel: true } : base, localModelId: tr.localModelId || null };
  }).filter(Boolean);
}

export async function withRole(role, fn, {
  connectionId = null, extra = null, model = null, localModelId = null, tiers = null, onActivity, signal, assistant = null,
} = {}) {
  const fromTiers = Array.isArray(tiers) && tiers.length ? tierChain(tiers) : null;
  const chain = fromTiers ? fromTiers.map(e => e.connection) : chainFor(role, connectionId, extra, assistant);
  const localFor = (i, c) => (fromTiers ? fromTiers[i]?.localModelId : (c.id === 'local' ? localModelId : null));
  const pickedId = fromTiers ? null : chain[0]?.id;
  const attempts = [];
  // A connection that TRIED and failed explains more than one that wasn't
  // available: "the key was rejected" beats "no model loaded on this device".
  let firstError = null;
  let unavailable = null;

  for (let i = 0; i < chain.length; i++) {
    const base = chain[i];
    // The assistant's own model choice applies to its own connection only;
    // a fallback connection keeps its configured model. (Tiers carry theirs.)
    // A job's own model on a connection (round 77: Vexyline Cloud translates and detects intent with
    // its FREE model — `translateModel`, `intentModel` — while chat uses the one chosen).
    const roleModel = !model && !base.pinnedModel && base.id !== 'local' ? base[`${role}Model`] : null;
    const connection = model && base.id === pickedId && base.id !== 'local' ? { ...base, model } : roleModel ? { ...base, model: roleModel } : base;
    let provider;
    try {
      const wantLocal = connection.id === 'local' ? localFor(i, connection) : null;
      if (wantLocal) await ensureLocalModel(wantLocal, { onActivity, signal });
      provider = await resolveProvider(connection);
    } catch (e) {
      attempts.push({ connectionId: connection.id, kind: connection.kind, error: errorSummary(e) });
      firstError = firstError || e;
      continue;
    }
    if (provider.available && provider.available() === false) {
      attempts.push({ connectionId: connection.id, kind: connection.kind, error: 'not loaded' });
      unavailable = unavailable || Object.assign(new Error('local_model_unavailable'), { connectionId: connection.id });
      continue;
    }
    try {
      return await fn(provider, connection, attempts.slice());
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      // A light model handed the turn to a stronger one (services/llm/routing):
      // not a failure — the next in the chain answers.
      if (e?.escalate && i < chain.length - 1) {
        attempts.push({ connectionId: connection.id, kind: connection.kind, model: connection.model || null, error: `handed over${e.detail ? `: ${e.detail}` : ''}`, escalated: true });
        onActivity?.(tx('steps.handingToStronger', 'Handing this to a stronger model'));
        continue;
      }
      console.warn(`[llm] ${connection.id} failed for ${role}:`, e?.status || '', e?.detail || e?.message);
      attempts.push({
        connectionId: connection.id,
        kind: connection.kind,
        model: connection.model || null,
        error: errorSummary(e),
      });
      if (!firstError) { firstError = e; firstError.connectionId = connection.id; }
    }
  }

  const err = firstError || unavailable || new Error(`no_provider_for_${role}`);
  err.attempts = attempts;
  throw err;
}
