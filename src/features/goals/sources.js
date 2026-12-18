/**
 * A device goal's SOURCES (round 123): feeds, lists and pages it follows. At each check: a feed (RSS
 * <item>, Atom <entry>) or a JSON list → its NEW items since the last check (the first look: the newest
 * 10); a page → its text when it changed. The same rules as the host (vexyline-autonomy watch::items /
 * new_items, goals.rs sources_now). The parsing is pure — tested.
 */
import { sourceBlock } from './rails';

const decode = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();

/** A feed or a JSON list → [[key, label]], or null when it is neither. Pure. */
export function feedItems(raw, pick = '') {
  const t = String(raw || '');
  const lead = t.trimStart()[0];
  if (pick.startsWith('/') || lead === '[' || lead === '{') {
    let v;
    try { v = JSON.parse(t); } catch { return null; }
    const list = pick ? pick.split('/').slice(1).reduce((o, k) => (o == null ? o : o[k.replace(/~1/g, '/').replace(/~0/g, '~')]), v) : v;
    if (!Array.isArray(list)) return null;
    return list.map((el) => {
      const s = (k) => (typeof el?.[k] === 'string' ? el[k] : typeof el?.[k] === 'number' ? String(el[k]) : null);
      const key = ['id', 'guid', 'url', 'link', 'href', 'hash', 'txid', 'key'].map(s).find(Boolean) || JSON.stringify(el);
      const title = ['title', 'name', 'text', 'summary', 'subject'].map(s).find(Boolean);
      const link = ['url', 'link', 'href'].map(s).find(Boolean);
      const label = title && link ? `${title} — ${link}` : title || link || key;
      return [key.slice(0, 300), label.slice(0, 300)];
    });
  }
  const out = [];
  const tag = (body, name) => { const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(body); const v = m ? decode(m[1]) : ''; return v || null; };
  for (const m of t.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/(item|entry)>/gi)) {
    const body = m[2];
    const title = tag(body, 'title');
    let link = tag(body, 'link');
    if (!link || !link.startsWith('http')) { const h = /<link\b[^>]*href=["']([^"']+)["']/i.exec(body); link = h ? decode(h[1]) : null; }
    const key = tag(body, 'guid') || tag(body, 'id') || link || title;
    if (!key) continue;
    const label = title && link ? `${title} — ${link}` : title || link || key;
    out.push([key.slice(0, 300), label.slice(0, 300)]);
  }
  if (!out.length && !/<rss|<feed/i.test(t)) return null;
  return out;
}

/** The items not seen last time; null `prev` (the first look) → the newest 10. Pure. */
export function freshItems(prev, list) {
  if (prev == null) return list.slice(0, 10);
  const seen = new Set(Array.isArray(prev) ? prev : []);
  return list.filter(([k]) => !seen.has(k));
}

/** FNV-1a of a text (what a page was last time). Pure. */
export function mark(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}

/**
 * Look at every source now. fetchRaw(url) → { type, text } (the raw body); readText(url) → the page's
 * readable text (a fallback when the raw body cannot be had here — the web app's CORS).
 * → { text: for the check, last: what to keep }.
 */
export async function sourcesNow(sources, last = {}, { fetchRaw, readText }) {
  const keep = { ...(last || {}) };
  const blocks = [];
  for (const url of sources || []) {
    let raw = null; let type = '';
    try { const r = await fetchRaw(url); raw = r.text; type = r.type || ''; } catch { raw = null; }
    const list = raw != null ? feedItems(raw) : null;
    if (list) {
      const fresh = freshItems(keep[url] ?? null, list);
      const first = keep[url] == null;
      keep[url] = list.slice(0, 200).map(([k]) => k);
      if (!fresh.length) { blocks.push(`From ${url}: nothing new since the last check.`); continue; }
      blocks.push(sourceBlock(url, `${fresh.length} new item(s)${first ? ' (the newest — first look)' : ''}:\n${fresh.slice(0, 15).map(([, l]) => `• ${l}`).join('\n')}`));
      continue;
    }
    let text = null;
    if (raw != null && !/html/.test(type) && !/^\s*</.test(raw)) text = raw;
    else { try { text = await readText(url); } catch (e) { blocks.push(`From ${url}: could not read it (${e?.detail || e?.message || 'error'}).`); continue; } }
    const m = mark(String(text));
    if (keep[url] === m) { blocks.push(`From ${url}: the page has not changed since the last check.`); continue; }
    keep[url] = m;
    blocks.push(sourceBlock(url, String(text)));
  }
  return { text: blocks.length ? `\n\nIts SOURCES:\n${blocks.join('\n\n')}` : '', last: keep };
}
