/**
 * SETTINGS SEARCH (round 58) — local, instant, no model: the words of every
 * Settings page, section and row (src/generated/settingsIndex.js) in the app's
 * language first and in English as well, so a query in either finds it.
 *
 * Algorithmic "intelligence":
 *   - accents and case ignored ("idioma" = "Idioma", "notificación" = "notificacion")
 *   - every word of the query must match something (AND), in any order
 *   - a word matches whole, as the start of a word ("notif"), inside one, or
 *     with one typo (two for long words: "notifcations", "lenguage")
 *   - synonyms people use for the same thing ("dark mode" → Theme, "password"
 *     → PIN, "api key" → Providers, "space" → Data and storage…)
 *   - the row's name counts more than its page or hint; the app's language
 *     slightly more than English
 *
 * Pure — tested.
 */

export const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const words = (s) => normalize(s).split(' ').filter(Boolean);

// What people type → words that are in the settings (English).
const SYNONYMS = {
  dark: ['theme'], light: ['theme'], colour: ['theme'], color: ['theme'], mode: ['theme'], look: ['appearance'],
  password: ['pin', 'lock', 'secrets'], passcode: ['pin'], fingerprint: ['pin', 'lock'], biometric: ['pin', 'lock'], lock: ['pin'],
  key: ['providers', 'secrets', 'keys'], api: ['providers', 'keys'], token: ['secrets', 'keys'], openai: ['providers'], anthropic: ['providers'], gemini: ['providers'],
  storage: ['data'], space: ['data', 'storage'], cache: ['data', 'clean'], memory: ['data', 'storage'], disk: ['data'], delete: ['clean', 'data'],
  push: ['notifications'], alert: ['notifications'], alerts: ['notifications'], sound: ['notifications'], ring: ['calls', 'notifications'],
  voice: ['read', 'aloud', 'speech', 'mic'], speak: ['read', 'aloud', 'speech'], tts: ['speech', 'aloud'], microphone: ['mic'], listen: ['aloud'],
  translate: ['translation'], translator: ['translation'], language: ['language', 'speak', 'translate'], idiom: ['language'],
  ai: ['models', 'providers', 'assistants'], llm: ['models', 'providers'], model: ['models'], offline: ['models', 'device'],
  vpn: ['proxies'], proxy: ['proxies'], tor: ['proxies'],
  sync: ['connections', 'devices', 'hosts'], host: ['connections'], cloud: ['connections'], backup: ['connections', 'sync'],
  phone: ['devices'], tablet: ['devices'], computer: ['devices'], qr: ['devices', 'link'],
  nsfw: ['mature'], adult: ['mature'], private: ['private'], public: ['private'],
  version: ['about', 'build'], build: ['about'], update: ['about', 'version'],
  tools: ['mcp'], plugin: ['mcp'], members: ['members', 'people'], invite: ['invites'], ban: ['bans'], permission: ['roles', 'permissions'],
  secret: ['secrets'], account: ['profile'], name: ['profile'], avatar: ['profile', 'picture'],
};

/** Edit distance up to `max` (else max + 1). */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** How well one query word matches one text's words: 0 none … 4 whole word. */
function wordScore(q, textWords) {
  let best = 0;
  for (const w of textWords) {
    if (w === q) return 4;
    if (w.startsWith(q) && q.length >= 2) best = Math.max(best, 3);
    else if (q.length >= 3 && w.includes(q)) best = Math.max(best, 2);
    else if (q.length >= 4 && w.length >= 3) {
      const d = editDistance(q, w.length > q.length + 2 ? w.slice(0, q.length + 1) : w, q.length >= 7 ? 2 : 1);
      if (d <= (q.length >= 7 ? 2 : 1)) best = Math.max(best, 1.5);
    }
  }
  return best;
}

const FIELDS = [['title', 3], ['section', 1.2], ['page', 1.5], ['hint', 1]];

/**
 * The texts of an entry: in the app's language (`t(key, english)`) and in
 * English. → { title: [words…], … } for both.
 */
function textsOf(e, t) {
  const local = {};
  const en = {};
  for (const [f] of FIELDS) {
    const v = e[f];
    if (!v) continue;
    en[f] = words(v[1]);
    const tr = t ? t(v[0], v[1]) : v[1];
    local[f] = tr && tr !== v[1] ? words(tr) : null;
  }
  return { local, en };
}

/** One query word against an entry → its best weighted score (0: not found). */
function scoreWord(q, texts) {
  let best = 0;
  for (const [f, weight] of FIELDS) {
    const l = texts.local[f] ? wordScore(q, texts.local[f]) * weight * 1.1 : 0;
    const e = texts.en[f] ? wordScore(q, texts.en[f]) * weight : 0;
    best = Math.max(best, l, e);
  }
  return best;
}

/**
 * Search. `scope`: 'app' (your settings) or 'server' (inside a server).
 * → [{ entry, score }] best first, at most `limit`.
 */
export function searchSettings(query, index, { t, scope = 'app', limit = 30 } = {}) {
  const qs = words(query);
  if (!qs.length) return [];
  const out = [];
  for (const e of index) {
    if (e.scope !== 'both' && e.scope !== scope) continue;
    const texts = textsOf(e, t);
    let total = 0;
    let ok = true;
    for (const q of qs) {
      let s = scoreWord(q, texts);
      if (!s && SYNONYMS[q]) {
        // A synonym counts a little less than the word itself.
        for (const syn of SYNONYMS[q]) s = Math.max(s, scoreWord(syn, texts) * 0.8);
      }
      if (!s) { ok = false; break; }
      total += s;
    }
    if (!ok) continue;
    // A page itself is a good answer for a short query; a row for a precise one.
    if (e.page === null) total += qs.length === 1 ? 1.5 : 0;
    out.push({ entry: e, score: total });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit);
}

/** "Page › Section" under a result (in the app's language). */
export function whereOf(e, t) {
  const tt = (v) => (v ? (t ? t(v[0], v[1]) : v[1]) : null);
  return [tt(e.page), tt(e.section)].filter(Boolean).join(' › ');
}
