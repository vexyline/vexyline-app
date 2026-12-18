/**
 * useMessageAudio — turns a message into a playable audio artifact.
 *
 * All message audio state goes through messageStore, which is what the room
 * renders from and what persists to SQLite. `generating` and `progress` are
 * memory-only; `ready` and removal are written to disk.
 *
 * TWO SYNTHESIS PATHS:
 *   generate           one file, written at the end. Short messages.
 *   generateStreaming  segments flushed as they render, queued into
 *                      audioService so playback starts after the first
 *                      sentence. Long messages.
 * Both run as a job (so they show in the jobs dock and in artifact info) and
 * converge on the same `ready` shape, so nothing downstream knows which ran.
 *
 * ONE ABORT SIGNAL: the job's controller. Cancelling from the bubble, from the
 * jobs dock, or via discard all abort the same synthesis.
 */
import { useCallback, useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';

import { messageStore } from '../db/store';
import { addArtifact } from '../store/slices/notebookSlice';
import { loadTrack, trackExtended } from '../store/slices/playerSlice';
import audioService from '../services/audioService';
import { speechService } from '../services/speechService';
import { ttsFileService } from '../services/ttsFileService';
import { appGetState } from '../services/appState';
import { detectLanguage } from '../services/language/detect';
import { speechText } from '../services/language/speechText';
import { ttsVoiceId } from '../services/executorchService';
import { startJob } from '../services/jobs/jobs';
import { generateLocalId } from '../utils/guestId';
import { deleteArtifacts } from '../features/notebook/deleteArtifacts';
import { notebookEvents } from '../features/notebook/notebookEvents';

const PROGRESS_STEP = 0.05;   // each tick rebuilds the message list's data array
const STREAM_OVER_CHARS = 400;

// Round 132: the assistant that wrote the message — its own voice provider (its Routing) reads it.
const speakerOf = (message, assistantId) => {
  const id = message?.assistantId || assistantId || message?.userId || null;
  if (!id) return null;
  try { return appGetState()?.contacts?.contacts?.find(c => c.id === id && c.type === 'assistant') || null; } catch { return null; }
};

const trackFor = (message, audio, roomId, title) => ({
  id: audio.artifactId || message.id,
  uri: audio.uri,
  title: title || message.displayName || 'Message',
  subtitle: (message.originalText || '').slice(0, 80),
  roomId,
  messageId: message.id,
  artifactId: audio.artifactId,
  durationMillis: audio.durationMillis,
  // Sentence boundaries with real sample-derived timings. The player reads
  // these off the track, so it never has to know whether the audio came from
  // a message or an artifact.
  cues: audio.cues || null,
  // Without cues the full player shows the message's text instead of an empty card.
  text: audio.cues?.length ? null : String(message.originalText || '').slice(0, 20000),
});

/**
 * The artifact's title is what was said, not who said it. Titling by speaker
 * filled the notebook with rows that all read "Assistant".
 */
const snippet = (text) => {
  const line = String(text || '').trim().split('\n')[0];
  return line.length > 60 ? `${line.slice(0, 57)}…` : line;
};

const toProgress = p => (typeof p === 'number' ? p : p?.progress);

const removeFile = uri => Promise.resolve(uri && ttsFileService.remove(uri)).catch(() => {});

const canStream = () => typeof ttsFileService.synthesizeStreaming === 'function'
  && typeof audioService.enqueue === 'function';

/*
 * MODULE-LEVEL, not per hook instance. A speech job outlives the room screen
 * that started it. When these maps lived in refs, reopening the room created
 * a fresh, empty map: the new screen didn't know a job was running, a tap on
 * Play started a SECOND synthesis alongside the first, the engine refused
 * it ("Speech failed"), and the first job's next progress tick overwrote the
 * error. Now every instance sees the same running jobs and made segments.
 */
const JOBS = new Map();      // messageId -> the job's AbortController
const STREAMS = new Map();   // messageId -> { segments, title }: made so far
const LIVE = new Map();      // messageId -> live audio state shown on the bubble

export function useMessageAudio({ roomId, roomCode, assistantId = null }) {
  const dispatch = useDispatch();
  // (Job, stream and live-state maps are MODULE-level: see JOBS above.)
  const mounted = useRef(true);

  // Jobs are deliberately not aborted on unmount: a file that finishes after
  // you leave still lands on the message. It just doesn't start playing.
  useEffect(() => () => { mounted.current = false; }, []);

  const setAudio = useCallback((messageId, audio) => {
    if (!audio || audio.status === 'ready' || audio.status === 'error') LIVE.delete(messageId);
    messageStore.setAudio(roomId, messageId, audio);
  }, [roomId]);

  /** Merge into the live (generating) state of one message. */
  const setLive = useCallback((messageId, patch) => {
    const next = { status: 'generating', ...LIVE.get(messageId), ...patch };
    LIVE.set(messageId, next);
    messageStore.setAudio(roomId, messageId, next);
  }, [roomId]);

  // An artifact deleted from the notebook takes its file with it. Clear the
  // message's pointer so the bubble offers to generate again instead of
  // "playing" a file that no longer exists. Deletes made while this room was
  // closed are caught by the file-missing check in speak().
  useEffect(() => notebookEvents.onRemoved((gone) => {
    gone.forEach((a) => {
      if (a.roomId !== roomId || !a.messageId) return;
      if (JOBS.has(a.messageId)) return;   // a new generation is already running
      setAudio(a.messageId, null);
    });
  }), [roomId, setAudio]);

  /**
   * Returns audioService's { ok, reason }. The track is published only once
   * the player accepted it, so a missing file never leaves a dead track in
   * the mini bar.
   */
  const tryPlay = useCallback(async (track) => {
    try {
      const res = await audioService.play(track);
      if (res?.ok) dispatch(loadTrack(track));
      return res || { ok: false, reason: 'unknown' };
    } catch (e) {
      console.warn('[audio] play', e);
      return { ok: false, reason: 'error' };
    }
  }, [dispatch]);

  /**
   * Throttled progress writer. Every tick rebuilds the message list's data
   * array, so an unthrottled 40-chunk synthesis is 40 full-list rebuilds.
   */
  const progressWriter = useCallback((id, controller) => {
    let shown = -1;
    return (p) => {
      if (controller.signal.aborted) return;
      if (p < 1 && p - shown < PROGRESS_STEP) return;
      shown = p;
      setLive(id, { progress: p });
    };
  }, [setLive]);

  // ── Shared job plumbing ──────────────────────────────────────────────────

  /** Starts the job, claims the message, and returns everything a path needs. */
  const begin = useCallback((message, { lang }, mode) => {
    const id = message.id;
    const text = message.originalText;
    // Read once: the voice recorded in provenance must be the one that spoke,
    // even if the user changes it mid-synthesis.
    const voiceId = ttsVoiceId();
    // No default 'en': an assistant reply has no sourceLang, and defaulting
    // sent Spanish text to synthesis labelled English. null = detect from the
    // text itself, per sentence (ttsFileService.plan).
    const language = lang || message.sourceLang || null;

    const job = startJob({
      kind: 'tts',
      title: snippet(text),
      roomId,
      messageId: id,
      assistantId: message.assistantId || assistantId || null,
      params: { voiceId, lang: language, chars: text.length, mode },
    });
    const { controller } = job;
    JOBS.set(id, controller);
    setAudio(id, { status: 'generating', progress: 0 });

    const writeMsg = progressWriter(id, controller);
    const report = (p) => {
      const v = toProgress(p);
      if (typeof v !== 'number') return;
      writeMsg(v);
      job.progress(v);
    };

    return {
      id, text, voiceId, language, job, controller, report,
      step: {
        kind: 'synthesize',
        label: 'Synthesising speech',
        engine: { kind: 'tts', provider: 'local', model: 'kokoro', voice: voiceId },
      },
    };
  }, [roomId, assistantId, setAudio, progressWriter]);

  /** Every way a run can end without a file: cancelled or failed. */
  const settle = useCallback((run, error, strayUri) => {
    const { id, job, controller } = run;
    if (strayUri) removeFile(strayUri);
    if (controller.signal.aborted) {
      job.cancel();   // no-op if the dock already cancelled it
      // cancel()/discard() here already cleared the entry and the badge.
      // A cancel from the jobs dock did not, so the bubble would spin forever.
      if (JOBS.get(id) === controller) setAudio(id, null);
      return;
    }
    console.warn('[audio] synth', error);
    job.fail(error);
    // The reason, for the bubble: "No voice for Spanish …" beats "failed".
    setAudio(id, { status: 'error', error: error?.userMessage || null });
  }, [setAudio]);

  const release = useCallback((run) => {
    if (JOBS.get(run.id) === run.controller) JOBS.delete(run.id);
  }, []);

  /** The artifact + messageStore writes both paths end with. */
  const commit = useCallback((message, { uri, durationMillis, cues, skipped }, { title, text, jobId, voiceId }) => {
    const artifactId = generateLocalId();
    // `skipped`: languages in the text that no voice could read (shown on the bubble).
    const ready = { status: 'ready', uri, artifactId, durationMillis, cues, progress: 1, ...(skipped?.length ? { skipped } : {}) };

    dispatch(addArtifact({
      id: artifactId,
      type: 'audio',
      origin: 'tts',
      jobId,
      title: snippet(text),
      speaker: title || message.displayName || null,
      roomId,
      roomCode,
      messageId: message.id,
      // Id only — the colour is looked up live (useArtifactAccent). Prefer the
      // message's own author over the room's assistant: a multi-assistant room
      // has more than one possible speaker.
      assistantId: message.assistantId || assistantId || null,
      uri,
      voiceId,
      durationMillis,
      cues,
      content: text,
      createdAt: new Date().toISOString(),
    }));

    setAudio(message.id, ready);
    // Deleted before the finally block: a tap during playback start must not
    // be swallowed by the "already generating" guard in speak().
    JOBS.delete(message.id);
    return ready;
  }, [dispatch, setAudio, roomId, roomCode, assistantId]);

  // ── One file, written at the end ─────────────────────────────────────────
  const generate = useCallback(async (message, opts = {}) => {
    const run = begin(message, opts, 'file');
    const { text, language, job, controller, report, step } = run;

    try {
      const result = await job.step(step, async (ctx) => {
        const r = await ttsFileService.synthesizeToFile(text, language, {
          signal: controller.signal, assistant: speakerOf(message, assistantId),
          onProgress: report,
        });
        ctx.note({ durationMillis: r.durationMillis, sentences: r.cues?.length ?? null, chars: text.length });
        return r;
      });

      // Cancelled while the file was being finalised: don't leak it.
      if (controller.signal.aborted) { settle(run, null, result?.uri); return; }

      const ready = commit(message, result, { ...opts, text, jobId: job.id, voiceId: run.voiceId });
      job.done({ artifactId: ready.artifactId, result: { durationMillis: result.durationMillis } });
      if (mounted.current) await tryPlay(trackFor(message, ready, roomId, opts.title));
    } catch (e) {
      settle(run, e);
    } finally {
      release(run);
    }
  }, [begin, commit, settle, release, tryPlay, roomId]);

  // ── Segments, playable while the tail renders ───────────────────────────
  /**
   * Playback starts on the FIRST segment, not the last. The track id is the
   * message id here rather than the artifact id, because the artifact doesn't
   * exist until the whole thing is done — the merged file then replaces the
   * queue, which is what makes seeking work across the whole utterance.
   *
   * Falls back to `generate` if the service can't stream: the segment API is
   * optional, and a missing `enqueue` should degrade, not throw.
   */
  const generateStreaming = useCallback(async (message, opts = {}) => {
    if (!canStream()) return generate(message, opts);

    const run = begin(message, opts, 'stream');
    const { id, text, language, job, controller, report, step } = run;
    const { title } = opts;
    const segments = [];
    let started = false;

    try {
      const result = await job.step(step, async (ctx) => {
        const r = await ttsFileService.synthesizeStreaming(text, language, {
          signal: controller.signal, assistant: speakerOf(message, assistantId),
          onProgress: (p, cue) => {
            report(p);
            // Cues arrive one sentence at a time; push them onto the live
            // track so the highlight follows partial audio too.
            if (cue && started) {
              dispatch(trackExtended({
                trackId: id,
                cues: [...segments.flatMap(sg => sg.cues || []), cue],
              }));
            }
          },
          onSegment: (seg) => {
            if (controller.signal.aborted) return;
            segments.push(seg);
            STREAMS.set(id, { segments, title: title || message.displayName || 'Message' });
            job.detail(`${Math.round((seg.startMillis + seg.durationMillis) / 1000)}s ready`);
            // The bubble shows Play as soon as there is something to hear.
            setLive(id, { segments: segments.length, readyMillis: seg.startMillis + seg.durationMillis });
            if (__DEV__) console.log('[tts] segment', segments.length, seg.uri);

            if (started) { audioService.enqueue(id, seg); return; }
            started = true;
            if (!mounted.current) return;
            dispatch(loadTrack({
              id,
              uri: seg.uri,
              title: title || message.displayName || 'Message',
              subtitle: text.slice(0, 80),
              roomId,
              messageId: id,
              partial: true,
            }));
            audioService.play({ id, uri: seg.uri, title, roomId, messageId: id, partial: true, segment: seg });
          },
        });
        ctx.note({
          durationMillis: r?.durationMillis ?? null,
          segments: segments.length,
          sentences: r?.cues?.length ?? null,
          chars: text.length,
        });
        return r;
      });

      if (controller.signal.aborted) { settle(run, null, result?.uri); return; }

      const ready = commit(message, result, { ...opts, text, jobId: job.id, voiceId: run.voiceId });
      job.done({ artifactId: ready.artifactId, result: { durationMillis: result.durationMillis } });
      // No more segments: a player waiting at the end finishes instead of
      // buffering forever (also when this screen is gone and nobody swaps).
      audioService.endStream(id);

      // Swap only if this message is still the one playing.
      if (mounted.current && audioService.getTrack()?.messageId === id) {
        const track = trackFor(message, ready, roomId, title);
        dispatch(loadTrack({ ...track, resumeFrom: audioService.position?.() ?? 0 }));
        await audioService.swap?.(track);
      }
    } catch (e) {
      settle(run, e);
    } finally {
      audioService.endStream(id);   // cancelled or failed: stop waiting for segments
      STREAMS.delete(id);
      LIVE.delete(id);
      release(run);
    }
  }, [generate, begin, commit, settle, release, setLive, dispatch, roomId]);

  /**
   * Play the part of a stream that is ready, while the rest is generated.
   * A second tap on the same message pauses/resumes.
   */
  const playStream = useCallback((message) => {
    const st = STREAMS.get(message.id);
    if (!st?.segments.length) return false;
    const current = audioService.getTrack();
    if (current?.id === message.id) { audioService.toggle(); return true; }
    const [first, ...rest] = st.segments;
    const track = {
      id: message.id, uri: first.uri, title: st.title, subtitle: (message.originalText || '').slice(0, 80),
      roomId, messageId: message.id, partial: true, segment: first,
      text: String(message.originalText || '').slice(0, 20000),
    };
    dispatch(loadTrack(track));
    audioService.play(track).then(() => rest.forEach(sg => audioService.enqueue(message.id, sg)));
    return true;
  }, [dispatch, roomId]);

  /** Play existing audio, or generate it first. */
  const speak = useCallback(async (message, opts = {}) => {
    const text = message?.originalText;
    if (!text?.trim()) return;
    // Still generating: play what is ready (or pause it) instead of ignoring the tap.
    if (JOBS.has(message.id)) { playStream(message); return; }

    // Existing audio first. A file-missing result means its artifact was
    // deleted while this room was closed: forget it and regenerate.
    const a = message.audio;
    if (a?.status === 'ready' && a.uri) {
      const res = await tryPlay(trackFor(message, a, roomId, opts.title));
      if (res.ok || res.reason !== 'file-missing') return;
      setAudio(message.id, null);
    }

    // Again: a concurrent speak() may have started while tryPlay was awaited.
    if (JOBS.has(message.id)) return;

    // Web: no file synthesis, just speak it.
    if (!ttsFileService.supportsFileSynthesis) {
      speechService.speak(speechText(text), opts.lang || message.sourceLang || detectLanguage(text).lang || 'en');
      return;
    }

    // Both paths set 'generating' synchronously, before their first await.
    return text.length > STREAM_OVER_CHARS
      ? generateStreaming(message, opts)
      : generate(message, opts);
  }, [generate, generateStreaming, setAudio, tryPlay, playStream, roomId]);

  /** Stop a generation in progress. Accepts a message or an id. */
  const cancel = useCallback((target) => {
    const id = typeof target === 'object' ? target?.id : target;
    if (!id) return;
    const controller = JOBS.get(id);
    // Removed before aborting, so settle() knows the badge is handled here.
    JOBS.delete(id);
    controller?.abort();
    // Removing a finished file is discard's job, not cancel's.
    if (controller || target?.audio?.status !== 'ready') setAudio(id, null);
  }, [setAudio]);

  /** Remove this message's audio entirely, artifact included. */
  const discard = useCallback(async (message) => {
    const audio = message?.audio;
    if (!audio) return;
    const controller = JOBS.get(message.id);
    JOBS.delete(message.id);
    controller?.abort();
    setAudio(message.id, null);   // badge goes first, file cleanup after

    if (audio.artifactId) {
      // Stops the player if it holds this file, drops the artifact, deletes files.
      await dispatch(deleteArtifacts([audio.artifactId]));
      return;
    }
    if (audioService.getTrack()?.messageId === message.id) await audioService.stop();
    await removeFile(audio.uri);
    // Segment files from a cancelled stream are referenced by nothing, so
    // ttsFileService.prune() on the next launch clears them.
  }, [dispatch, setAudio]);

  return { speak, cancel, discard };
}

export default useMessageAudio;
