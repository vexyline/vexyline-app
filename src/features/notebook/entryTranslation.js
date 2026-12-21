/**
 * Round 177 — "a world icon on the entry's info line: translate it to any language and switch between the
 * translations (transcriptions too)".
 *
 * A translation is not stored as a second copy of the text: the entry keeps only WHICH languages it was
 * translated to (`translatedTo`, a few bytes in the saved Library). The text itself comes from the
 * translator, piece by piece, and every piece is kept by the translation cache on disk — opening a
 * translation again, even after a restart, is read back from there at once; an edited entry translates
 * only the pieces that changed.
 *
 * Code blocks are never sent: they come back exactly as they were.
 */
import { LANGUAGES, getLanguage } from '../../constants/languages';

/**
 * The text a translation starts from: the entry's own text, or — an imported document, whose text is a
 * file — its whole text as read for copying (`plainText`). Pure.
 */
export function sourceOf(artifact, plainText = '') {
  if (typeof artifact?.content === 'string' && artifact.content.trim()) return artifact.content;
  return artifact?.textUri && typeof plainText === 'string' ? plainText : '';
}

/** Text entries the screen pages (documents, notes, answers…) and recordings with a transcript. */
export function translatable(artifact, plainText = '') {
  if (!artifact) return false;
  if (['image', 'video', 'app', 'model3d', 'workspace', 'workflow', 'quiz'].includes(artifact.type)) return false;
  if (artifact.writing) return false;   // still being written
  if (artifact.type === 'audio' && cleanCues(artifact.cues).length) return true;
  return sourceOf(artifact, plainText).trim().length > 0;
}

const cleanCues = (cues) => (Array.isArray(cues) ? cues.filter((c) => c && typeof c.text === 'string') : []);

/**
 * The text in pieces of at most `max` characters, cut between paragraphs (or lines, or sentences, for
 * a long one). Fenced code is a piece of its own that is not translated. Pure — tested:
 * joinPieces(piecesOf(t).map(p => p.text)) === t.
 */
export function piecesOf(text, max = 1200) {
  const src = String(text || '');
  const out = [];
  // Fenced code blocks stay whole and untouched.
  const parts = src.split(/(```[\s\S]*?```)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('```') && part.endsWith('```') && part.length >= 6) { out.push({ text: part, keep: true }); continue; }
    // Paragraphs with the blank lines after them, so joining gives the text back exactly.
    const paras = part.match(/[^\n]*(?:\n(?!\n)[^\n]*)*\n*/g)?.filter(Boolean) || [part];
    let cur = '';
    const flush = () => { if (cur) { out.push({ text: cur, keep: !cur.trim() }); cur = ''; } };
    for (const p of paras) {
      if (p.length > max) {
        flush();
        // A long paragraph: by lines, then by sentences.
        for (const line of p.match(/[^\n]*\n?/g).filter(Boolean)) {
          if (line.length <= max) { pushInto(out, line, max); continue; }
          for (const s of sentences(line)) pushInto(out, s, max);
        }
        continue;
      }
      if (cur.length + p.length > max) flush();
      cur += p;
    }
    flush();
  }
  return out;
}

function pushInto(out, s, max) {
  const last = out[out.length - 1];
  if (last && !last.keep && last.text.length + s.length <= max) last.text += s;
  else out.push({ text: s, keep: !s.trim() });
}

/** A line cut after each sentence's end (the spaces stay with it); nothing is lost. Pure. */
export function sentences(line) {
  const out = [];
  let from = 0;
  for (let i = 0; i < line.length; i += 1) {
    if ('.!?。！？'.includes(line[i]) && (i + 1 >= line.length || /\s/.test(line[i + 1]))) {
      let j = i + 1;
      while (j < line.length && /\s/.test(line[j])) j += 1;
      out.push(line.slice(from, j));
      from = j;
      i = j - 1;
    }
  }
  if (from < line.length) out.push(line.slice(from));
  return out;
}

export const joinPieces = (texts) => texts.join('');

/** Keeps the spaces and line breaks around a piece: translators drop them. */
export function keepEdges(original, translated) {
  const lead = /^\s*/.exec(original)[0];
  const trail = /\s*$/.exec(original)[0];
  return lead + String(translated || '').trim() + trail;
}

/**
 * Languages to offer: every known one, minus the entry's own translations; filtered by a search. The
 * person's own language first (round 178: the one they most likely want was wherever the list put it).
 * Pure.
 */
export function languageChoices(query = '', have = [], first = null) {
  const q = String(query || '').trim().toLowerCase();
  const skip = new Set(have);
  const own = String(first || '').toLowerCase().split(/[-_]/)[0];
  const list = LANGUAGES.filter((l) => !skip.has(l.code)
    && (!q || l.name.toLowerCase().includes(q) || String(l.nativeName || '').toLowerCase().includes(q) || l.code === q));
  const at = own ? list.findIndex((l) => l.code === own) : -1;
  return at > 0 ? [list[at], ...list.slice(0, at), ...list.slice(at + 1)] : list;
}

/** The entry's translations, newest last: [{ lang, at }]. */
export function translationsOf(artifact) {
  const list = Array.isArray(artifact?.translatedTo) ? artifact.translatedTo : [];
  return list.filter((x) => x && typeof x.lang === 'string');
}

/** The list after adding (or refreshing) one language. Pure. */
export function withLanguage(list, lang, at = new Date().toISOString()) {
  return [...(list || []).filter((x) => x?.lang !== lang), { lang, at }];
}

export const languageName = (code) => getLanguage(code).name;

// What was translated this session: `${id}:${lang}:${signature}` → { content, cues }.
const made = new Map();
const MADE_MAX = 24;
const sigOf = (artifact, text) => {
  const s = `${text || ''}|${cleanCues(artifact.cues).map((c) => c.text).join('\u0001')}`;
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h >>> 0}`;
};
const keyOf = (artifact, lang, text) => `${artifact.id}:${lang}:${sigOf(artifact, text)}`;

/** A translation already made for this text in this session, or null. */
export const madeFor = (artifact, lang, text = sourceOf(artifact)) => (artifact && lang ? made.get(keyOf(artifact, lang, text)) || null : null);

/**
 * The entry as shown in `lang`: its text (and a recording's cues) replaced by the translation. The
 * original when there is none yet. Pure but for the session's list.
 */
export function shownIn(artifact, lang, text = sourceOf(artifact)) {
  if (!artifact || !lang) return artifact;
  const t = madeFor(artifact, lang, text);
  if (!t) return artifact;
  // An imported document shows its text, not its file, while translated.
  return { ...artifact, content: t.content ?? artifact.content, cues: t.cues ?? artifact.cues, textUri: t.content ? null : artifact.textUri, shownLang: lang };
}

/**
 * Translates the entry into `lang`. `translateText(text, from, to)` → the translation or null (the app's
 * translator; injected so this file stays testable). Pieces go one at a time, so a long document shows
 * its progress: onProgress(done, total). Throws `no-translator` when nothing here can translate.
 */
export async function translateEntry(artifact, lang, { text: from0 = null, translateText, detect = null, onProgress = null, signal = null } = {}) {
  const text = from0 ?? sourceOf(artifact);
  const hit = madeFor(artifact, lang, text);
  if (hit) return hit;
  const cues = cleanCues(artifact.cues);
  const pieces = piecesOf(text);
  const jobs = pieces.filter((p) => !p.keep).length + cues.length;
  let done = 0;
  const step = () => { done += 1; onProgress?.(done, jobs); };
  let from = 'auto';
  if (detect) {
    try { const d = await detect(text.slice(0, 2000) || cues.slice(0, 20).map((c) => c.text).join(' ')); if (d && d !== 'und') from = d; } catch { /* the translator finds it */ }
  }
  const one = async (s) => {
    if (signal?.aborted) throw new Error('cancelled');
    const r = await translateText(s, from, lang);
    if (r == null) throw new Error('no-translator');
    return r;
  };
  onProgress?.(0, jobs);
  const outPieces = [];
  for (const p of pieces) {
    if (p.keep) { outPieces.push(p.text); continue; }
    outPieces.push(keepEdges(p.text, await one(p.text)));
    step();
  }
  // A transcript's lines keep their times; four at a time.
  const outCues = cues.map((c) => ({ ...c }));
  let next = 0;
  const lane = async () => {
    while (next < cues.length) {
      const i = next++;
      outCues[i].text = cues[i].text.trim() ? keepEdges(cues[i].text, await one(cues[i].text)) : cues[i].text;
      step();
    }
  };
  await Promise.all([lane(), lane(), lane(), lane()].slice(0, Math.max(1, Math.min(4, cues.length))));
  const result = { content: text ? joinPieces(outPieces) : null, cues: cues.length ? outCues : null };
  made.set(keyOf(artifact, lang, text), result);
  if (made.size > MADE_MAX) made.delete(made.keys().next().value);
  return result;
}
