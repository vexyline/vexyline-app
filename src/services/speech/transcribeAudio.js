/**
 * TRANSCRIBE A VOICE MESSAGE (round 79) — "Aa" on an audio card turns its recording into text.
 *
 * It goes to a recognition model: the one routed for Speech to text, else a connection with one
 * (Vexyline Cloud's Whisper). The text is kept on the audio's Library entry (`transcript`) when it
 * has one — it shows again after a restart and on synced devices — and in memory for this run
 * otherwise. Nothing is sent anywhere else.
 */
import { appDispatchAction, appGetState } from '../appState';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { recordingConnection, transcribeHosted } from '../llm/transcribe';

const cache = new Map();      // track id → text (this run)
const running = new Map();    // track id → promise

// By the file's hash when it has one (round 83): a synced voice message downloaded again has a new
// address and keeps its text.
export const trackKey = (a) => a?.artifactId || (a?.blob?.hash ? `h:${a.blob.hash}` : null) || a?.uri || null;

// Kept on this device between runs (round 83): a room's voice messages have no Library entry, and
// "transcribe automatically" must not ask again after every start.
const KEPT = 'voice-transcripts.json';
let keptLoaded = false;
function keptFile() {
  // eslint-disable-next-line global-require
  const { File, Paths } = require('expo-file-system');
  return new File(Paths.document, KEPT);
}
function loadKept() {
  if (keptLoaded) return;
  keptLoaded = true;
  try { const f = keptFile(); if (f.exists) for (const [k, v] of Object.entries(JSON.parse(f.textSync()) || {})) if (!cache.has(k)) cache.set(k, v); } catch { /* none yet */ }
}
let keepTimer = null;
function saveKept() {
  clearTimeout(keepTimer);
  keepTimer = setTimeout(() => {
    try {
      const f = keptFile();
      if (!f.exists) f.create();
      f.write(JSON.stringify(Object.fromEntries([...cache.entries()].slice(-2000))));
    } catch { /* next time */ }
  }, 500);
}

/** A transcript already known for this audio (its entry's, or this run's). Pure over the state. */
export function knownTranscript(a, state = appGetState()) {
  const key = trackKey(a);
  if (!key) return null;
  if (a?.transcript) return a.transcript;
  loadKept();
  const art = a?.artifactId ? (state?.notebook?.artifacts || []).find(x => x.id === a.artifactId) : null;
  return art?.transcript || cache.get(key) || null;
}

/** Can this device transcribe a recording at all? */
export const canTranscribe = (state) => !!recordingConnection(state);

/**
 * The text of an audio attachment ({ uri, artifactId? }). Throws { code: 'noProvider' } when no
 * connection can recognise speech, { code: 'empty' } when nothing was heard.
 */
export async function transcribeAudio(a, { lang = null, again = false } = {}) {
  const key = trackKey(a);
  if (!key || !a?.uri) throw Object.assign(new Error('no audio'), { code: 'noAudio' });
  const known = again ? null : knownTranscript(a);
  if (known) return known;
  if (running.has(key)) return running.get(key);
  const connection = recordingConnection();
  if (!connection) throw Object.assign(new Error('no provider'), { code: 'noProvider' });
  const p = (async () => {
    const text = await transcribeHosted(a.uri, { lang, connection });
    if (!text) throw Object.assign(new Error('empty'), { code: 'empty' });
    cache.set(key, text);
    saveKept();
    // A new transcript (round 85: "Transcribe again"): its old translations no longer fit it.
    if (again) { for (const k of [...translated.keys()]) if (k.startsWith(`${key}|`)) translated.delete(k); emit(); }
    if (a.artifactId && (appGetState().notebook?.artifacts || []).some(x => x.id === a.artifactId)) {
      appDispatchAction(patchArtifact({ id: a.artifactId, transcript: text, ...(again ? { transcriptTranslations: {} } : {}) }));
    }
    return text;
  })().finally(() => running.delete(key));
  running.set(key, p);
  return p;
}

// ── Translating a transcript (round 83, asked for) ──
// Into the language you choose — your own by default — and remembered with the audio's entry, per
// language, with the language it was translated FROM (the transcript may be in another language
// than the room's). → { text, from, to }.
const translated = new Map();   // `${key}|${to}` → { text, from, to }

export function knownTranslation(a, to, state = appGetState()) {
  const key = trackKey(a);
  if (!key || !to) return null;
  const art = a?.artifactId ? (state?.notebook?.artifacts || []).find(x => x.id === a.artifactId) : null;
  return art?.transcriptTranslations?.[to] || translated.get(`${key}|${to}`) || null;
}

/** Every translation of this audio's transcript known here, in the order they were made. */
export function translationsOf(a, state = appGetState()) {
  const key = trackKey(a);
  if (!key) return [];
  const art = a?.artifactId ? (state?.notebook?.artifacts || []).find(x => x.id === a.artifactId) : null;
  const out = new Map(Object.entries(art?.transcriptTranslations || {}));
  for (const [k, v] of translated) if (k.startsWith(`${key}|`) && !out.has(v.to)) out.set(v.to, v);
  return [...out.values()].filter(r => r && r.text);
}

// Being translated right now (round 85): the bubble shows a globe and a spinner, as a text message
// does — the message menu's Translate… gave no sign of working.
const shown = new Map();   // track key → language shown in the bubble ('orig': the transcript)
const shownSubs = new Set();
const working = new Map();   // track key → language
export const translatingOf = (a) => working.get(trackKey(a)) || null;
const emit = () => shownSubs.forEach(f => { try { f(); } catch { /* */ } });

export async function translateTranscript(a, to) {
  const key = trackKey(a);
  if (!key || !knownTranscript(a)) throw Object.assign(new Error('no transcript'), { code: 'noTranscript' });
  const have = knownTranslation(a, to);
  if (have) return have;
  working.set(key, to);
  emit();
  try { return await translateNow(a, key, to); } finally { working.delete(key); emit(); }
}

async function translateNow(a, key, to) {
  const text = knownTranscript(a);
  // eslint-disable-next-line global-require
  const { translate, detectLanguage } = require('../translationService');
  const from = String((await detectLanguage(text).catch(() => null)) || 'auto').split('-')[0];
  if (from === to) return { text, from, to };
  // Why it failed, from the provider (round 85: the web said only "is translation set up?").
  let why = null;
  const out = await translate(text, from, to, null, { noQueue: true, onError: (m) => { why = m; } });
  if (!out) throw Object.assign(new Error(why || 'not translated'), { code: 'failed', detail: why });
  const r = { text: out, from, to };
  translated.set(`${key}|${to}`, r);
  const art = a.artifactId ? (appGetState().notebook?.artifacts || []).find(x => x.id === a.artifactId) : null;
  if (art) appDispatchAction(patchArtifact({ id: art.id, transcriptTranslations: { ...(art.transcriptTranslations || {}), [to]: r } }));
  return r;
}

// Which translation a voice message shows (round 83): the message menu's Translate… picks a language
// for its transcript; the bubble shows that one.
export const shownTranslation = (a) => shown.get(trackKey(a)) || null;
export function onShownTranslation(fn) { shownSubs.add(fn); return () => shownSubs.delete(fn); }
/** Show this language's translation in the bubble ('orig' for the transcript itself). */
export function setShownTranslation(a, lang) { const k = trackKey(a); if (k) { shown.set(k, lang); emit(); } }

/** The voice recording of a message that has a transcript (null when none). */
export function transcribedAudioOf(message, state = appGetState()) {
  const list = (message?.attachments || []).filter(x => x?.type === 'audio');
  return list.find(x => knownTranscript(x, state)) || null;
}

/** The message menu's Translate… on a voice message: its transcript, into `to`, shown in the bubble. */
export async function translateVoiceMessage(message, to) {
  const a = transcribedAudioOf(message);
  if (!a) throw Object.assign(new Error('no transcript'), { code: 'noTranscript' });
  shown.set(trackKey(a), to);   // the bubble turns to it at once, with its spinner
  emit();
  return translateTranscript(a, to);
}

// ── Transcribed by itself (round 83) ──
/** Does this room transcribe voice messages as they come (its own choice, else Settings → Rooms)? Pure — tested. */
export function autoTranscribeOn(state, roomId) {
  const room = (state?.rooms?.rooms || []).find(r => r.id === roomId) || (state?.rooms?.activeRoom?.id === roomId ? state.rooms.activeRoom : null);
  const own = room?.settings?.transcribeVoice;
  return typeof own === 'boolean' ? own : !!state?.ui?.defaultTranscribeVoice;
}
/** Only a voice message of the last day — an old one scrolled past is not sent off. Pure — tested. */
export const shouldAutoTranscribe = (sentAt, now = Date.now()) => {
  const at = Date.parse(sentAt || '');
  return !!at && now - at < 24 * 3600 * 1000;
};

/** "Transcribe again" (round 85, asked for): a fresh transcript — another model, a better take. */
export const transcribeAgain = (a) => transcribeAudio(a, { again: true });

/** The voice recording of a message (transcribed or not). */
export const voiceAudioOf = (message) => (message?.attachments || []).find(x => x?.type === 'audio' && x.uri) || null;
