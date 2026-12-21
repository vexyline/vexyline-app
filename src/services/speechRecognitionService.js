/**
 * Speech Recognition Service
 *
 * __DEV__ = true  (Expo Go, metro)    → realistic word-by-word simulation
 * __DEV__ = false (run:android / EAS) → real on-device STT via expo-speech-recognition
 *
 * Zero code changes needed between environments. Just build.
 */

const VOICE_LOCALE = {
  en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE',
  pt: 'pt-PT', it: 'it-IT', ru: 'ru-RU', zh: 'zh-CN',
  ja: 'ja-JP', ko: 'ko-KR', ar: 'ar-SA', hi: 'hi-IN',
  tr: 'tr-TR', pl: 'pl-PL', nl: 'nl-NL', uk: 'uk-UA',
  sv: 'sv-SE', da: 'da-DK', fi: 'fi-FI', cs: 'cs-CZ',
};

const DEMO = {
  en: ['Hello, how are you today?', 'Can we meet tomorrow at noon?', 'Where is the nearest pharmacy?', 'I would like to order some food please.', 'What time does the train leave?', 'The weather is really nice today.'],
  es: ['Hola, ¿cómo estás hoy?', '¿Podemos reunirnos mañana al mediodía?', '¿Dónde está la farmacia más cercana?', 'Me gustaría pedir algo de comer, por favor.'],
  ru: ['Привет, как ты сегодня?', 'Можем встретиться завтра в полдень?', 'Где ближайшая аптека?', 'Я хотел бы заказать еду, пожалуйста.'],
  fr: ["Bonjour, comment allez-vous aujourd'hui?", 'Pouvons-nous nous rencontrer demain à midi?', 'Où est la pharmacie la plus proche?'],
  de: ['Hallo, wie geht es dir heute?', 'Können wir uns morgen mittag treffen?', 'Wo ist die nächste Apotheke?'],
  zh: ['你好，你今天怎么样？', '我们明天中午能见面吗？'],
  ja: ['こんにちは、今日はお元気ですか？', '明日のお昼に会えますか？'],
  pt: ['Olá, como você está hoje?', 'Podemos nos encontrar amanhã ao meio-dia?'],
  it: ['Ciao, come stai oggi?', 'Possiamo incontrarci domani a mezzogiorno?'],
  ar: ['مرحبا، كيف حالك اليوم؟', 'هل يمكننا الالتقاء غداً في الظهر؟'],
};

let _onPartial = null;
let _onFinal   = null;
let _onError   = null;
let _running   = false;
let _simTimer  = null;
let _realSTT   = null;
let _built     = '';        // what we've heard so far — flushed on stop
let _finalTimer = null;     // watchdog: native stop() that never reports

const FINAL_TIMEOUT_MS = 1500;

/**
 * Round 177 — "voice mode faster with the phone's built-in speech recognition": on a phone the system's
 * own recogniser is the first choice (words appear while you speak, nothing is uploaded and waited
 * for). Only phones: the web has its own path.
 */
export function phoneRecognizer(os = require('react-native').Platform.OS) {
  return os !== 'web' && nativeAvailable();
}

/** The phone's language for its recogniser when the room hears "any language": 'es-CL', 'en-US'… */
export function phoneLocale(fallback = 'en-US') {
  try {
    const tag = require('expo-localization').getLocales?.()[0]?.languageTag;
    return tag || fallback;
  } catch { return fallback; }
}

/** Native availability, not __DEV__. A dev client HAS the module. */
function nativeAvailable() {
  try {
    const m = require('expo-speech-recognition');
    return !!(m?.ExpoSpeechRecognitionModule || m?.default);
  } catch { return false; }
}

function emitFinal(text) {
  if (_finalTimer) { clearTimeout(_finalTimer); _finalTimer = null; }
  _running = false;
  _realSTT = null;
  const out = text ?? _built;
  _built = '';
  _onFinal?.(out);
}

export function setCallbacks({ onPartial, onFinal, onError }) {
  _onPartial = onPartial;
  _onFinal   = onFinal;
  _onError   = onError;
}

// ── Simulation ────────────────────────────────────────────────────────────────
function runSimulation(sourceLang) {
  const sentences = DEMO[sourceLang] || DEMO.en;
  const sentence  = sentences[Math.floor(Math.random() * sentences.length)];
  const words     = sentence.split(' ');
  let built = '';
  let i = 0;

  const tick = () => {
    if (!_running) return;
    if (i < words.length) {
      built = built ? `${built} ${words[i]}` : words[i];
      i++;
      _built = built;                 // ← so stop() can flush it
      _onPartial?.(built);
      const delay = i === 1 ? 420 : 140 + Math.random() * 140;
      _simTimer = setTimeout(tick, delay);
    } else {
      _running = false;
      _onFinal?.(built);
    }
  };

  _simTimer = setTimeout(tick, 500);
}

// ── Public API ────────────────────────────────────────────────────────────────
// Round 178: no default language — `undefined` ("any language") used to become 'en' here, so the
// phone's recogniser heard US English instead of the phone's own language.
export async function startRecognition(sourceLang = null, { provider = true } = {}) {
  if (_running) return;
  _running = true;
  _built = '';

  if (!nativeAvailable()) { runSimulation(sourceLang || 'en'); return; }

  const { startRealSTT } = require('./realSTT');
  _realSTT = startRealSTT(
    sourceLang || 'en',
    // Round 177: "any language" → the phone's own language (it was always US English).
    (sourceLang && VOICE_LOCALE[sourceLang]) || (sourceLang ? `${sourceLang}` : phoneLocale()),
    (text) => { _built = text || _built; _onPartial?.(text); },
    (text) => { if (_realSTT || _finalTimer) emitFinal(text); },   // once per recording
    (err) => {
      if (err === 'native-unavailable' && provider) { _running = true; runSimulation(sourceLang || 'en'); return; }
      _running = false; _realSTT = null;
      _onError?.(err);
    },
    { provider },
  );
}

export function stopRecognition() {
  if (!_running) return;
  clearTimeout(_simTimer); _simTimer = null;

  if (_realSTT) {
    try { _realSTT.stop(); } catch {}
    // Some recognizers never report a result for a very short utterance.
    // With a provider the recording is uploaded after stop: wait for it longer.
    _finalTimer = setTimeout(() => emitFinal(_built), _realSTT.hosted ? 25000 : FINAL_TIMEOUT_MS);
    return;                                  // the real onFinal wins if it arrives
  }
  emitFinal(_built);                          // simulation: flush what we built
}

export function abortRecognition() {
  _running = false;
  clearTimeout(_simTimer); _simTimer = null;
  if (_finalTimer) { clearTimeout(_finalTimer); _finalTimer = null; }
  try { _realSTT?.stop(); } catch {}
  _realSTT = null;
  _built = '';
  _onPartial = null; _onFinal = null; _onError = null;
}
