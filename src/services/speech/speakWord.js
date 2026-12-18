/**
 * Speak one word or phrase in a given language — for pronunciation cards.
 *
 *   1. the phone's system voice, IF one for that language is installed
 *      (checked, not assumed: Android speaks nothing, silently, for a
 *      language without voice data — Russian often isn't installed)
 *   2. otherwise the app's speech engine (a speech provider: many languages)
 *   3. otherwise a clear reason — never silence.
 * → { ok: true, via } | { ok: false, reason }
 */
import * as Speech from 'expo-speech';
import { speechService } from '../speechService';
import ttsFileService from '../ttsFileService';
import audioService from '../audioService';
import { startJob } from '../jobs/jobs';

let voicesCache = null;
let cachedAt = 0;
/**
 * The best INSTALLED voice for a language (round 38 B1): network voices
 * ("…-network", needing a download or a connection) and ones marked not
 * installed went silent for Spanish while English (local) worked. Local ones
 * first, then the enhanced quality. Pure — the tests run it.
 */
export function pickVoice(voices, lang) {
  const want = String(lang || '').toLowerCase();
  const all = (voices || []).filter(v => String(v.language || '').toLowerCase().replace('_', '-').split('-')[0] === want);
  if (!all.length) return null;
  const score = (v) => {
    const id = String(v.identifier || v.name || '').toLowerCase();
    let n = 0;
    if (/network/.test(id)) n -= 4;
    if (/notinstalled|not-installed/.test(id) || v.notInstalled) n -= 8;
    if (/local/.test(id)) n += 2;
    if (String(v.quality || '').toLowerCase() === 'enhanced') n += 1;
    return n;
  };
  return [...all].sort((a, b) => score(b) - score(a))[0];
}

async function systemVoiceFor(lang) {
  try {
    // Re-read every minute: a voice the phone just downloaded shows up.
    if (!voicesCache || Date.now() - cachedAt > 60000) { voicesCache = await Speech.getAvailableVoicesAsync(); cachedAt = Date.now(); }
    return pickVoice(voicesCache, lang);
  } catch { return null; }
}

/** The system voice speaks — resolves true once it STARTED, false on an error or silence. */
function speakSystem(text, voice) {
  return new Promise((resolve) => {
    let settled = false;
    const end = (ok) => { if (!settled) { settled = true; clearTimeout(timer); resolve(ok); } };
    const timer = setTimeout(() => end(false), 3500);   // nothing started: no usable voice after all
    Speech.stop();
    Speech.speak(text, {
      language: voice.language,
      // A local voice by its id; otherwise only the language (the phone picks one it has).
      ...(/network/i.test(String(voice.identifier || '')) ? {} : { voice: voice.identifier }),
      rate: 0.9,
      onStart: () => end(true),
      onDone: () => end(true),
      onError: () => end(false),
    });
  });
}

export async function speakWord(text, lang) {
  const l = String(lang || 'en').toLowerCase().split('-')[0];
  const voice = await systemVoiceFor(l);
  if (voice && await speakSystem(text, voice)) {
    return { ok: true, via: 'system', note: `Phone voice · ${voice.language}` };
  }
  if (ttsFileService.supportsFileSynthesis) {
    try {
      // A job, like any synthesis (Jobs shows it; a first use of a voice may
      // take a moment while it loads).
      const job = startJob({ kind: 'tts', title: `Pronunciation: ${text.slice(0, 40)}` });
      const out = await ttsFileService.synthesizeToFile(text, l).catch((e) => { job.fail(e?.message || 'failed'); throw e; });
      job.done({});
      if (out?.uri) {
        audioService.play({ id: `say_${Date.now()}`, uri: out.uri, title: text });
        return { ok: true, via: 'engine', note: `No ${l.toUpperCase()} phone voice — spoken by your speech provider` };
      }
    } catch { /* fall through */ }
  }
  // Last resort: ask the system anyway (some engines speak without listing).
  try { speechService.speak(text, l); } catch { /* ignore */ }
  return { ok: false, needsVoice: true, reason: `No ${l.toUpperCase()} voice on this phone. Add a speech provider (Settings → Providers and machines), or install the language in the phone's text-to-speech settings.` };
}
