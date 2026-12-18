import { t as tx } from '../../../i18n';
/**
 * Research tools, offered when the provider supports tool calls and the
 * assistant has "Can search the web" on (assistant.webSearch !== false).
 *
 *   wikipedia_search, wikipedia_article   always (no key needed)
 *   web_search                            only when a web engine is assigned
 *   read_page                             always (reads a URL the user or a
 *                                         result gave)
 *
 * The model decides when to use them; the rules below say when that is worth
 * it and which resource fits. services/search.
 */
import { searchWebWith, searchWikipedia, wikipediaArticle, readPage, webEngine, enginesFor } from '../../search';
import { saveMaterial } from '../../../db/material';
import { receiveWebImage } from '../../runner/receive';
import { recordInvestigationFinding } from '../projectContinuation';

// Terse on purpose: these lines are in every prompt that offers the tools.
const rules = (engine) => [
  'Research only when you need facts you are unsure of, figures, dates or current information; iterate until you have enough, then stop.',
  `Wikipedia tools: encyclopedic topics, or when the user mentions Wikipedia (lang for other editions). ${engine ? `web_search (${engine}): current events, prices, products, anything else.` : 'No web search is set up: say so if the question needs the current web.'}`,
  'Cite as [n] after claims, only numbers from results; end with "Sources": n, title, URL.',
].join('\n');

const PAGE = 5000;   // characters per article/page read; more via offset

/** One line of what a text says (its first sentence or two), for the list. */
const gistOf = (text) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 220);

/** Save to the room's material (background; never slows or fails a tool). */
const remember = (turn, item) => {
  if (!turn?.roomId) return;
  saveMaterial({ roomId: turn.roomId, assistantId: turn.assistantId || null, ...item }).catch(() => {});
};

const hostOf = (url) => { try { return String(url).replace(/^https?:\/\//, '').split('/')[0]; } catch { return 'page'; } };

const wikipediaSearch = {
  name: 'wikipedia_search',
  description: 'Search Wikipedia. Returns numbered articles with their opening paragraph. Then use wikipedia_article to read one in full.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'What to look for, e.g. "North Sentinel Island"' },
      lang: { type: 'string', description: 'Wikipedia language code, default "en"' },
    },
    required: ['query'],
  },
  activity: (a) => tx('steps.searchingWikipedia', 'Searching Wikipedia: {{p1}}', { p1: String(a?.query || '').slice(0, 60) }),
  async run(args, turn) {
    const results = await searchWikipedia(String(args.query || ''), { count: 5, lang: args.lang || 'en', signal: turn.signal });
    if (!results.length) return `Wikipedia has no results for "${args.query}". Try other words or the article's exact name.`;
    return results.map((r) => `[${turn.cite(r.url, `${r.title} — Wikipedia`)}] ${r.title}\n${r.url}\n${(r.content || r.snippet || '').slice(0, 700)}`).join('\n\n');
  },
};

const wikipediaRead = {
  name: 'wikipedia_article',
  description: 'Read a Wikipedia article in full by its title (from wikipedia_search).',
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Article title, e.g. "North Sentinel Island"' },
      lang: { type: 'string', description: 'Wikipedia language code, default "en"' },
      offset: { type: 'integer', description: 'Character offset to continue a long article (default 0)' },
    },
    required: ['title'],
  },
  activity: (a) => tx('steps.readingWikipedia', 'Reading Wikipedia: {{p1}}', { p1: String(a?.title || '').slice(0, 60) }),
  async run(args, turn) {
    const from = Math.max(0, parseInt(args.offset, 10) || 0);
    const a = await wikipediaArticle({ title: String(args.title || ''), lang: args.lang || 'en', maxChars: from + PAGE, signal: turn.signal });
    if (!a) return `There is no Wikipedia article titled "${args.title}". Use wikipedia_search to find the right title.`;
    const body = a.text.replace(/\n\n\[… article truncated\]$/, '');
    const more = a.text.endsWith('[… article truncated]') ? `\n[… continues: call wikipedia_article with offset=${from + PAGE}]` : '';
    remember(turn, { kind: 'wiki', url: a.url, title: `${a.title} — Wikipedia`, body: a.text, gist: gistOf(a.text) });
    return `[${turn.cite(a.url, `${a.title} — Wikipedia`)}] ${a.title}\n${a.url}\n\n${body.slice(from)}${more}`;
  },
};

const webSearchFor = (ctx) => ({
  name: 'web_search',
  description: 'Search the web. Returns numbered results (title, URL, snippet). Use specific queries; run several searches for different aspects.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'The search query' },
      count: { type: 'integer', description: 'How many results, 3 to 10 (default 6)' },
      engine: { type: 'string', description: 'A search engine by name, only when the person asks for one (default: your preferred; the next ones if it fails)' },
    },
    required: ['query'],
  },
  activity: (a) => tx('steps.searching', 'Searching: {{p1}}', { p1: String(a?.query || '').slice(0, 60) }),
  async run(args, turn) {
    const count = Math.max(3, Math.min(10, parseInt(args.count, 10) || 6));
    const r = await searchWebWith(String(args.query || ''), { allowed: ctx.assistant?.searchEngines || [], engine: args.engine || null, count, signal: turn.signal });
    if (!r.results.length) return `No results from ${r.engine} for "${args.query}". Try different words.`;
    remember(turn, {
      kind: 'search', url: null, title: tx('steps.search', 'Search: {{p1}}', { p1: args.query }),
      gist: r.results.slice(0, 3).map(x => x.title).join(' · '),
      body: r.results.map(x => `${x.title}\n${x.url}\n${x.snippet || ''}`).join('\n\n'),
      meta: { engine: r.engine },
    });
    return `Results from ${r.engine}${r.tried?.length ? ` (after: ${r.tried.join('; ')})` : ''}:\n\n${r.results.map((x) => {
      const n = turn.cite(x.url, x.title);
      const body = (x.content && x.content.length > (x.snippet || '').length ? x.content.slice(0, 900) : x.snippet) || '';
      return `[${n}] ${x.title}\n${x.url}${x.published ? ` (${x.published})` : ''}\n${body}`;
    }).join('\n\n')}`;
  },
});

const readPageTool = {
  name: 'read_page',
  description: 'Read the text of a web page (or PDF) by URL, e.g. one from web_search results or one the user gave.',
  parameters: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'The http(s) URL to read' },
      offset: { type: 'integer', description: 'Character offset to continue a long page (default 0)' },
    },
    required: ['url'],
  },
  activity: (a) => tx('steps.reading', 'Reading {{p1}}', { p1: hostOf(a?.url) }),
  async run(args, turn) {
    const from = Math.max(0, parseInt(args.offset, 10) || 0);
    const p = await readPage(String(args.url || ''), { signal: turn.signal, maxChars: from + PAGE });
    const n = turn.cite(p.url, p.title);
    const more = p.chars > from + PAGE ? `\n[… continues: call read_page with offset=${from + PAGE}]` : '';
    const text = p.text.replace(/\n\n\[… page truncated\]$/, '').slice(from);
    // Saved to the room at once: survives a stopped reply; the next model sees
    // it in the room's material list (db/material.js).
    remember(turn, { kind: 'page', url: p.url, title: p.title || p.url, body: p.text, gist: gistOf(p.text), meta: { links: p.links || [] } });
    // Links to read next — only with the first part of a page.
    const links = !from && p.links?.length
      ? `\n\nLinks on this page (read_page any of them; you can offer these to the user):\n${p.links.slice(0, 10).map(l => `- ${l.text} → ${l.url}`).join('\n')}`
      : '';
    return `[${n}] ${p.title || p.url}\n${p.url}\n\n${p.note ? `(${p.note})\n\n` : ''}${text}${more}${links}`;
  },
};

/**
 * note_finding: the model writes down what it LEARNED, as it goes. Findings
 * are the most valuable material (they last longest and come first in the
 * list), and they survive a stopped reply — the next model starts from them.
 */
const noteFinding = {
  name: 'note_finding',
  brief: 'Write down a finding while researching (kept for this room).',
  description: 'Note a concrete finding as you research — a fact with its number or name, what a source concluded. Saved to this room at once, so it survives if the reply is stopped and later replies (any assistant) can use it. One finding per call, one or two sentences, with the source URL when there is one.',
  parameters: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'The finding, one or two sentences' },
      source: { type: 'string', description: 'URL it came from (optional)' },
    },
    required: ['text'],
  },
  activity: () => tx('steps.notingAFinding', 'Noting a finding'),
  async run(args, turn) {
    const text = String(args.text || '').trim().slice(0, 600);
    if (!text) return 'Give the finding.';
    remember(turn, { kind: 'finding', url: args.source || null, title: text.slice(0, 90), gist: text, body: text, meta: { source: args.source || null } });
    return 'Noted.';
  },
};

export default {
  id: 'web',
  applies: (ctx) => ctx.assistant?.webSearch !== false,
  system: (ctx) => (ctx.toolsOffered ? rules(enginesFor(ctx.assistant?.searchEngines || []).map(c => c.label || c.kind).join(' → ') || null) : null),
  tools: (ctx) => [wikipediaSearch, wikipediaRead, ...(enginesFor(ctx.assistant?.searchEngines || []).length || webEngine() ? [webSearchFor(ctx)] : []), readPageTool, {
    name: 'save_web_images',
    brief: 'Bring images from the web into the chat (a gallery on your reply).',
    description: 'Download images by their direct URLs (from read_page links, search results, or the user) and show them in your reply as a gallery the user can swipe through; each is also saved to the Library. Only real images (png, jpg, gif, webp), 15 MB each, up to 10.',
    parameters: {
      type: 'object',
      properties: {
        urls: { type: 'array', items: { type: 'string' }, description: 'Direct image URLs' },
        titles: { type: 'array', items: { type: 'string' }, description: 'Optional titles, same order' },
      },
      required: ['urls'],
    },
    activity: (a) => tx('steps.savingWebImages', 'Bringing {{n}} image(s) from the web', { n: (a?.urls || []).length }),
    async run(args, turn) {
      const urls = (Array.isArray(args.urls) ? args.urls : [args.urls]).filter(u => /^https?:\/\//i.test(String(u || ''))).slice(0, 10);
      if (!urls.length) return 'Give direct http(s) image URLs.';
      const ids = []; const lines = [];
      for (let i = 0; i < urls.length; i++) {
        try {
          const id = await receiveWebImage({ url: urls[i], title: args.titles?.[i] || null, roomId: ctx.roomId, assistantId: ctx.assistant?.id, signal: turn?.signal });
          ids.push(id);
          lines.push(`${urls[i]}: saved — entry ${id}`);
        } catch (e) {
          if (e?.name === 'AbortError') throw e;
          lines.push(`${urls[i]}: not saved — ${e?.message || e}`);
        }
      }
      if (ids.length) turn?.attach?.(ids);
      return `${ids.length} of ${urls.length} image(s) on your reply.\n${lines.join('\n')}`;
    },
  }, {
    ...noteFinding,
    async run(args, turn) {
      const result = await noteFinding.run(args, turn);
      if (result === 'Noted.' && ctx?.continuation?.kind === 'investigation') {
        ctx.continuation = await recordInvestigationFinding(ctx.continuation, {
          text: args.text, source: args.source || null,
        });
      }
      return result;
    },
  }],
};
