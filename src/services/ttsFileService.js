/**
 * ttsFileService — renders text to a .wav on disk using the same on-device
 * Kokoro model that `useTTS` streams through.
 *
 * Why this exists separately from useTTS/speechService:
 *   useTTS   → live, ephemeral, streamed chunk-by-chunk into an AudioContext.
 *   this     → buffers every chunk, encodes one WAV, writes it under
 *              Paths.document/tts/. The result can be kept, scrubbed, and
 *              handed to audioService.
 *
 * CUES: one chunk per sentence, so every sentence gets its own cue and the
 * transcript highlights the sentence actually being spoken. Kokoro pads its
 * output with silence; that is trimmed before measuring, otherwise every cue
 * boundary drifts into the pause.
 *
 * VOICE: Kokoro presets bundle model + voice + phonemizer, chosen when
 * `useTextToSpeech` loads. There is no per-call voice argument, so this
 * service can only synthesize the language currently loaded.
 *
 * FILESYSTEM: SDK 54+ File/Directory API (Uint8Array writes, no base64).
 */
import { File, Directory, Paths } from 'expo-file-system';
import {
  synthesizeSpeechOnDevice,
  isTTSAvailable,
  ttsLang,
  ttsSampleRate,
} from './executorchService';
import { encodeWav, concatFloat32, durationMillis } from '../utils/wav';
import { splitByLanguage } from './language/detect';
import { speechText } from './language/speechText';
import { VOICES } from '../constants/voices';
import modelManager from './models/modelManager';
import { setActiveVoice } from '../store/slices/uiSlice';
import { appGetState, appDispatchAction } from './appState';
import { speechConnection, speechConnections, hostedSpeaks, synthesizeHosted, HOSTED_PCM_RATE } from './llm/speech';

const LANG_NAMES = { en: 'English', es: 'Spanish', fr: 'French', it: 'Italian', pt: 'Portuguese', de: 'German', pl: 'Polish', nl: 'Dutch', hi: 'Hindi', ru: 'Russian', ja: 'Japanese', zh: 'Chinese', ko: 'Korean', ar: 'Arabic', el: 'Greek', he: 'Hebrew' };
export const langName = (l) => LANG_NAMES[l] || l;

/** Linear resample: hosted PCM (24 kHz) to the on-device voice's rate. */
function resample(input, from, to) {
  if (from === to) return input;
  const out = new Float32Array(Math.round(input.length * (to / from)));
  const step = from / to;
  for (let i = 0; i < out.length; i++) {
    const x = i * step; const i0 = Math.floor(x); const f = x - i0;
    out[i] = (input[i0] || 0) * (1 - f) + (input[i0 + 1] ?? input[i0] ?? 0) * f;
  }
  return out;
}

const DEFAULT_SAMPLE_RATE = 24000;
const MAX_CHUNK = 220;            // characters per synthesis call
const GAP_SECONDS = 0.28;         // silence inserted between sentences
const DIR_NAME = 'tts';
const PRUNE_MIN_AGE_MS = 10 * 60 * 1000;

function ttsDir() {
  return new Directory(Paths.document, DIR_NAME);
}

/** 'file:///…/tts/abc.wav' → 'abc.wav' */
function fileName(uri) {
  try { return decodeURIComponent(String(uri).split('/').pop() || ''); }
  catch { return ''; }
}

/**
 * One chunk per sentence. Sentences longer than `max` are hard-wrapped,
 * preferring a comma break.
 */
// Pauses between pieces, in ms. The voice's own trailing silence is trimmed
// (trimSilence) so pieces join cleanly; these put the pauses back where the
// TEXT has them — a sentence end, a line break, a paragraph.
export const PAUSE = { sentence: 140, line: 380, paragraph: 700 };

/**
 * Text → pieces to synthesise, each with the pause that follows it.
 *
 * STRUCTURE IS KEPT. The old version started with replace(/\s+/g, ' '),
 * which turned every line break into a space: "Host: Welcome\nGuest: Thanks"
 * reached the voice as one run-on sentence, with no pause between the lines.
 * Now paragraphs and lines are boundaries of their own, sentences inside a
 * line are split, and very long sentences are cut at a comma.
 * → [{ text, pauseMs }]
 */
export function speechUnits(text, max = MAX_CHUNK) {
  const out = [];
  const paragraphs = String(text || '').replace(/\r\n/g, '\n').split(/\n\s*\n/);
  paragraphs.forEach((para, pi) => {
    const lines = para.split('\n').map(l => l.trim()).filter(Boolean);
    lines.forEach((line, li) => {
      // Sentences inside the line (no lookbehind: not guaranteed on Hermes).
      const sentences = [];
      let buf = '';
      for (let i = 0; i < line.length; i++) {
        buf += line[i];
        if (/[.!?。！？…]/.test(line[i]) && (i + 1 === line.length || /\s/.test(line[i + 1]))) {
          sentences.push(buf.trim()); buf = '';
        }
      }
      if (buf.trim()) sentences.push(buf.trim());
      sentences.forEach((sentence, si) => {
        let rest = sentence;
        while (rest.length > max) {
          const cut = rest.lastIndexOf(',', max);
          const at = cut > max * 0.4 ? cut + 1 : max;
          out.push({ text: rest.slice(0, at).trim(), pauseMs: 60 });
          rest = rest.slice(at);
        }
        const lastInLine = si === sentences.length - 1;
        const lastLine = li === lines.length - 1;
        const pauseMs = !lastInLine ? PAUSE.sentence
          : !lastLine ? PAUSE.line
            : pi < paragraphs.length - 1 ? PAUSE.paragraph : 0;
        if (rest.trim()) out.push({ text: rest.trim(), pauseMs });
      });
    });
  });
  return out.filter(u => u.text);
}

/** The texts only (older callers). */
export const chunkText = (text, max = MAX_CHUNK) => speechUnits(text, max).map(u => u.text);

/** Append `ms` of silence. */
function withPause(samples, ms, sampleRate) {
  if (!ms || !samples.length) return samples;
  const out = new Float32Array(samples.length + Math.round((ms / 1000) * sampleRate));
  out.set(samples, 0);
  return out;
}

/** Normalise whatever the engine returns into a Float32Array. */
function toFloat32(result) {
  if (!result) return new Float32Array(0);
  if (result instanceof Float32Array) return result;
  if (ArrayBuffer.isView(result)) return Float32Array.from(result);
  if (Array.isArray(result)) return Float32Array.from(result);
  if (result.samples) return toFloat32(result.samples);
  if (result.audio) return toFloat32(result.audio);
  if (result.waveform) return toFloat32(result.waveform);
  return new Float32Array(0);
}

/** Cut leading/trailing near-silence, keeping a short pad. */
function trimSilence(s, sampleRate, threshold = 0.01, padMs = 30) {
  if (!s.length) return s;
  const pad = Math.round((sampleRate * padMs) / 1000);
  let a = 0;
  let b = s.length - 1;
  while (a < b && Math.abs(s[a]) < threshold) a++;
  while (b > a && Math.abs(s[b]) < threshold) b--;
  a = Math.max(0, a - pad);
  b = Math.min(s.length, b + pad + 1);
  return a === 0 && b === s.length ? s : s.subarray(a, b);
}

/** 'en-US' / 'en_us' → 'en'. Kokoro presets are per-language, not per-region. */
function normalizeLang(code) {
  return String(code || '').toLowerCase().split(/[-_]/)[0];
}

// One synthesis at a time: the on-device engine can't run two, and a second
// request racing the first used to fail as "Speech failed".
let tail = Promise.resolve();
function exclusive(fn) {
  const run = tail.then(fn, fn);
  tail = run.catch(() => {});
  return run;
}

class TtsFileService {
  /** Can anything render speech to a file: the on-device voice or a speech provider? */
  get supportsFileSynthesis() {
    return isTTSAvailable() || !!speechConnection();
  }

  /** Can we render THIS language to a file right now? */
  canSynthesize(lang) {
    if (!isTTSAvailable()) return false;
    const loaded = ttsLang?.();
    if (!loaded) return true;                    // engine didn't report — allow
    return normalizeLang(loaded) === normalizeLang(lang);
  }

  /**
   * Render `text` to a .wav.
   * @returns {Promise<{ uri, durationMillis, sampleRate, cues }>}
   */
  /**
   * How `text` will be spoken: split by language (per sentence), each run on
   * the on-device voice if it speaks that language, else on the speech
   * provider (role 'tts') if one is set up and has a voice for it, else
   * SKIPPED — never read by a voice of another language.
   *   → { pieces: [{ text, lang, engine }], skipped: [{ lang, chars }], sampleRate }
   * `lang` is only the fallback for sentences too short to tell.
   */
  plan(rawText, lang = null, assistant = null) {
    // Spoken, not printed: no markdown symbols, code or URLs read aloud —
    // unless the user chose to have text read exactly as written.
    const text = appGetState().ui?.speechRaw ? String(rawText || '') : speechText(rawText);
    const device = isTTSAvailable() ? normalizeLang(ttsLang?.()) : null;
    // Round 132: the speaking assistant's own voice provider first (its Routing), else the app's.
    const hosted = speechConnection(assistant);
    const voices = speechConnections(assistant);   // round 133: and its fallbacks
    const runs = splitByLanguage(text, { fallback: normalizeLang(lang) || device || 'en' });
    const pieces = [];
    const skipped = [];
    for (const run of runs) {
      const engine = run.lang === device ? 'device' : hostedSpeaks(hosted, run.lang) ? 'hosted' : null;
      if (!engine) {
        const cur = skipped.find(x => x.lang === run.lang);
        if (cur) cur.chars += run.text.length; else skipped.push({ lang: run.lang, chars: run.text.length });
        continue;
      }
      speechUnits(run.text).forEach(u => pieces.push({ text: u.text, pauseMs: u.pauseMs, lang: run.lang, engine, connections: engine === 'hosted' ? voices : null }));
    }
    const sampleRate = pieces.some(pc => pc.engine === 'device')
      ? (ttsSampleRate?.() || DEFAULT_SAMPLE_RATE) : HOSTED_PCM_RATE;
    return { pieces, skipped, sampleRate };
  }

  /** Error for a text nothing can read: which languages, and what to do. */
  noVoiceError(skipped) {
    const langs = skipped.map(x => langName(x.lang)).join(', ');
    const device = ttsLang?.();
    const e = new Error(`no voice for ${langs}`);
    e.userMessage = `No voice for ${langs}${device ? ` (the on-device voice speaks ${langName(device)})` : ''}. `
      + 'Download a voice for it in Settings → Models, or add a speech provider in Providers and machines.';
    return e;
  }

  async renderPiece(piece, { speed = 1.0, signal, sampleRate }) {
    if (piece.engine === 'device') return toFloat32(await synthesizeSpeechOnDevice(piece.text, { speed }));
    const pcm = await synthesizeHosted(piece.text, { lang: piece.lang, speed, signal, connections: piece.connections || null });
    return resample(pcm, HOSTED_PCM_RATE, sampleRate);
  }

  synthesizeToFile(text, lang = 'en', opts = {}) {
    return exclusive(() => this.synthesizeToFileNow(text, lang, opts));
  }

  async synthesizeToFileNow(text, lang = 'en', { onProgress, signal, speed = 1.0, assistant = null } = {}) {
    const plan = await this.planWithVoice(text, lang, { signal, assistant });
    if (!plan.pieces.length) throw this.noVoiceError(plan.skipped);

    const { pieces } = plan;
    const chunks = pieces.map(pc => pc.text);
    if (!chunks.length) throw new Error('nothing to synthesize');

    // Non-English presets may not be 24 kHz; a wrong header pitch-shifts the file.
    const { sampleRate } = plan;
    const gap = new Float32Array(Math.round(sampleRate * GAP_SECONDS));

    const pcm = [];
    const cues = [];
    let offset = 0;   // samples written so far

    for (let i = 0; i < chunks.length; i++) {
      if (signal?.aborted) throw new Error('aborted');

      const samples = withPause(trimSilence(
        await this.renderPiece(pieces[i], { speed, signal, sampleRate }),
        sampleRate,
      ), pieces[i].pauseMs, sampleRate);

      if (samples.length) {
        // Boundaries from real sample counts, never estimated from text length.
        cues.push({
          text: chunks[i],
          startMillis: Math.round((offset / sampleRate) * 1000),
          endMillis: Math.round(((offset + samples.length) / sampleRate) * 1000),
        });
        pcm.push(samples);
        offset += samples.length;
      }
      if (i < chunks.length - 1) { pcm.push(gap); offset += gap.length; }

      onProgress?.((i + 1) / chunks.length, cues[cues.length - 1] || null);
    }

    if (signal?.aborted) throw new Error('aborted');

    const merged = concatFloat32(pcm);
    if (!merged.length) throw new Error('engine returned no audio');

    const dir = ttsDir();
    if (!dir.exists) dir.create({ intermediates: true });

    const file = new File(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`);
    file.create();
    file.write(encodeWav(merged, sampleRate));    // Uint8Array — no base64

    if (__DEV__) console.log('[tts] wrote', file.uri, file.exists, cues.length, 'cues');

    return {
      uri: file.uri,
      durationMillis: durationMillis(merged.length, sampleRate),
      sampleRate,
      cues,
      skipped: plan.skipped,
    };
  }

  /**
   * Render `text` while it can already be heard.
   *
   * Audio is cut into SEGMENT files as it accumulates: the first one early
   * (FIRST_SEGMENT_S of speech) so playback starts fast, then about every
   * SEGMENT_S. Each is announced with onSegment({ uri, startMillis,
   * durationMillis, cues, progress }) — times are absolute within the whole
   * utterance, so the player can treat segments as one timeline. At the end
   * the whole thing is ALSO written as one file (the artifact's audio, and
   * what the player swaps to for free seeking).
   *
   * @returns {Promise<{ uri, durationMillis, sampleRate, cues }>}  the full file
   */
  synthesizeStreaming(text, lang = 'en', opts = {}) {
    return exclusive(() => this.synthesizeStreamingNow(text, lang, opts));
  }

  /**
   * The plan, after switching the on-device voice when the text is in another
   * language that has a DOWNLOADED voice (and no provider speaks it): the
   * resident voice is changed to it and loaded, then the plan is made again.
   * The new voice stays active (switching back would load ~300 MB again).
   */
  async planWithVoice(text, lang, { signal, assistant = null } = {}) {
    let plan = this.plan(text, lang, assistant);
    if (!plan.skipped.length) return plan;
    const main = [...plan.skipped].sort((a, b) => b.chars - a.chars)[0];
    if (plan.pieces.length && main.chars < 40) return plan;   // a stray word: not worth a model swap
    const voice = VOICES.find(v => v && v.lang === main.lang && modelManager.snapshot(v.id).status === 'ready');
    if (!voice) return plan;
    appDispatchAction(setActiveVoice(voice.id));
    const until = Date.now() + 90000;
    while (Date.now() < until && !signal?.aborted) {
      if (isTTSAvailable() && normalizeLang(ttsLang?.()) === main.lang) break;
      await new Promise(r => setTimeout(r, 250));
    }
    plan = this.plan(text, lang, assistant);
    return plan;
  }

  async synthesizeStreamingNow(text, lang = 'en', { onProgress, onSegment, signal, speed = 1.0, assistant = null } = {}) {
    const plan = await this.planWithVoice(text, lang, { signal, assistant });
    if (!plan.pieces.length) throw this.noVoiceError(plan.skipped);
    const { pieces } = plan;
    const chunks = pieces.map(pc => pc.text);
    if (!chunks.length) throw new Error('nothing to synthesize');

    const FIRST_SEGMENT_S = 6;
    const SEGMENT_S = 20;
    const { sampleRate } = plan;
    const gap = new Float32Array(Math.round(sampleRate * GAP_SECONDS));
    const dir = ttsDir();
    if (!dir.exists) dir.create({ intermediates: true });
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const all = [];          // every buffer, for the final file
    const cues = [];
    let offset = 0;          // samples in the whole utterance
    let segBuf = [];         // buffers since the last segment
    let segStart = 0;        // sample offset where the pending segment starts
    let segCues = [];
    let segIndex = 0;

    const flush = (progress) => {
      const pcm = concatFloat32(segBuf);
      if (!pcm.length) return;
      const file = new File(dir, `seg-${stamp}-${segIndex++}.wav`);
      file.create();
      file.write(encodeWav(pcm, sampleRate));
      const seg = {
        uri: file.uri,
        startMillis: Math.round((segStart / sampleRate) * 1000),
        durationMillis: durationMillis(pcm.length, sampleRate),
        cues: segCues,
        progress,
      };
      segStart += pcm.length;
      segBuf = [];
      segCues = [];
      onSegment?.(seg);
    };

    for (let i = 0; i < chunks.length; i++) {
      if (signal?.aborted) throw new Error('aborted');
      const samples = withPause(trimSilence(
        await this.renderPiece(pieces[i], { speed, signal, sampleRate }),
        sampleRate,
      ), pieces[i].pauseMs, sampleRate);
      if (samples.length) {
        const cue = {
          text: chunks[i],
          startMillis: Math.round((offset / sampleRate) * 1000),
          endMillis: Math.round(((offset + samples.length) / sampleRate) * 1000),
        };
        cues.push(cue);
        segCues.push(cue);
        all.push(samples); segBuf.push(samples);
        offset += samples.length;
      }
      if (i < chunks.length - 1) { all.push(gap); segBuf.push(gap); offset += gap.length; }

      const progress = (i + 1) / chunks.length;
      onProgress?.(progress, cues[cues.length - 1] || null);

      const pending = offset - segStart;
      const target = (segIndex === 0 ? FIRST_SEGMENT_S : SEGMENT_S) * sampleRate;
      if (pending >= target && i < chunks.length - 1) flush(progress);
    }
    if (signal?.aborted) throw new Error('aborted');
    flush(1);

    const merged = concatFloat32(all);
    if (!merged.length) throw new Error('engine returned no audio');
    const file = new File(dir, `${stamp}.wav`);
    file.create();
    file.write(encodeWav(merged, sampleRate));
    return { uri: file.uri, durationMillis: durationMillis(merged.length, sampleRate), sampleRate, cues, skipped: plan.skipped };
  }

  /** Delete a generated file — call when its artifact/message is removed. */
  remove(uri) {
    if (!uri?.includes(`/${DIR_NAME}/`)) return;   // never touch files we didn't write
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {}
  }

  /** Does a persisted uri still resolve? iOS rewrites the container on reinstall. */
  exists(uri) {
    try { return new File(uri).exists; } catch { return false; }
  }

  /** Total bytes under tts/ — for a "clear audio cache" row in Settings. */
  usage() {
    try {
      const dir = ttsDir();
      if (!dir.exists) return 0;
      return dir.list().reduce((total, entry) => total + (entry.size || 0), 0);
    } catch { return 0; }
  }

  /**
   * Delete files not referenced anywhere. Matches by file name, skips anything
   * modified recently (an in-flight synthesis), and refuses to wipe the folder
   * when handed an empty keep list — that almost always means the caller
   * failed to find the references, not that none exist.
   *
   * @param {string[]} keepUris every uri still referenced (notebook AND messages)
   */
  prune(keepUris = [], { minAgeMs = PRUNE_MIN_AGE_MS, allowEmptyKeep = false } = {}) {
    try {
      const dir = ttsDir();
      if (!dir.exists) return 0;

      const keep = new Set(keepUris.map(fileName).filter(Boolean));
      if (!keep.size && !allowEmptyKeep) return 0;

      const now = Date.now();
      let removed = 0;
      for (const entry of dir.list()) {
        if (!(entry instanceof File)) continue;
        if (keep.has(fileName(entry.uri))) continue;

        let mtime = entry.modificationTime || 0;
        if (mtime && mtime < 1e12) mtime *= 1000;      // seconds → ms
        if (!mtime || now - mtime < minAgeMs) continue;

        entry.delete();
        removed++;
      }
      if (__DEV__) console.log('[tts] pruned', removed, 'kept', keep.size);
      return removed;
    } catch (e) {
      if (__DEV__) console.warn('[tts] prune failed', e);
      return 0;
    }
  }

  /** Explicit user action only (Settings → clear audio). */
  clear() {
    try {
      const dir = ttsDir();
      if (dir.exists) dir.delete();
    } catch {}
  }
}

export const ttsFileService = new TtsFileService();
export default ttsFileService;
