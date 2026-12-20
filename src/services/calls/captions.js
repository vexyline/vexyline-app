/**
 * LIVE CAPTIONS IN A CALL (round 86, asked for — "real time, as fast as possible, optimized").
 *
 * Turned on for the whole call by anyone in it (`call.captions`). Then EACH device writes down only
 * its own microphone — the clearest sound, and nobody's audio leaves the call — with the Speech to
 * text it has (Vexyline Cloud's, or the one routed), and sends the words (`call.caption`); the host
 * relays them to the others and keeps nothing.
 *
 * Fast and cheap: the microphone's loudness says when someone speaks (nothing is sent in silence);
 * a line grows every 1.5 s while they talk and is finished at the pause (or after 10 s, at its
 * quietest moment) — `captionPlan`. Each line is translated, once finished, into YOUR language when
 * it is in another one.
 *
 *   setCallCaptions(localRoomId, on)           everyone's captions on / off
 *   onCaption(localRoomId, d)                  a line from the host
 *   useCaptions(localRoomId) → [{ key, name, text, final, translated, mine }]
 *   syncCaptionEngine(localRoomId, { on, mic }) the call screen keeps this device's writer in step
 */
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { captionPlan, CAPTION_EVERY_MS } from '../speech/livePlan';
import { encodeWav } from '../../utils/wav';
import { upsertLine } from './captionLines';
import { isPrivateRoom } from '../e2e/privacy';

const lines = new Map();    // localRoomId → [{ key, from, name, id, text, final, lang, translated, at, mine }]
const subs = new Set();
const NONE = [];
const emit = () => subs.forEach(l => { try { l(); } catch { /* */ } });

export function useCaptions(localRoomId) {
  return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => lines.get(localRoomId) || NONE);
}
export const captionsOf = (localRoomId) => lines.get(localRoomId) || NONE;
export function clearCaptions(localRoomId) { if (lines.delete(localRoomId)) emit(); }

function put(localRoomId, line) {
  lines.set(localRoomId, upsertLine(lines.get(localRoomId) || NONE, line));
  emit();
}

/** A line from someone else in the call. */
export function onCaption(localRoomId, d) {
  if (!d?.id || typeof d.text !== 'string') return;
  const key = `${d.from}:${d.fromDevice || ''}:${d.id}`;
  put(localRoomId, { key, from: d.from, name: d.name || null, id: d.id, text: d.text, final: !!d.final, lang: d.lang || null, at: Date.now(), mine: false });
  if (d.final && d.text.trim()) translateLine(localRoomId, key, d.text, d.lang);
}

async function translateLine(localRoomId, key, text, lang) {
  try {
    // eslint-disable-next-line global-require
    const { store } = require('../../store');
    const ui = store.getState().ui || {};
    if (ui.captionsTranslate === false) return;
    const mine = String(ui.defaultTargetLang || ui.appLanguage || 'en').split('-')[0];
    if (lang && String(lang).split('-')[0] === mine) return;
    // eslint-disable-next-line global-require
    const { translate } = require('../translationService');
    const out = await translate(text, lang || 'auto', mine, null, { noQueue: true });
    if (out && out.trim() && out.trim() !== text.trim()) put(localRoomId, { key, translated: out.trim() });
  } catch { /* the line stays as it was said */ }
}

/** Everyone's captions on / off (anyone in the call). */
export async function setCallCaptions(localRoomId, on) {
  // eslint-disable-next-line global-require
  const { syncedRoom } = require('../server/roomSync');
  const x = syncedRoom(localRoomId);
  if (!x) throw Object.assign(new Error('not connected'), { code: 'network' });
  await x.conn.request('call.captions', { room: x.roomId, on: !!on });
}

// ── this device's writer ────────────────────────────────────────────────
let W = null;   // { localRoomId, chunks, levels, seg, sent, lineNo, busy, timer, stop, quiet }
const RATE = 16000;
const CHUNK = RATE / 10;   // 100 ms

/** The call screen calls this whenever captions or the microphone change. */
// A phone: the call holds the microphone (react-native-webrtc gives no sound to the app), and a second
// recorder beside it can silence you in the call — so phones caption only what they receive for now.
export const NATIVE_WRITER = false;
let toldPhone = false;

export function syncCaptionEngine(localRoomId, { on, mic }) {
  const want = !!(on && mic && localRoomId);
  if (!want) { stopWriter(); return; }
  if (W?.localRoomId === localRoomId) return;
  if (Platform.OS !== 'web' && !NATIVE_WRITER) {
    if (!toldPhone) {
      toldPhone = true;
      // eslint-disable-next-line global-require
      const { notify } = require('../../ui/notifyStore');
      // eslint-disable-next-line global-require
      const { t } = require('../../i18n');
      notify({ kind: 'info', icon: 'type', text: t('call.captions.phone', 'You see everyone\'s captions here; your own words are captioned when you call from the web app (a phone\'s call holds the microphone).') });
    }
    return;
  }
  stopWriter();
  startWriter(localRoomId).catch((e) => { console.warn('[captions]', e?.message); stopWriter(); });
}

function stopWriter() {
  const w = W;
  W = null;
  if (!w) return;
  clearInterval(w.timer);
  try { w.stop?.(); } catch { /* */ }
}

function pushPcm(w, pcm) {
  // In 100 ms chunks, each with its loudness.
  w.buf = w.buf ? concat(w.buf, pcm) : pcm;
  while (w.buf.length >= CHUNK) {
    const c = w.buf.slice(0, CHUNK);
    w.buf = w.buf.slice(CHUNK);
    w.chunks.push(c);
    w.levels.push(pcmLevel(c));
  }
}
/** Loudness 0..1 of a chunk — the same scale as the voice recorder's (speech/voiceNoteCapture). */
function pcmLevel(pcm) {
  if (!pcm?.length) return 0;
  let sum = 0;
  for (let i = 0; i < pcm.length; i += 2) sum += pcm[i] * pcm[i];
  return Math.max(0, Math.min(1, Math.sqrt(sum / Math.ceil(pcm.length / 2)) * 6));
}
const concat = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
/** base64 16-bit little-endian PCM → Float32 in [-1, 1] (the Linux app's microphone tap). Pure — tested. */
export function pcm16(b64) {
  const bin = globalThis.atob ? globalThis.atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const out = new Float32Array(bin.length >> 1);
  for (let i = 0; i < out.length; i += 1) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 0x8000) v -= 0x10000;
    out[i] = v / 32768;
  }
  return out;
}

async function startWriter(localRoomId) {
  // eslint-disable-next-line global-require
  const { transcriptionConnection, recordingConnection } = require('../llm/transcribe');
  if (!transcriptionConnection() && !recordingConnection()) {
    // eslint-disable-next-line global-require
    const { notify } = require('../../ui/notifyStore');
    // eslint-disable-next-line global-require
    const { t } = require('../../i18n');
    notify({ kind: 'info', icon: 'type', text: t('call.captions.noStt', 'Your words are not captioned: nothing here turns speech into text — sign in to Vexyline Cloud or set Speech to text in Routing') });
    return;
  }
  const w = { localRoomId, chunks: [], levels: [], seg: 0, sent: 0, lineNo: 0, busy: false, buf: null, stop: null, started: Date.now() };
  W = w;
  // eslint-disable-next-line global-require
  const { nativeCallsAvailable } = require('../../platform/desktop/nativeRtc');
  if (Platform.OS === 'web' && nativeCallsAvailable()) {
    // Round 139: the Linux app — its microphone lives in the Rust engine (no web audio track to read):
    // the engine's own cleaned microphone, 16 kHz, through the same tap voice messages use.
    // eslint-disable-next-line global-require
    const { invoke, channel } = require('../../platform/desktop');
    const ch = channel((b64) => { if (W === w) pushPcm(w, pcm16(b64)); });
    let id = null;
    try { id = await invoke('rec_start', { rate: RATE, chunk: CHUNK, onData: ch }); } catch { if (W === w) W = null; return; }
    w.stop = () => { if (id != null) invoke('rec_stop', { id }).catch(() => {}); };
    if (W !== w) { w.stop(); return; }
  } else if (Platform.OS === 'web') {
    // eslint-disable-next-line global-require
    const { micTrack } = require('./mediaEngine');
    const track = micTrack();
    if (!track) { W = null; return; }
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    const ctx = new Ctx({ sampleRate: RATE });
    const src = ctx.createMediaStreamSource(new globalThis.MediaStream([track]));
    const node = ctx.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = (ev) => { if (W === w) pushPcm(w, Float32Array.from(ev.inputBuffer.getChannelData(0))); };
    src.connect(node); node.connect(ctx.destination);
    w.stop = () => { try { node.disconnect(); src.disconnect(); ctx.close(); } catch { /* */ } };
  } else {
    // A phone: not yet — see NATIVE_WRITER (a native hook on WebRTC's audio is the way).
    W = null;
    return;
  }
  w.timer = setInterval(() => { tick(w).catch(() => {}); }, CAPTION_EVERY_MS);
}

/**
 * Round 138 ("it shows this weird text even though they were speaking Spanish … 'Hitt verð oft.'"):
 * speech-to-text models make words up from very short or nearly silent pieces, in random languages.
 * So: a piece is written down only with enough actual speech in it (MIN_VOICED × 100 ms); the
 * language is given to the model — the one you set for speech, else the one your last lines were in;
 * and the phrases these models invent from silence are dropped. Pure parts tested.
 */
export const MIN_VOICED = 7;
export function voicedIn(levels, from, to, speech = 0.05) {
  let n = 0;
  for (let i = from; i < to && i < levels.length; i++) if (levels[i] >= speech) n += 1;
  return n;
}
const INVENTED = /^(?:[.\s…♪*-]*|thank you\.?|thanks for watching!?|thank you for watching\.?|please subscribe\.?|subtitles? by .*|amara\.org.*|you|bye\.?|gracias\.?|subtítulos .*|продолжение следует\.*|редактор субтитров .*|字幕.*|ご視聴ありがとうございました.*)$/i;
/** A line the model invented from silence or noise. Pure — tested. */
export function invented(text) {
  const s = String(text || '').trim();
  return !s || INVENTED.test(s) || /^(.{1,12}?)(\s*\1){3,}$/.test(s);
}
/** The language to ask the model for: yours (Settings), else the one your last two lines agreed on. Pure — tested. */
export function captionLang(sttHint, recent = []) {
  const h = String(sttHint || '').split('-')[0];
  if (h && h !== 'auto') return h;
  const [a, b] = recent.slice(-2);
  return a && a === b ? a : null;
}

async function tick(w) {
  if (W !== w) { clearInterval(w.timer); return; }
  if (w.busy) return;
  const plan = captionPlan(w.levels, w.seg, w.sent);
  if (plan.act === 'wait') return;
  if (plan.act === 'drop') { w.seg = plan.to; w.sent = plan.to; trim(w); return; }
  // Too little speech to write down yet: a pause ends it unwritten; otherwise wait for more.
  if (voicedIn(w.levels, w.seg, plan.to) < MIN_VOICED) {
    if (plan.final) { w.seg = plan.to; w.sent = plan.to; trim(w); }
    return;
  }
  w.busy = true;
  const id = `${w.started.toString(36)}-${w.lineNo}`;
  try {
    let text = await writeDown(w, w.seg, plan.to);
    if (W !== w) return;
    if (invented(text)) text = '';
    if (text) await send(w, id, text, plan.final);
    if (plan.final) { w.seg = plan.to; w.sent = plan.to; if (text) w.lineNo += 1; trim(w); } else w.sent = plan.to;
  } finally { w.busy = false; }
}

/** Chunks already written down for good are let go (a long call does not grow memory). */
function trim(w) {
  if (w.seg < 200) return;
  w.chunks = w.chunks.slice(w.seg); w.levels = w.levels.slice(w.seg);
  w.sent -= w.seg; w.seg = 0;
}

async function writeDown(w, from, to) {
  const part = w.chunks.slice(from, to);
  const total = part.reduce((n, c) => n + c.length, 0);
  if (!total) return '';
  const all = new Float32Array(total);
  let at = 0;
  for (const c of part) { all.set(c, at); at += c.length; }
  // eslint-disable-next-line global-require
  const { File, Paths } = require('expo-file-system');
  // eslint-disable-next-line global-require
  const { transcribeHosted, transcriptionConnection, recordingConnection } = require('../llm/transcribe');
  const f = new File(Paths.cache, `caption-${Date.now()}-${from}.wav`);
  f.create(); f.write(encodeWav(all, RATE, 1));
  // eslint-disable-next-line global-require
  const { store } = require('../../store');
  // The room's "I speak" (its speech setting), else your usual language for speech, else learned.
  const st = store.getState();
  const room = st.rooms?.rooms?.find?.(r => r.id === w.localRoomId);
  const hint = room?.settings?.sttHint || (st.ui?.defaultSourceLang !== 'auto' ? st.ui?.defaultSourceLang : null);
  const lang = captionLang(hint, w.langs || []);
  try { return String((await transcribeHosted(f.uri, { connection: transcriptionConnection() || recordingConnection(), lang })) || '').trim(); }
  finally { try { f.delete(); } catch { /* cache */ } }
}

/**
 * The language of one caption line (round 96: "what if we speak various languages" — every line was
 * marked with the language set in Settings, so a line in another one was translated from the wrong
 * language, or not at all). Read from the words themselves; the setting only when they do not say.
 * Pure — tested.
 */
export function lineLang(text, fallback) {
  // eslint-disable-next-line global-require
  const { detectLanguage } = require('../language/detect');
  const d = detectLanguage(text);
  if (d.lang && d.confidence >= 0.4) return d.lang;
  const f = String(fallback || '').split('-')[0];
  return f && f !== 'auto' ? f : null;
}

async function send(w, id, text, final) {
  // Round 96: no captions from an encrypted room (they would pass through the host as text).
  if (isPrivateRoom(w.localRoomId)) return;
  // eslint-disable-next-line global-require
  const { syncedRoom } = require('../server/roomSync');
  // eslint-disable-next-line global-require
  const { store } = require('../../store');
  const x = syncedRoom(w.localRoomId);
  const lang = lineLang(text, store.getState().ui?.defaultSourceLang);
  if (final && lang) { w.langs = [...(w.langs || []), lang].slice(-4); }
  put(w.localRoomId, { key: `me:${id}`, id, text, final, mine: true, at: Date.now(), lang });
  await x?.conn.request('call.caption', { room: x.roomId, id, text, final, ...(lang && lang !== 'auto' ? { lang } : {}) }).catch(() => {});
  if (final && text.trim()) keepLine(w.localRoomId, text, lang);
}

/**
 * The call's words in the chat (round 92, asked for: "call transcription — show it in the chat with an
 * icon, saved as room messages; an info sheet with the speech-to-text model"). Each device keeps only
 * its OWN finished lines (as the captions), so nothing is written twice; the others get them as
 * messages of yours, like anything you write. Off with "Keep the call's words in the chat" (Settings).
 */
function keepLine(localRoomId, text, lang) {
  try {
    // eslint-disable-next-line global-require
    const { store } = require('../../store');
    const st = store.getState();
    if (st.ui?.callTranscriptInChat === false) return;
    // eslint-disable-next-line global-require
    const { transcriptionConnection, recordingConnection } = require('../llm/transcribe');
    // eslint-disable-next-line global-require
    const { taskModel } = require('../llm/types');
    const c = transcriptionConnection() || recordingConnection();
    const model = c ? (taskModel(c, 'stt') || c.model || null) : null;
    // eslint-disable-next-line global-require
    const { messageStore } = require('../../db/store');
    // eslint-disable-next-line global-require
    const { generateLocalId } = require('../../utils/guestId');
    const id = generateLocalId();
    const me = st.auth?.user || {};
    messageStore.add(localRoomId, {
      id, clientMessageId: id, userId: me.id || null, displayName: me.displayName || null, role: 'user', isOwn: true,
      originalText: String(text).slice(0, 4000), sourceLang: lang && lang !== 'auto' ? lang : null, createdAt: new Date().toISOString(),
      transcript: { call: true, model: model ? String(model) : null, provider: c ? (c.label || c.kind || null) : null, lang: lang || null },
    });
  } catch { /* the captions still show */ }
}
