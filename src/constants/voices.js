/**
 * Kokoro voice registry.
 *
 * SHAPE (react-native-executorch 0.9.x): each accessor under
 * `models.text_to_speech.kokoro.<lang>.<name>` returns a COMPLETE
 * TextToSpeechModelConfig — model + voice + phonemizer in one object. From the
 * library's own registry source:
 *
 *   "TTS presets bundle model + voice + phonemizer in a single config; they
 *    don't share the { modelName: string } shape of the rest of the registry"
 *
 * So it is passed FLAT:
 *
 *   useTextToSpeech(models.text_to_speech.kokoro.en_us.heart())    ✅
 *   useTextToSpeech({ model: models.text_to_speech.kokoro.en_us.heart() })  ❌
 *
 * The second form nests the preset under `model` and leaves `voice` undefined,
 * which fails at load with:
 *
 *   [ET] Load failed: Cannot read property 'taggerSource' of undefined
 *
 * (`taggerSource` is on the voice's Kokoro extras.) Same error if you hand-build
 * `{ model: KOKORO_STANDARD, voice: KOKORO_... }` — that's the 0.8.x API, where
 * model and voice were separate exports.
 *
 * ONE LANGUAGE IS RESIDENT at a time; everything else falls back to
 * expo-speech. A second language means a second resident model (~329 MB), so
 * that stays a deliberate opt-in.
 */
import { models } from 'react-native-executorch';

const K = models?.text_to_speech?.kokoro;

/** Skip anything this version doesn't ship instead of crashing at import. */
// A voice runs on the resident Kokoro model for its language (~329 MB, see
// above), shared by every voice of that language; the voice itself is a
// small style file. `mb` is the download a first voice of a language costs.
const KOKORO_MB = 329;
const v = (id, lang, region, gender, label, path) => {
  const factory = path();
  return factory ? { id, lang, region, gender, label, factory, mb: KOKORO_MB, sizeShared: true } : null;
};

export const VOICES = [
  v('en_us.heart',   'en', 'US', 'female', 'Heart',   () => K?.en_us?.heart),
  v('en_us.river',   'en', 'US', 'female', 'River',   () => K?.en_us?.river),
  v('en_us.sarah',   'en', 'US', 'female', 'Sarah',   () => K?.en_us?.sarah),
  v('en_us.adam',    'en', 'US', 'male',   'Adam',    () => K?.en_us?.adam),
  v('en_us.michael', 'en', 'US', 'male',   'Michael', () => K?.en_us?.michael),
  v('en_gb.emma',    'en', 'GB', 'female', 'Emma',    () => K?.en_gb?.emma),
  v('en_gb.daniel',  'en', 'GB', 'male',   'Daniel',  () => K?.en_gb?.daniel),
  v('es.dora',       'es', 'ES', 'female', 'Dora',    () => K?.es?.dora),
  v('es.alex',       'es', 'ES', 'male',   'Alex',    () => K?.es?.alex),
  v('fr.siwis',      'fr', 'FR', 'female', 'Siwis',   () => K?.fr?.siwis),
  v('it.sara',       'it', 'IT', 'female', 'Sara',    () => K?.it?.sara),
  v('it.nicola',     'it', 'IT', 'male',   'Nicola',  () => K?.it?.nicola),
  v('pt.dora',       'pt', 'PT', 'female', 'Dora',    () => K?.pt?.dora),
  v('pt.santa',      'pt', 'PT', 'male',   'Santa',   () => K?.pt?.santa),
  v('hi.alpha',      'hi', 'IN', 'female', 'Alpha',   () => K?.hi?.alpha),
  v('hi.omega',      'hi', 'IN', 'male',   'Omega',   () => K?.hi?.omega),
  v('de.anna',       'de', 'DE', 'female', 'Anna',    () => K?.de?.anna),
  v('pl.mateusz',    'pl', 'PL', 'male',   'Mateusz', () => K?.pl?.mateusz),
].filter(Boolean);

export const DEFAULT_VOICE_ID = 'en_us.heart';

export const getVoice = (id) =>
  VOICES.find(x => x.id === id) ||
  VOICES.find(x => x.id === DEFAULT_VOICE_ID) ||
  VOICES[0];

const base = (lang) => String(lang || '').toLowerCase().split(/[-_]/)[0];

export const voicesForLang = (lang) => VOICES.filter(x => x.lang === base(lang));
export const TTS_LANGS = [...new Set(VOICES.map(x => x.lang))];

/** Best voice for a language, keeping the user's gender preference if possible. */
export function pickVoiceForLang(lang, currentId) {
  const candidates = voicesForLang(lang);
  if (!candidates.length) return null;
  const current = getVoice(currentId);
  return candidates.find(x => x.gender === current?.gender) || candidates[0];
}

/** Log the shape the installed version actually exposes. */
export function debugVoiceRegistry() {
  if (__DEV__) console.log('[voices] kokoro keys:', K ? Object.keys(K) : 'MISSING');
  if (__DEV__) console.log('[voices] usable:', VOICES.length, 'of 18');
  try {
    if (__DEV__) console.log('[voices] sample preset:', JSON.stringify(getVoice()?.factory?.(), null, 2));
  } catch (e) {
    if (__DEV__) console.log('[voices] preset threw:', e.message);
  }
}
