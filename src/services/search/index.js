/**
 * Two resources, kept apart on purpose:
 *
 *   web search   the engine the user assigned to "Web search" (Brave,
 *                Tavily, SearXNG). Not configured → there is no web search,
 *                and the model is told so. A failing engine is reported as a
 *                failure, never silently replaced.
 *   Wikipedia    always available, no key: search, and read a full article.
 *                Offered as its own tools, so "search Wikipedia for …" means
 *                exactly that, and encyclopedic questions work with no setup.
 */
import { ENGINES } from './engines';
import { connectionsForRole } from '../llm/registry';
import { loadKey } from '../llm/secrets';

export { readPage, htmlToText } from './readPage';
export { ENGINES, wikipediaArticle } from './engines';

/** The assigned web engine connection, or null. */
function appGetStateSafe() { try { return require('../appState').appGetState(); } catch { return null; } }   // eslint-disable-line global-require

export function webEngine() {
  return routedEngines()[0] || null;
}

/** Round 133: the app's web engines in Routing's order (its fallbacks too). */
export function routedEngines() {
  return connectionsForRole('search').filter(c => c && c.id !== 'local' && ENGINES[c.kind] && c.kind !== 'wikipedia');
}

export const searchEngineLabel = () => {
  const c = webEngine();
  return c ? (c.label || ENGINES[c.kind].label) : null;
};

/** Every web engine set up on this phone (round 56). */
export function webEngines() {
  const all = (appGetStateSafe()?.connections?.connections || []).filter(c => c && c.id !== 'local' && ENGINES[c.kind] && c.kind !== 'wikipedia');
  return all;
}
const engineName = (c) => c.label || ENGINES[c.kind]?.label || c.kind;

/**
 * The engines an assistant may use, in its order (round 56): its allowed list (first = preferred),
 * else the routed engine first and every other after it. Pure over the lists — tested.
 */
export function enginesFor(allowed = [], all = webEngines(), routed = routedEngines()) {
  if (Array.isArray(allowed) && allowed.length) return allowed.map(id => all.find(c => c.id === id)).filter(Boolean);
  const first = (Array.isArray(routed) ? routed : [routed]).filter(Boolean);
  return [...first, ...all.filter(c => !first.some(x => x.id === c.id))];
}

/** An engine named by a model ("NL01", an id): among the allowed. Pure — tested. */
export function engineNamed(q, list) {
  const w = String(q || '').trim().toLowerCase();
  if (!w) return null;
  return list.find(c => c.id.toLowerCase() === w) || list.find(c => engineName(c).toLowerCase() === w)
    || list.find(c => engineName(c).toLowerCase().includes(w)) || null;
}

/**
 * Search with the assistant's engines (round 56): the one asked for (if allowed), else its order —
 * each next one when the one before fails or does not answer. → { engine, results, tried }
 */
export async function searchWebWith(query, { allowed = [], engine = null, count, lang, signal } = {}) {
  const list = enginesFor(allowed);
  if (!list.length) return searchWeb(query, { count, lang, signal });
  const asked = engine ? engineNamed(engine, list) : null;
  if (engine && !asked) {
    throw Object.assign(new Error('engine_not_allowed'), { detail: `No search engine "${engine}" you may use. Yours: ${list.map(engineName).join(', ')}.` });
  }
  const order = asked ? [asked, ...list.filter(c => c !== asked)] : list;
  const tried = [];
  for (const c of order) {
    try {
      const key = c.hasKey ? await loadKey(c.id) : null;
      const results = await withTimeout(ENGINES[c.kind].search({ query, count, key, baseUrl: c.baseUrl, lang, signal }), 20000);
      return { engine: engineName(c), results, tried };
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      tried.push(`${engineName(c)}: ${e?.status ? `HTTP ${e.status}` : (e?.detail || e?.message || 'failed')}`);
    }
  }
  throw Object.assign(new Error('web_search_failed'), { detail: `Every search engine failed — ${tried.join('; ')}.` });
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('no answer in time'), { detail: `no answer in ${ms / 1000} s` })), ms))]);

/** → { engine, results }. Throws when no engine is set up or it fails. */
export async function searchWeb(query, { count, lang, signal } = {}) {
  const engine = webEngine();
  if (!engine) {
    throw Object.assign(new Error('no_web_engine'), {
      detail: 'No web search engine is set up (Settings → Providers and machines → Web search).',
    });
  }
  const key = engine.hasKey ? await loadKey(engine.id) : null;
  try {
    const results = await ENGINES[engine.kind].search({ query, count, key, baseUrl: engine.baseUrl, lang, signal });
    return { engine: engine.label || ENGINES[engine.kind].label, results };
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    const why = e?.status ? `HTTP ${e.status}${e.detail ? `: ${e.detail}` : ''}` : (e?.detail || e?.message);
    throw Object.assign(new Error('web_search_failed'), { detail: `${engine.label || engine.kind} failed (${why}).` });
  }
}

export function searchWikipedia(query, { count = 5, lang = 'en', signal } = {}) {
  return ENGINES.wikipedia.search({ query, count, lang, signal });
}
