/**
 * Which language is this text in — per sentence, so mixed text can be routed
 * to the right voice.
 *
 *   detectLanguage(text) → { lang, confidence }      ISO 639-1, or null
 *   splitByLanguage(text, { fallback }) → [{ lang, text }]  runs, in order
 *
 * Scripts first (Devanagari → hi, Cyrillic → ru, kana → ja, Han → zh,
 * Hangul → ko, Arabic → ar, Greek → el, Hebrew → he), then, for Latin text,
 * common-word and diacritic scoring over en es fr it pt de pl nl. Short or
 * uncertain sentences inherit their neighbour's language: "OK." inside a
 * Spanish paragraph is Spanish. No dictionary download, no network.
 */
const STOP = {
  en: 'the and is are was were of to in that it for on with as you this be have not but at by from they we his her or an will would there what which their has had been can if do does he she i me my him them our your said know nothing about who when where why how just very so because then than into over out up',
  es: 'el la los las de que y en un una es por con para no se lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante estos yo tú él ella usted qué dijo sé nada señor bueno gracias está son fue era',
  fr: 'le la les de des et est un une que qui dans pour pas sur au aux avec ce cette il elle nous vous ils sont ne se plus par mais ou comme été être avoir leur fait tout',
  it: 'il lo la gli le di che e è un una per non con si da del della dei sono ma come anche più questo questa nel nella alla era essere hanno ha loro tutto',
  pt: 'o a os as de que e é um uma para com não do da dos das em no na por mais se como mas foi ao são seu sua ou ele ela isso também já está muito',
  de: 'der die das und ist nicht ein eine zu den mit von sich auf für im dem des es sie ich wir ihr aber auch als wie noch wird sind hat bei oder nur',
  pl: 'i w z na nie się jest to że do o jak ale co tak od po za przez już tylko jego jej są był była może bardzo ten ta te czy dla oraz',
  nl: 'de het een en van is dat op te in niet zijn met voor die er maar ook als bij aan om nog wel dan heeft worden deze wordt',
};
const STOPSETS = Object.fromEntries(Object.entries(STOP).map(([k, v]) => [k, new Set(v.split(' '))]));
const MARKS = {
  es: /[ñ¿¡]/g, pl: /[łżśąęćńź]/g, pt: /[ãõ]/g, de: /[ßäöü]/g,
  fr: /[èêëàâîïôûùœç]/g, it: /[àèéìòù]/g, nl: /\bij\b/g,
};
const SCRIPTS = [
  ['hi', /[\u0900-\u097F]/g], ['ru', /[\u0400-\u04FF]/g], ['ja', /[\u3040-\u30FF]/g],
  ['ko', /[\uAC00-\uD7AF]/g], ['zh', /[\u4E00-\u9FFF]/g], ['ar', /[\u0600-\u06FF]/g],
  ['el', /[\u0370-\u03FF]/g], ['he', /[\u0590-\u05FF]/g],
];

export function detectLanguage(text = '') {
  const s = String(text);
  // No \p{L}: Unicode property escapes aren't guaranteed on Hermes.
  const letters = (s.match(/[A-Za-z\u00C0-\uFFFF]/g) || []).length || 1;
  for (const [lang, re] of SCRIPTS) {
    const n = (s.match(re) || []).length;
    if (n / letters > 0.3) {
      // Round 124: Persian is written in Arabic letters — its own letters (پ چ ژ گ, Persian ی and ک) tell them apart.
      const which = lang === 'zh' && /[\u3040-\u30FF]/.test(s) ? 'ja' : lang === 'ar' && /[\u067E\u0686\u0698\u06AF\u06CC\u06A9]/.test(s) ? 'fa' : lang;
      return { lang: which, confidence: Math.min(1, n / letters) };
    }
  }
  const words = s.toLowerCase().match(/[a-zà-ÿąćęłńóśźżß]+/g) || [];
  if (!words.length) return { lang: null, confidence: 0 };
  const score = {};
  for (const [lang, set] of Object.entries(STOPSETS)) {
    let n = 0;
    for (const w of words) if (set.has(w)) n += 1;
    score[lang] = n + 2 * (s.toLowerCase().match(MARKS[lang] || /$^/g) || []).length;
  }
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const [best, top] = ranked[0];
  const second = ranked[1]?.[1] || 0;
  if (!top) return { lang: null, confidence: 0 };
  // Confidence: how clearly the best beats the runner-up, and on how much evidence.
  // Two clear hits are enough for a short sentence.
  const confidence = Math.min(1, ((top - second) / top) * Math.min(1, top / 2));
  return { lang: best, confidence };
}

/** Sentences (keeping their punctuation), without regex lookbehind (Hermes). */
function sentences(text) {
  const out = [];
  const re = /[^.!?…\n]+(?:[.!?…]+["'”»)\]]*|\n+|$)/g;
  let m;
  while ((m = re.exec(text))) {
    if (!m[0]) { re.lastIndex += 1; continue; }
    out.push(m[0]);
    if (re.lastIndex >= text.length) break;
  }
  return out.length ? out : [text];
}

export function splitByLanguage(text, { fallback = 'en', minConfidence = 0.35 } = {}) {
  const whole = detectLanguage(text);
  const base = whole.confidence >= 0.2 && whole.lang ? whole.lang : fallback;
  const parts = sentences(String(text || '')).map((sn) => {
    const words = (sn.match(/\S+/g) || []).length;
    const d = detectLanguage(sn);
    // Sure: enough words and confidence — or a short sentence with a
    // decisive signal ("Buenas noches, señor." has ñ).
    const sure = d.lang && ((words >= 4 && d.confidence >= minConfidence) || (words >= 2 && d.confidence >= 0.6));
    return { text: sn, lang: sure ? d.lang : null };
  });
  // Unsure sentences inherit the nearest sure one: the previous, or — at the
  // start — the next. The whole text's guess is used only if none is sure.
  const firstSure = parts.find(p => p.lang)?.lang || base;
  let prev = null;
  parts.forEach((p) => { if (p.lang) prev = p.lang; else p.lang = prev || firstSure; });
  const runs = [];
  parts.forEach((p) => {
    const last = runs[runs.length - 1];
    if (last && last.lang === p.lang) last.text += p.text;
    else runs.push({ lang: p.lang, text: p.text });
  });
  return runs.filter(r => r.text.trim());
}
