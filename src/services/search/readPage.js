/**
 * Fetch one web page and return its readable text — what `read_page` gives
 * the model after a search, when a snippet is not enough.
 *
 * Not a browser: no JavaScript runs, so a page that builds itself in the
 * browser returns little. Two things help:
 *
 *   SITE ADAPTERS — some sites have a plain data endpoint that needs no
 *   JavaScript, and using it is both possible and cheaper than any headless
 *   browser. Reddit (.json), Wikipedia (the API) and GitHub (raw files) are
 *   here; add a site by adding an entry.
 *
 *   AN HONEST RESULT — when a page still comes back thin, the tool says the
 *   page needs JavaScript and suggests searching for the content instead, so
 *   the model doesn't pretend it read something.
 *
 * PDFs are read with the same extractor as imported documents. Output is
 * capped: the model gets the substance, not 2 MB of markup.
 */
import { extractPdf } from '../documents/extract/pdf';
import { unescapeXml } from '../documents/extract/docx';
import { latin1 } from '../documents/extract/text';
import { strFromU8 } from 'fflate';
import { throughPool, isRelayFailure } from '../network/proxy';
import { loadKey } from '../llm/secrets';

const MAX_BYTES = 3 * 1024 * 1024;

// ── Round 126: pages on the web and desktop apps ──
// A browser may fetch another site only when that site allows it (CORS), which almost none do: every
// read_page there ended in "Failed to fetch". With Vexyline Cloud (signed in, or "Try without
// account") the page is read by the host instead (`/v1/cloud/fetch`, public addresses only).
const WEB = typeof window !== 'undefined' && typeof document !== 'undefined' && typeof navigator !== 'undefined' && navigator.product !== 'ReactNative';
// The Cloud's connections (services/server/cloudServices.js — CLOUD_SEARCH_ID, CLOUD_MODELS_ID).
const CLOUD_IDS = ['vexyline-cloud-search', 'vexyline-cloud'];
function appGetStateSafe() { try { return require('../appState').appGetState(); } catch { return null; } }   // eslint-disable-line global-require

/** Sites that let a browser read them (their data endpoints send CORS headers). Pure — tested. */
export function browserReadable(url) {
  try {
    const u = new URL(url);
    if (/\.wikipedia\.org$/.test(u.hostname) && u.pathname === '/w/api.php' && /[?&]origin=\*/.test(u.search)) return true;
    return u.hostname === 'raw.githubusercontent.com';
  } catch { return false; }
}

/** The Cloud's address for page reads, from one of its connections. Pure — tested. */
export function cloudFetchBase(connections = []) {
  for (const id of CLOUD_IDS) {
    const c = (connections || []).find(x => x?.id === id && x.baseUrl);
    if (c) return { id: c.id, base: String(c.baseUrl).replace(/\/v1\/cloud\/.*$/, '') };
  }
  return null;
}

async function cloudRelay() {
  const found = cloudFetchBase(appGetStateSafe()?.connections?.connections);
  if (!found) return null;
  const key = await loadKey(found.id).catch(() => null);
  return key ? { base: found.base, key } : null;
}

const NO_BROWSER_READ = 'This browser could not read that page: most sites do not let a web page fetch them. Sign in to Vexyline Cloud (Settings → Providers) so pages are read through it, or read it in the phone app.';

/**
 * The page's notable LINKS, so a model can offer to read further: from the
 * main content when marked (not menus/footers), resolved to absolute URLs,
 * without anchors, scripts, mail, login/share/social or asset links, one per
 * URL; same-site first, then by how descriptive the link text is.
 * → [{ text, url }] (at most `max`).
 */
/**
 * Comments and whole elements of the given kinds removed — in ONE linear
 * pass (indexOf). The old regexes with back-references (<(script|…)…</\1>)
 * went quadratic on a page with an unclosed <header>: reading such a page
 * froze the room (round 33 B4).
 */
export function stripBlocks(html, kinds) {
  const src = String(html || '');
  const low = src.toLowerCase();
  const out = [];
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { out.push(src.slice(i)); break; }
    if (low.startsWith('<!--', lt)) {
      out.push(src.slice(i, lt), ' ');
      const e = src.indexOf('-->', lt + 4);
      i = e < 0 ? src.length : e + 3;
      continue;
    }
    let j = lt + 1;
    while (j < low.length && low.charCodeAt(j) >= 97 && low.charCodeAt(j) <= 122) j += 1;
    const name = low.slice(lt + 1, j);
    if (name && kinds.has(name)) {
      const gt = src.indexOf('>', j);
      if (gt < 0) { out.push(src.slice(i)); break; }
      out.push(src.slice(i, lt), ' ');
      if (src[gt - 1] === '/') { i = gt + 1; continue; }
      const end = low.indexOf(`</${name}`, gt);
      // Unclosed: drop only the tag itself, never the rest of the page.
      i = end < 0 ? gt + 1 : (src.indexOf('>', end) + 1 || src.length);
      continue;
    }
    out.push(src.slice(i, lt + 1));
    i = lt + 1;
  }
  return out.join('');
}

/** The inside of the page's <article> / <main> when it has a substantial one, else the page. */
function mainPart(h) {
  const low = h.toLowerCase();
  for (const tag of ['article', 'main']) {
    const a = low.indexOf(`<${tag}`);
    if (a < 0) continue;
    const gt = low.indexOf('>', a);
    const e = low.lastIndexOf(`</${tag}>`);
    if (gt > 0 && e > gt && e - gt > 500) return h.slice(gt + 1, e);
  }
  return h;
}

const LINK_SKIP = new Set(['script', 'style', 'nav', 'footer', 'header', 'aside', 'form']);
const TEXT_SKIP = new Set(['script', 'style', 'noscript', 'svg', 'template', 'iframe', 'form', 'nav', 'footer', 'aside', 'header', 'button', 'select']);

export function htmlToLinks(html, baseUrl, { max = 12 } = {}) {
  const h = mainPart(stripBlocks(html, LINK_SKIP));
  let base;
  try { base = new URL(baseUrl); } catch { return []; }
  const seen = new Set([base.href.split('#')[0]]);
  const out = [];
  for (const m of h.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([^]{0,600}?)<\/a>/gi)) {
    if (out.length > 400) break;
    const text = unescapeXml(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (text.length < 3 || text.length > 120) continue;
    let u;
    try { u = new URL(unescapeXml(m[1]), base); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    if (/\.(png|jpe?g|gif|svg|webp|css|js|zip|mp3|mp4)(\?|$)/i.test(u.pathname)) continue;
    if (/(login|signin|sign-in|signup|register|share|subscribe|cookie|privacy|terms|facebook\.com|twitter\.com|x\.com\/intent|linkedin\.com\/share|whatsapp)/i.test(u.href)) continue;
    const href = u.href.split('#')[0];
    if (seen.has(href)) continue;
    seen.add(href);
    out.push({ text, url: href, same: u.host === base.host });
  }
  return out
    .sort((a, b) => (b.same - a.same) || (b.text.length - a.text.length))
    .slice(0, max)
    .map(({ text, url }) => ({ text, url }));
}

export function htmlToText(html) {
  const src = String(html || '');
  const title = /<title[^>]*>([^<]{0,500})<\/title>/i.exec(src)?.[1]?.trim() || null;
  // Prefer the main content when the page marks it.
  let h = mainPart(stripBlocks(src, TEXT_SKIP));
  h = h.replace(/<h([1-6])\b[^>]*>/gi, (m, n) => `\n\n${'#'.repeat(Math.min(3, +n))} `)
    .replace(/<\/h[1-6]\s*>/gi, '\n\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<(br|hr)\b[^>]*>/gi, '\n')
    .replace(/<\/(p|div|section|tr|table|blockquote|pre|ul|ol|dd|dt)>/gi, '\n\n')
    .replace(/<t[dh]\b[^>]*>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ');
  const text = unescapeXml(h.replace(/&nbsp;/g, ' '))
    .split('\n').map(l => l.replace(/[ \t\u00a0]+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title: title ? unescapeXml(title) : null, text };
}

/**
 * Sites whose content is reachable without JavaScript.
 * → { url, parse(text) } | null
 */
export function siteAdapter(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.replace(/^www\./, '');

  // Reddit: every listing and comment page has a .json twin.
  if (/(^|\.)reddit\.com$/.test(host)) {
    const path = u.pathname.replace(/\/$/, '');
    return {
      url: `https://www.reddit.com${path}.json?limit=50&raw_json=1`,
      parse: (text) => {
        const data = JSON.parse(text);
        const listings = Array.isArray(data) ? data : [data];
        const out = [];
        const walk = (node) => {
          const d = node?.data;
          if (!d) return;
          if (d.title) out.push(`# ${d.title}${d.subreddit ? `  (r/${d.subreddit})` : ''}`);
          if (d.selftext) out.push(d.selftext);
          if (d.body) out.push(`— u/${d.author}${d.score != null ? ` (${d.score})` : ''}: ${d.body}`);
          if (d.url && d.title && !d.selftext) out.push(d.url);
          (d.children || []).forEach(walk);
          if (d.replies) walk({ data: d.replies.data });
        };
        listings.forEach(l => (l.data?.children || []).forEach(walk));
        return { title: out[0]?.replace(/^# /, '') || 'Reddit', text: out.join('\n\n') };
      },
    };
  }

  // Wikipedia: the API gives plain text without the chrome.
  const wiki = /^([a-z-]+)\.wikipedia\.org$/.exec(host);
  if (wiki && u.pathname.startsWith('/wiki/')) {
    const title = decodeURIComponent(u.pathname.slice('/wiki/'.length)).replace(/_/g, ' ');
    return {
      url: `https://${wiki[1]}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1`
        + `&redirects=1&titles=${encodeURIComponent(title)}&format=json&origin=*`,
      parse: (text) => {
        const page = Object.values(JSON.parse(text).query?.pages || {})[0];
        return { title: page?.title || title, text: page?.extract || '' };
      },
    };
  }

  // GitHub: blobs as raw files.
  if (host === 'github.com' && /\/blob\//.test(u.pathname)) {
    return {
      url: `https://raw.githubusercontent.com${u.pathname.replace('/blob/', '/')}`,
      parse: (text) => ({ title: u.pathname.split('/').pop(), text }),
    };
  }
  return null;
}

// Round 157 ("some pages are hard to access because it returns 403"): what a browser sends, and — when a
// site refuses automated reading — its copy in the Internet Archive, said with its date.
export const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
/** Statuses with which a site refuses AUTOMATED reading (not "gone", not "broken"). */
export const REFUSED = new Set([401, 403, 406, 429, 451, 503]);
/** The archive's answer → { raw, at } — the page as it was (no toolbar) and its date — or null. Pure — tested. */
export function archivePick(j) {
  const c = j?.archived_snapshots?.closest;
  if (!c || c.available !== true || (c.status && !String(c.status).startsWith('2'))) return null;
  const ts = String(c.timestamp || '');
  if (!/^\d{8,14}$/.test(ts) || typeof c.url !== 'string') return null;
  const mark = `/web/${ts}/`;
  const i = c.url.indexOf(mark);
  if (i < 0) return null;
  const raw = `${c.url.slice(0, i)}/web/${ts}id_/${c.url.slice(i + mark.length)}`.replace(/^http:\/\/web\.archive\.org/, 'https://web.archive.org');
  return { raw, at: `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}` };
}
export const archivedNote = (at) => `The site refuses automated reading, so this is its copy in the Internet Archive from ${at} — it may be older than the live page; say so.`;
async function archivedCopy(url, signal, headers) {
  const look = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`, { signal, headers: { Accept: 'application/json' } });
  if (!look.ok) return null;
  const pick = archivePick(await look.json());
  if (!pick) return null;
  const res = await fetch(pick.raw, { signal, headers });
  return res.ok ? { res, at: pick.at } : null;
}

export async function readPage(url, { signal, maxChars = 12000, timeoutMs = 20000 } = {}) {
  if (!/^https?:\/\//i.test(url)) throw Object.assign(new Error('bad_url'), { detail: 'Only http(s) pages can be read.' });
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  signal?.addEventListener?.('abort', onAbort);
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const baseHeaders = { Accept: 'text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.5', 'Accept-Language': 'en-US,en;q=0.9,es;q=0.8', ...(WEB ? {} : { 'User-Agent': BROWSER_UA }) };
    let archivedAt = null;
    // A site with a JavaScript-free endpoint (Reddit, Wikipedia, GitHub).
    const adapter = siteAdapter(url);
    const fetchUrl = adapter?.url || url;
    let finalUrl = null;
    const relay = WEB && !browserReadable(fetchUrl) ? await cloudRelay() : null;
    let res = relay ? await (async () => {
      let r;
      try {
        r = await fetch(`${relay.base}/v1/cloud/fetch?url=${encodeURIComponent(fetchUrl)}`, { signal: ctl.signal, headers: { Authorization: `Bearer ${relay.key}`, Accept: baseHeaders.Accept } });
      } catch (e) {
        if (e?.name === 'AbortError') throw e;
        throw Object.assign(new Error('cloud_unreachable'), { detail: 'Vexyline Cloud could not be reached to read this page. Check the connection and try again.' });
      }
      if (!r.ok) {
        let why = '';
        try { why = (await r.json())?.error?.message || ''; } catch { /* not JSON */ }
        throw Object.assign(new Error(`cloud_fetch_${r.status}`), { status: r.status, detail: why || `Reading through Vexyline Cloud answered HTTP ${r.status}.` });
      }
      finalUrl = r.headers?.get?.('x-final-url') || null;
      archivedAt = r.headers?.get?.('x-archived') || null;   // the Cloud read the archived copy
      return r;
    })() : await throughPool(fetchUrl, baseHeaders, async (routed) => {
      let r;
      try {
        r = await fetch(routed.url, { signal: ctl.signal, headers: routed.headers });
      } catch (e) {
        if (routed.proxy && e?.name !== 'AbortError') throw Object.assign(new Error('relay_unreachable'), { relayFailure: true, detail: 'unreachable' });
        // A browser's "Failed to fetch" (TypeError): the site does not allow it (CORS) — say so.
        if (WEB && e?.name !== 'AbortError') throw Object.assign(new Error('browser_blocked'), { detail: NO_BROWSER_READ });
        throw e;
      }
      if (routed.proxy && isRelayFailure(r.status, h => r.headers?.get?.(h))) {
        throw Object.assign(new Error('relay_failed'), { relayFailure: true, detail: `HTTP ${r.status}` });
      }
      return r;
    });
    if (!res.ok && REFUSED.has(res.status) && !WEB) {
      const copy = await archivedCopy(fetchUrl, ctl.signal, baseHeaders).catch((e) => { if (e?.name === 'AbortError') throw e; return null; });
      if (copy) { res = copy.res; archivedAt = copy.at; finalUrl = url; }
      else throw Object.assign(new Error(`http_${res.status}`), { status: res.status, detail: `The site refuses automated reading (HTTP ${res.status}), and the Internet Archive has no copy of this page.` });
    }
    if (!res.ok) throw Object.assign(new Error(`http_${res.status}`), { status: res.status, detail: `The page returned HTTP ${res.status}.` });
    const type = (res.headers?.get?.('content-type') || '').toLowerCase();
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw Object.assign(new Error('too_large'), { detail: 'The page is too large to read.' });

    let title = null;
    let text = '';
    let links = [];   // notable links on the page (htmlToLinks)
    let adapted = false;
    if (adapter) {
      // A site adapter expects JSON; a rate-limit or block page is HTML.
      // Then read it as a normal page instead of failing with a parse error.
      try { ({ title, text } = adapter.parse(decodeUtf8(buf))); adapted = true; } catch { adapted = false; }
    }
    if (adapted) {
      // done
    } else if (type.includes('pdf') || /\.pdf($|\?)/i.test(url)) {
      const r = await extractPdf(buf);
      text = r.text;
    } else {
      const raw = type.includes('charset=utf-8') || !type.includes('charset') ? decodeUtf8(buf) : latin1(buf);
      const isHtml = type.includes('html') || /<html|<body/i.test(raw.slice(0, 2000));
      // Let the screen draw between the steps (each is linear, but a big page is big).
      const breathe = () => new Promise(r => setTimeout(r, 0));
      await breathe();
      ({ title, text } = isHtml ? htmlToText(raw) : { title: null, text: raw });
      await breathe();
      if (isHtml) links = htmlToLinks(raw, finalUrl || res.url || url);
    }
    const truncated = text.length > maxChars;
    const thin = text.length < 400;
    return {
      url,
      title,
      text: truncated ? `${text.slice(0, maxChars)}\n\n[… page truncated]` : text,
      chars: text.length,
      links,
      thin,
      archived: archivedAt,
      // Said plainly, so the model reports it instead of inventing content.
      note: [archivedAt ? archivedNote(archivedAt) : null, thin && !adapter
        ? 'This page returned almost no text: it builds itself in the browser and this app runs no JavaScript. Search for the content instead, or try another source.'
        : null].filter(Boolean).join(' ') || null,
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
}

function decodeUtf8(buf) {
  try { return new TextDecoder('utf-8').decode(buf); } catch { /* Hermes without TextDecoder */ }
  try { return strFromU8(buf); } catch { return latin1(buf); }
}
