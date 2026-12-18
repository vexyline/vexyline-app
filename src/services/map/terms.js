import { proseTermsNative } from '../core/native';
/**
 * TERMS — where maps meet.
 *
 * A term node is shared by every map (map 'map_terms', no owner). A function
 * `defines` it; code that calls it `calls` it; a document section or a
 * message `mentions` it. So "who calls makeStore", "which notes discuss it",
 * and "how does this question relate to that file" are all one hop through
 * the same node, without any builder knowing about the others.
 *
 * Normalisation: identifiers keep their meaning across styles
 * (makeStore, make_store, MakeStore → "makestore"); prose keywords are
 * lowercased single words. Code identifiers become terms only when they look
 * like names (not keywords, not too short).
 */
export const TERMS_MAP = 'map_terms';

const CODE_KEYWORDS = new Set(`if else for while do switch case return function const let var new class extends
  import export from default async await try catch finally throw typeof instanceof in of this super null
  undefined true false void delete yield static get set def self elif lambda pass with as raise not and or
  is none fn pub mut impl use mod match loop struct enum trait where type let crate move ref dyn box
  print len str int float dict list range require module exports console log map filter reduce push
  then catch resolve reject object array string number boolean promise error math json date`.split(/\s+/));

export const termKey = (name) => String(name || '').replace(/[_\-\s]/g, '').toLowerCase();
export const termId = (name) => `term:${termKey(name)}`;

/** A shared term node (upserted, never owned). */
export const termNode = (name, kind = 'identifier') => ({
  id: termId(name), mapId: TERMS_MAP, type: 'term', title: String(name), keywords: termKey(name),
  summary: kind, provenance: 'shared', owner: null,
});

/** Does this look like a real name (worth a term)? */
export const isName = (w) => w.length >= 3 && !CODE_KEYWORDS.has(w.toLowerCase()) && /[a-zA-Z\u00c0-\u024f\u0400-\u04ff\u4e00-\u9fff]/.test(w);

/**
 * Typed relations written in text, one per line:
 *   Humboldt Current --cools--> Chilean coast
 *   [[Store]] --depends_on--> [[Persistence]]
 * → [{ subject, relation, object }]. The relation is lowercased with spaces
 * as underscores; subjects and objects become (shared) term nodes, so a
 * relation stated in a note connects to code and conversations that use the
 * same names.
 */
export function relationTriples(text) {
  const out = [];
  const strip = (x) => x.replace(/^\[\[|\]\]$/g, '').replace(/[`*_]/g, '').trim();
  for (const m of String(text || '').matchAll(/^[ \t>*-]*(.{2,80}?)\s+--\s*([A-Za-z\u00c0-\u024f\u0400-\u04ff][\w \u00c0-\u024f\u0400-\u04ff-]{0,40}?)\s*-->\s+(.{2,80}?)\s*$/gm)) {
    const subject = strip(m[1]);
    const object = strip(m[3]);
    const relation = m[2].trim().toLowerCase().replace(/\s+/g, '_');
    if (isName(subject.replace(/\s/g, '')) && isName(object.replace(/\s/g, ''))) out.push({ subject, relation, object });
  }
  return out;
}

/**
 * Terms a piece of PROSE mentions: `code in backticks`, identifiers written
 * like code (camelCase, snake_case, PascalCase with lower), and — with lower
 * confidence — its top keywords.
 */
export function proseTerms(text, { keywords = 5 } = {}) {
  const t = String(text || '');
  const out = new Map();   // key -> { name, confidence }
  const add = (name, confidence) => {
    if (!isName(name)) return;
    const k = termKey(name);
    if (!out.has(k) || out.get(k).confidence < confidence) out.set(k, { name, confidence });
  };
  for (const m of t.matchAll(/`([A-Za-z_$][\w$.]*)(?:\(\))?`/g)) add(m[1].split('.').pop(), 1);
  // [[Wiki links]]: an explicit concept, any words.
  for (const m of t.matchAll(/\[\[([^\]\n]{2,80})\]\]/g)) add(m[1].trim(), 1);
  for (const m of t.matchAll(/\b([a-z]+[A-Z][A-Za-z0-9]*|[a-z]+_[a-z0-9_]+|[A-Z][a-z]+[A-Z][A-Za-z0-9]*)\b/g)) add(m[1], 0.8);
  // TOPICS: proper-noun phrases ("Humboldt Current", "Valparaíso",
  // "Atacama Desert") — what connects notes about the same thing.
  topicPhrases(t).forEach(name => add(name, 0.7));
  const STOP = new Set('about after again also because been before being between both could does doing during each from further have having here into itself just more most other over same should some such than that their them then there these they this those through under until very what when where which while will with would your yours'.split(' '));
  const freq = new Map();
  (t.toLowerCase().match(/[a-z\u00c0-\u024f\u0400-\u04ff]{5,}/g) || []).filter(w => !STOP.has(w))
    .forEach(w => freq.set(w, (freq.get(w) || 0) + 1));
  [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, keywords).forEach(([w]) => add(w, 0.4));
  return [...out.values()];
}


// ── Topics from prose ─────────────────────────────────────────────────────
// Explicit ranges, not \p{…} (not every JS engine on phones has it).
const UP = 'A-Z\u00c0-\u00d6\u00d8-\u00de\u0400-\u042f\u0401';
const LO = "a-z\u00df-\u00f6\u00f8-\u00ff\u0100-\u024f\u0430-\u045f'’-";
const WORD = `[${UP}][${LO}]+`;
// Spaces/tabs only — a phrase never crosses a line break (the title and the
// text are joined by one: "Humboldt Current⏎The Humboldt…" became ONE phrase).
const JOIN = '(?:[ \\t]+(?:de|del|la|las|los|el|of|the|and|y|und|von|du|des)[ \\t]+|[ \\t]+)';
const PHRASE = new RegExp(`${WORD}(?:${JOIN}${WORD}){0,3}`, 'g');
// Capitalised words that are grammar or sentence openers, not topics.
const NOT_TOPIC = new Set(('the this that these those there then when where what which while with without from into about after before '
  + 'here also and but for its it is are was were our your their his her they we you a an in on at to of by as if so '
  + 'el la los las un una unos unas este esta estos estas ese esa es son en de del por para con sin como que cuando donde '
  + 'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december '
  + 'note notes summary overview introduction conclusion step steps example examples section chapter part').split(' '));

/**
 * Proper-noun phrases, 1–4 capitalised words (joined by of/de/the…). A single
 * word seen ONLY at the start of a sentence is skipped (every sentence starts
 * capitalised); anything mid-sentence, or repeated, counts.
 */
export function topicPhrases(text) {
  const t = String(text || '');
  const found = new Map();   // key -> { name, midSentence, count }
  for (const m of t.matchAll(PHRASE)) {
    // A capitalised grammar word ENDS a phrase wherever it is ("The", "This"…):
    // split on them and keep each piece. (Lowercase joiners — "of", "de" —
    // stay inside: "San Pedro de Atacama".)
    const pieces = [];
    let cur = [];
    for (const w of m[0].trim().split(/[ \t]+/)) {
      if (/^[A-Z\u00c0-\u00de\u0400-\u042f]/.test(w) && NOT_TOPIC.has(w.toLowerCase())) { if (cur.length) pieces.push(cur); cur = []; } else cur.push(w);
    }
    if (cur.length) pieces.push(cur);
    for (const parts of pieces) {
    while (parts.length && NOT_TOPIC.has(parts[parts.length - 1].toLowerCase())) parts.pop();
    if (!parts.length) continue;
    const name = parts.join(' ');
    if (name.length < 3 || NOT_TOPIC.has(name.toLowerCase())) continue;
    const before = t.slice(Math.max(0, m.index - 3), m.index);
    const startOfSentence = m.index === 0 || /[.!?¡¿:\n]\s*$/.test(before) || /^\s*$/.test(t.slice(0, m.index));
    const k = name.toLowerCase();
    const prev = found.get(k) || { name, midSentence: false, count: 0 };
    prev.count += 1;
    if (!startOfSentence || parts.length > 1 || pieces.length > 1) prev.midSentence = true;
    found.set(k, prev);
    }
  }
  return [...found.values()].filter(x => x.midSentence || x.count > 1).map(x => x.name);
}

/**
 * Many texts at once — the Rust core when linked (one call, off the JS
 * thread), else this file. Same results either way (terms.rs is a port;
 * tests/node/maps.test.mjs checks both on one corpus).
 * inputs: [[text, keywords]] → [[{ name, confidence }]]
 */
const SEPARATORS = /[\u001d\u001e\u001f]/g;   // the native format's separators never occur in a text
export async function proseTermsBatch(inputs) {
  const clean = inputs.map(([t, k]) => [String(t || '').replace(SEPARATORS, ' '), k]);
  const native = await proseTermsNative(clean);
  return native || clean.map(([t, k]) => proseTerms(t, { keywords: k }));
}
