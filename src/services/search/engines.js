/**
 * Web search engines. Each returns the same shape, so the tools above never
 * care which one ran:
 *
 *   search({ query, count, key, baseUrl, lang, signal })
 *     → [{ title, url, snippet, content?, published? }]
 *
 * Adding an engine = one entry here + one preset in services/llm/types.js
 * (purpose: 'search'). The user adds it like any provider, with its own key
 * in the keychain, and assigns it to "Web search".
 *
 *   brave      Brave Search API — key required, good general web results
 *   tavily     Tavily — key required, returns page content with results
 *              (fewer page reads needed), built for agents
 *   searxng    a SearXNG instance — no key, self-hosted; JSON output must be
 *              enabled on the instance (search.formats: [html, json])
 *   wikipedia  not a web engine: a separate RESOURCE with its own tools
 *              (wikipedia_search, wikipedia_article), always available, no
 *              key. Kept here because the request code is the same kind.
 *
 * Wikimedia asks API clients to identify themselves; browsers can't set
 * User-Agent, so Api-User-Agent is sent too.
 */
export const WIKI_HEADERS = {
  Accept: 'application/json',
  'Api-User-Agent': 'Vexyline/1.0 (assistant app; contact via app store listing)',
  'User-Agent': 'Vexyline/1.0 (assistant app)',
};
const wikiHost = (lang) => `https://${String(lang || 'en').toLowerCase().replace(/[^a-z-]/g, '').slice(0, 12) || 'en'}.wikipedia.org`;

/** Full plain-text article (capped), resolving redirects. */
export async function wikipediaArticle({ title, lang = 'en', maxChars = 14000, signal }) {
  const host = wikiHost(lang);
  const url = `${host}/w/api.php?action=query&prop=extracts|info&explaintext=1&exsectionformat=wiki`
    + `&redirects=1&inprop=url&titles=${encodeURIComponent(title)}&format=json&origin=*`;
  const j = await requestJSON({ url, headers: WIKI_HEADERS, signal, timeoutMs: 20000 });
  const page = Object.values(j.query?.pages || {})[0];
  if (!page || page.missing !== undefined || !page.extract) return null;
  const text = page.extract;
  return {
    title: page.title,
    url: page.fullurl || `${host}/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    text: text.length > maxChars ? `${text.slice(0, maxChars)}\n\n[… article truncated]` : text,
  };
}
import { requestJSON } from '../llm/transport';

const clean = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

/**
 * SearXNG's results page: each result is an <article class="result"> with an
 * <a href> title and a <p class="content"> snippet. Read defensively — a
 * missing piece drops that result, never the whole search.
 */
export function parseSearxHtml(html) {
  const out = [];
  const blocks = String(html).split(/<article[^>]*class="[^"]*result[^"]*"/i).slice(1);
  for (const b of blocks) {
    const href = /<a[^>]+href="([^"]+)"[^>]*class="[^"]*url_wrapper|<a[^>]+class="[^"]*url_wrapper[^"]*"[^>]+href="([^"]+)"/i.exec(b)
      || /<h3[^>]*>\s*<a[^>]+href="([^"]+)"/i.exec(b)
      || /<a[^>]+href="(https?:[^"]+)"/i.exec(b);
    const url = href && (href[1] || href[2]);
    if (!url || url.startsWith('#')) continue;
    const title = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(b)?.[1] || /<a[^>]*>([\s\S]*?)<\/a>/i.exec(b)?.[1] || url;
    const snippet = /<p[^>]*class="[^"]*content[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(b)?.[1] || '';
    out.push({ title: clean(title), url: clean(url), snippet: clean(snippet), published: null });
  }
  return out;
}

/** Base64url → text (Bing wraps result links as …/ck/a?…&u=a1<base64url>). */
function b64url(x) {
  try {
    const t = String(x).replace(/-/g, '+').replace(/_/g, '/');
    // eslint-disable-next-line no-undef
    return typeof atob === 'function' ? decodeURIComponent(escape(atob(t + '='.repeat((4 - (t.length % 4)) % 4)))) : '';
  } catch { return ''; }
}

/** A result link's real address: DuckDuckGo's /l/?uddg=… and Bing's /ck/a?…u=a1… unwrapped. Pure — tested. */
export function realUrl(href) {
  let h = String(href || '').replace(/&amp;/g, '&');
  if (h.startsWith('//')) h = `https:${h}`;
  const ddg = /[?&]uddg=([^&]+)/.exec(h);
  if (ddg) { try { return decodeURIComponent(ddg[1]); } catch { return h; } }
  const bing = /bing\.com\/ck\/a\?[^#]*[?&]u=a1([^&]+)/.exec(h);
  if (bing) { const u = b64url(bing[1]); if (/^https?:\/\//.test(u)) return u; }
  return h;
}

/** DuckDuckGo's server-rendered results page (html.duckduckgo.com). Pure — tested. */
export function parseDuckHtml(html) {
  const out = [];
  const blocks = String(html).split(/<div[^>]+class="[^"]*\bresult\b[^"]*"/i).slice(1);
  for (const b of blocks) {
    if (/result--ad\b/.test(b.slice(0, 200))) continue;
    const a = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(b)
      || /<a[^>]+href="([^"]+)"[^>]+class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/i.exec(b);
    if (!a) continue;
    const url = realUrl(a[1]);
    if (!/^https?:\/\//.test(url) || /duckduckgo\.com\/y\.js/.test(url)) continue;
    const snippet = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|td)>/i.exec(b)?.[1] || '';
    out.push({ title: clean(a[2]), url, snippet: clean(snippet), published: null });
  }
  return out;
}

/** Bing's results page: <li class="b_algo"> with <h2><a href> and a caption. Pure — tested. */
export function parseBingHtml(html) {
  const out = [];
  const blocks = String(html).split(/<li[^>]+class="[^"]*\bb_algo\b[^"]*"/i).slice(1);
  for (const b0 of blocks) {
    const b = b0.split(/<\/li>/i)[0];
    const a = /<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(b);
    if (!a) continue;
    const url = realUrl(a[1]);
    if (!/^https?:\/\//.test(url)) continue;
    const snippet = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(b)?.[1] || /class="[^"]*b_caption[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(b)?.[1] || '';
    out.push({ title: clean(a[2]), url, snippet: clean(snippet).replace(/^\S+ \d{1,2}, \d{4} · /, ''), published: null });
  }
  return out;
}

/**
 * Results that actually mention what was asked come first (round 57: Bing
 * answered "Vexyline" with WhatsApp pages — it had "corrected" the word).
 * Results with none of the query's words go last; the order is kept otherwise. Pure — tested.
 */
export function rerank(query, results) {
  const words = String(query || '').toLowerCase().replace(/["'+]/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
  if (!words.length) return results;
  const hits = (r) => { const t = `${r.title} ${r.url} ${r.snippet}`.toLowerCase(); return words.filter(w => t.includes(w)).length; };
  return results.map((r, i) => ({ r, i, n: hits(r) })).sort((a, b) => (b.n > 0) - (a.n > 0) || b.n - a.n || a.i - b.i).map(x => x.r);
}

/** A short query an engine might "correct" is searched as written (quoted). Pure — tested. */
export const exactShort = (q) => {
  const t = String(q || '').trim();
  return t && !/["+]/.test(t) && t.split(/\s+/).length <= 2 && !/\s(or|and)\s/i.test(t) ? `"${t}"` : t;
};

async function fetchPage(url, { lang, signal, timeoutMs = 20000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  signal?.addEventListener?.('abort', () => ctl.abort());
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36', Accept: 'text/html', 'Accept-Language': lang ? `${lang},en;q=0.8` : 'en' }, signal: ctl.signal });
    if (!res.ok) throw Object.assign(new Error(`search_http_${res.status}`), { status: res.status, detail: `The search page answered HTTP ${res.status}${res.status === 202 || res.status === 403 || res.status === 429 ? ' (it is limiting automated searches — try again in a minute, or use another engine)' : ''}.` });
    return await res.text();
  } finally { clearTimeout(timer); }
}

export const ENGINES = {
  duckduckgo: {
    label: 'DuckDuckGo',
    needsKey: false,
    /** The no-JavaScript results page (round 57): readable without a browser, no key. */
    async search({ query, count = 8, lang, signal }) {
      const kl = lang ? `&kl=${encodeURIComponent(lang === 'en' ? 'us-en' : `${lang}-${lang}`)}` : '';
      const html = await fetchPage(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}${kl}`, { lang, signal });
      const out = parseDuckHtml(html);
      if (!out.length && /anomaly|captcha/i.test(html)) throw Object.assign(new Error('search_blocked'), { detail: 'DuckDuckGo asked for a check (too many searches) — try again shortly.' });
      return rerank(query, out).slice(0, count);
    },
  },

  bing: {
    label: 'Bing',
    needsKey: false,
    /** Bing's results page; a short query as written (quoted), results that mention it first. */
    async search({ query, count = 8, lang, signal }) {
      const setlang = lang ? `&setlang=${encodeURIComponent(lang)}` : '';
      const html = await fetchPage(`https://www.bing.com/search?q=${encodeURIComponent(exactShort(query))}${setlang}&count=20`, { lang, signal });
      return rerank(query, parseBingHtml(html)).slice(0, count);
    },
  },

  brave: {
    label: 'Brave Search',
    needsKey: true,
    async search({ query, count = 8, key, signal }) {
      const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}&text_decorations=false`;
      const j = await requestJSON({
        url, headers: { Accept: 'application/json', 'X-Subscription-Token': key || '' }, signal, timeoutMs: 15000,
      });
      return (j.web?.results || []).map(r => ({
        title: clean(r.title), url: r.url, snippet: clean(r.description), published: r.age || r.page_age || null,
      }));
    },
  },

  tavily: {
    label: 'Tavily',
    needsKey: true,
    async search({ query, count = 6, key, signal }) {
      const j = await requestJSON({
        url: 'https://api.tavily.com/search',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key || ''}` },
        body: { query, max_results: count, search_depth: 'advanced', include_answer: false },
        signal,
        timeoutMs: 25000,
      });
      return (j.results || []).map(r => ({
        title: clean(r.title), url: r.url, snippet: clean(r.content).slice(0, 400),
        content: r.raw_content || r.content || null, published: r.published_date || null,
      }));
    },
  },

  searxng: {
    label: 'SearXNG',
    needsKey: false,
    /**
     * JSON first (`format=json`), then the ordinary results page.
     * Most public instances ship with the JSON output DISABLED, which is why
     * a test against them failed; their HTML is stable enough to read, so an
     * instance works either way and only a real network or block error is
     * reported.
     */
    async search({ query, count = 8, baseUrl, key, lang, signal }) {
      const root = String(baseUrl || '').replace(/\/+$/, '');
      if (!root) throw Object.assign(new Error('searxng_no_url'), { detail: 'Set the instance address.' });
      const q = encodeURIComponent(query);
      const headers = {
        // A plain API user-agent is rejected by several instances.
        'User-Agent': 'Mozilla/5.0 (Android; Mobile) Vexyline/1.0',
        'Accept-Language': lang ? `${lang},en;q=0.8` : 'en',
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      };
      const langParam = lang ? `&language=${lang}` : '';

      try {
        const j = await requestJSON({
          url: `${root}/search?q=${q}&format=json${langParam}`,
          headers: { ...headers, Accept: 'application/json' },
          signal,
          timeoutMs: 20000,
        });
        const out = (j.results || []).slice(0, count).map(r => ({
          title: clean(r.title), url: r.url, snippet: clean(r.content), published: r.publishedDate || null,
        }));
        if (out.length) return out;
        // Round 126: JSON that answered with nothing is not "unreadable" — the results page would say
        // the same. Engines behind it that did not answer (a CAPTCHA, "too many requests"): a failure,
        // so the next engine is tried; none: the query found nothing.
        const busy = searxUnresponsive(j);
        if (busy.length) {
          throw Object.assign(new Error('searxng_engines_busy'), {
            detail: `No results — the engines behind it did not answer (${busy.slice(0, 4).join(', ')}). Try again in a minute, with other words, or another engine.`,
          });
        }
        if (j && Array.isArray(j.results)) return [];
      } catch (e) {
        if (e?.name === 'AbortError' || e?.message === 'searxng_engines_busy') throw e;
        // 403 / HTML / "invalid JSON": fall through to the results page.
      }

      // The results page, with a timeout (a bare fetch could hang forever).
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 20000);
      signal?.addEventListener?.('abort', () => ctl.abort());
      let netError = null;
      const res = await fetch(`${root}/search?q=${q}${langParam}`, {
        headers: { ...headers, Accept: 'text/html' },
        signal: ctl.signal,
      }).catch((e) => { netError = e; return null; }).finally(() => clearTimeout(timer));
      if (!res) {
        if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        // Say what most likely went wrong instead of a bare "unreachable".
        const http = /^http:\/\//i.test(root);
        throw Object.assign(new Error('searxng_unreachable'), {
          detail: ctl.signal.aborted ? 'The instance did not answer within 20 seconds.'
            : http ? 'Could not reach the instance. For an http:// address the phone and the instance must be on the same network; a build from before this version also blocked plain http.'
              : `Could not reach the instance (${netError?.message || 'network error'}).`,
        });
      }
      if (!res.ok) {
        // 429/403 from a public instance is almost always its bot limiter.
        const limiter = res.status === 429 || res.status === 403;
        throw Object.assign(new Error(`searxng_http_${res.status}`), {
          status: res.status,
          detail: limiter
            ? `The instance refused the app (HTTP ${res.status}) — public instances usually block apps with their bot protection. Use your own instance (with "json" in search.formats) or one that allows API use.`
            : `The instance answered HTTP ${res.status}.`,
        });
      }
      const html = await res.text();
      const out = parseSearxHtml(html).slice(0, count);
      if (!out.length) {
        throw Object.assign(new Error('searxng_no_results'), {
          detail: 'The instance answered but no results could be read from it. Enable the json format on it, or try another.',
        });
      }
      return out;
    },
  },

  wikipedia: {
    label: 'Wikipedia',
    needsKey: false,
    async search({ query, count = 5, lang = 'en', signal }) {
      const host = wikiHost(lang);
      const url = `${host}/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}`
        + `&gsrlimit=${count}&prop=extracts|info&exintro=1&explaintext=1&exlimit=max&inprop=url&format=json&origin=*`;
      const j = await requestJSON({ url, headers: WIKI_HEADERS, signal, timeoutMs: 15000 });
      return Object.values(j.query?.pages || {})
        .sort((a, b) => (a.index || 0) - (b.index || 0))
        .map(p => ({
          title: p.title,
          url: p.fullurl || `${host}/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
          snippet: clean(p.extract).slice(0, 400),
          content: p.extract || null,
        }));
    },
  },
};

/** "engine: why" for each engine a SearXNG answer lists as not answering. Pure — tested (round 126). */
export function searxUnresponsive(j) {
  return (Array.isArray(j?.unresponsive_engines) ? j.unresponsive_engines : [])
    .map(e => Array.isArray(e) ? `${e[0]}${e[1] ? `: ${e[1]}` : ''}` : String(e || ''))
    .filter(Boolean);
}

/** A connection kind that is a web search engine (round 56). */
export const isWebEngineKind = (kind) => !!ENGINES[kind] && kind !== 'wikipedia';
