/**
 * audioService — single shared player for generated speech.
 *
 * Built on `expo-audio`, not `expo-av`. expo-av is deprecated (removed in SDK
 * 54) and its prebuilt .so is a frequent source of JSI ABI mismatches.
 *
 * API NOTE: expo-audio works in SECONDS. Everything above this file
 * (playerSlice, the mini bar, the seek bar) works in milliseconds, so all
 * conversion happens here and nothing else changes.
 *
 * Three behaviours that aren't obvious:
 *   - play() before the source has loaded is dropped on Android. We remember
 *     the request (pendingPlay) and start on the first loaded status.
 *   - expo-audio does not rewind at the end. A finished track resumes from
 *     its last position — i.e. plays nothing — unless we seek to 0 first.
 *   - A missing file never loads and never errors; it just spins. We check
 *     for the file up front and time out a load that never completes.
 */
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File } from 'expo-file-system';
import { liveFileUriAsync } from '../utils/localUri';

const LOAD_TIMEOUT_MS = 10000;
const STATUS_INTERVAL_MS = 250;

let player = null;
let statusSub = null;
let currentTrack = null;
let pendingPlay = false;   // play() was requested before the source loaded
let pendingSeekSec = 0;    // position to apply once the source loads
let loaded = false;
let finished = false;      // playhead is parked at the end
let configured = false;
let loadTimer = null;
const listeners = new Set();

/**
 * STREAMED TRACKS. While audio is still being synthesised, a track is a queue
 * of segment files on one timeline: { segs: [{ uri, startMillis,
 * durationMillis }], index, partial, estimatedMillis, waiting }.
 *   - positions and seeks are ABSOLUTE (segment start + player time);
 *   - when a segment ends, the next one opens; if the next isn't ready yet
 *     and synthesis is still running, the player BUFFERS (status 'loading',
 *     `waiting`) and resumes by itself when enqueue() delivers it;
 *   - status events carry bufferedMillis and streaming: true, so the seek
 *     bar can draw how much is ready;
 *   - swap() moves to the merged file at the same position once synthesis
 *     finishes; endStream() marks it complete even if nobody swaps.
 * A plain track has queue = null and behaves exactly as before.
 */
let queue = null;

function emit(payload) {
  listeners.forEach(fn => {
    try { fn(payload); } catch { /* a bad listener must not kill playback */ }
  });
}

async function configure() {
  if (configured) return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      shouldRouteThroughEarpiece: false,
      interruptionMode: 'doNotMix',
      interruptionModeAndroid: 'doNotMix',
    });
    configured = true;
  } catch (e) {
    // Must not block playback (e.g. background mode not enabled in app.json)
    console.warn('[audio] setAudioModeAsync failed', e);
  }
}

function fileMissing(uri) {
  if (!uri?.startsWith('file://')) return false;
  try { return !new File(uri).exists; } catch { return true; }
}

const bufferedMillis = () => {
  if (!queue?.segs.length) return 0;
  const last = queue.segs[queue.segs.length - 1];
  return last.startMillis + (last.durationMillis || 0);
};
const baseMillis = () => (queue ? queue.segs[queue.index]?.startMillis || 0 : 0);
const positionMillis = () => (player ? baseMillis() + Math.round((player.currentTime || 0) * 1000) : 0);

function statusPayload(status, extra = {}) {
  const local = player ? Math.round((player.currentTime || 0) * 1000) : 0;
  const localDur = player ? Math.round((player.duration || 0) * 1000) : 0;
  if (!queue) return { type: 'status', status, positionMillis: local, durationMillis: localDur, ...extra };
  const buffered = bufferedMillis();
  return {
    type: 'status',
    status,
    positionMillis: baseMillis() + local,
    durationMillis: Math.max(buffered, queue.partial ? queue.estimatedMillis || 0 : 0),
    bufferedMillis: buffered,
    streaming: !!queue.partial,
    ...extra,
  };
}

/** Resume, rewinding first if the track already ended. */
async function resumePlayer(p) {
  const atEnd = finished || (!queue && p.duration > 0 && p.currentTime >= p.duration - 0.05);
  finished = false;
  if (atEnd) {
    if (currentTrack) emit({ type: 'track', track: currentTrack, status: 'loading' });
    if (queue && queue.index !== 0) { openSource(queue.segs[0].uri, { atSec: 0, autoplay: true }); queue.index = 0; return; }
    try { await p.seekTo(0); } catch {}
  }
  p.play();
}

function attach(p) {
  statusSub?.remove?.();
  statusSub = p.addListener('playbackStatusUpdate', (st) => {
    if (p !== player) return; // late event from a player we already replaced

    if (!st.isLoaded) {
      if (st.error) {
        clearTimeout(loadTimer);
        emit({ type: 'status', status: 'error', error: st.error });
      }
      return;
    }

    if (!loaded) {
      loaded = true;
      clearTimeout(loadTimer);
      if (pendingSeekSec > 0) { const sec = pendingSeekSec; pendingSeekSec = 0; p.seekTo(sec).catch?.(() => {}); }
      if (pendingPlay) {
        pendingPlay = false;
        p.play();
        emit(statusPayload('loading'));
        return;
      }
    }

    if (st.didJustFinish) {
      if (queue) {
        if (queue.index + 1 < queue.segs.length) {
          queue.index += 1;
          openSource(queue.segs[queue.index].uri, { autoplay: true });
          return;
        }
        if (queue.partial) {
          // Caught up with synthesis: buffer until the next segment lands.
          queue.waiting = true;
          emit(statusPayload('loading', { positionMillis: bufferedMillis() }));
          return;
        }
      }
      finished = true;
      emit(statusPayload('paused'));
      emit({ type: 'finished' });
      return;
    }

    const waiting = queue?.waiting;
    emit(statusPayload(
      waiting || (st.isBuffering && !st.playing) ? 'loading' : st.playing ? 'playing' : 'paused',
    ));
  });
}

/**
 * The system's media controls (notification, lock screen, headset buttons)
 * for what is playing — they also keep it playing in the background on
 * Android (without them the OS stops it after a few minutes).
 */
function lockScreen(p, on) {
  try {
    if (on) p.setActiveForLockScreen?.(true, { title: currentTrack?.title || 'Vexyline', artist: 'Vexyline' }, { showSeekForward: true, showSeekBackward: true });
    else p.setActiveForLockScreen?.(false);
  } catch { /* an older module: no controls, playback still works */ }
}

/** Replace the source, keeping the current track. */
function openSource(uri, { atSec = 0, autoplay = true } = {}) {
  clearTimeout(loadTimer);
  statusSub?.remove?.();
  statusSub = null;
  if (player) {
    const old = player;
    player = null;
    try { old.pause(); } catch {}
    lockScreen(old, false);
    try { old.remove(); } catch {}
  }
  loaded = false;
  finished = false;
  pendingPlay = autoplay;
  pendingSeekSec = atSec;
  player = createAudioPlayer({ uri }, { updateInterval: STATUS_INTERVAL_MS });
  attach(player);
  lockScreen(player, true);
  if (player.isLoaded) {
    loaded = true;
    if (atSec > 0) player.seekTo(atSec).catch?.(() => {});
    pendingSeekSec = 0;
    if (autoplay) { pendingPlay = false; player.play(); }
  }
}

export const audioService = {
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  getTrack() { return currentTrack; },

  /** Absolute position in ms (across segments for a streamed track). */
  position() { return positionMillis(); },

  /**
   * @param track { id, uri, title, subtitle, roomId, messageId, artifactId, cues,
   *                partial?, segment? }  partial = more segments will follow
   * @returns {Promise<{ ok: boolean, reason?: string }>}
   */
  async play(track) {
    if (!track?.uri) return { ok: false, reason: 'no-uri' };

    // Same track: resume (or rewind + play if it finished).
    if (currentTrack?.id === track.id && player) {
      if (loaded) await resumePlayer(player); else pendingPlay = true;
      return { ok: true };
    }

    await this.unload();
    await configure();

    if (fileMissing(track.uri)) {
      if (__DEV__) console.log('[audio] missing file', track.uri);
      emit({ type: 'status', status: 'error', error: 'file-missing' });
      return { ok: false, reason: 'file-missing' };
    }

    currentTrack = track;
    queue = track.partial
      ? {
          segs: [{ uri: track.uri, startMillis: 0, durationMillis: track.segment?.durationMillis || 0 }],
          index: 0,
          partial: true,
          estimatedMillis: track.segment?.progress
            ? Math.round((track.segment.durationMillis || 0) / track.segment.progress) : 0,
          waiting: false,
        }
      : null;
    emit({ type: 'track', track, status: 'loading' });

    // Round 138: a file kept by the app is played from where it lives now (on the web and in the
    // desktop app a blob: address from an earlier run is dead; the file is not).
    const src = await liveFileUriAsync(track.uri);
    if (currentTrack !== track) return { ok: true };
    openSource(src, { autoplay: true });
    loadTimer = setTimeout(() => {
      if (!loaded && currentTrack?.id === track.id) {
        emit({ type: 'status', status: 'error', error: 'load-timeout' });
      }
    }, LOAD_TIMEOUT_MS);
    return { ok: true };
  },

  /**
   * Append a synthesised segment to the streamed track `trackId`. Ignored if
   * that track isn't loaded (the user moved on). Resumes playback if the
   * player was waiting for it.
   */
  enqueue(trackId, seg) {
    if (!queue || currentTrack?.id !== trackId || !seg?.uri) return false;
    if (queue.segs.some(x => x.uri === seg.uri)) return true;
    queue.segs.push({ uri: seg.uri, startMillis: seg.startMillis, durationMillis: seg.durationMillis });
    if (seg.progress > 0) queue.estimatedMillis = Math.round(bufferedMillis() / seg.progress);
    if (queue.waiting) {
      queue.waiting = false;
      queue.index = queue.segs.length - 1;
      openSource(seg.uri, { autoplay: true });
    }
    emit(statusPayload(queue.waiting ? 'loading' : player?.playing ? 'playing' : 'paused'));
    return true;
  },

  /** Synthesis finished: no more segments. Ends a buffering wait as "finished". */
  endStream(trackId) {
    if (!queue || currentTrack?.id !== trackId) return;
    queue.partial = false;
    if (queue.waiting) {
      queue.waiting = false;
      finished = true;
      emit(statusPayload('paused'));
      emit({ type: 'finished' });
    } else {
      emit(statusPayload(player?.playing ? 'playing' : 'paused'));
    }
  },

  /**
   * Move a streamed track onto its merged file at the same position. After
   * this, seeking covers the whole utterance and the track is a plain one.
   */
  async swap(track) {
    if (!track?.uri || !currentTrack) return;
    const pos = positionMillis();
    const wasPlaying = !!(player?.playing || queue?.waiting || pendingPlay);
    const atEnd = finished;
    queue = null;
    currentTrack = { ...currentTrack, ...track, partial: false };
    emit({ type: 'track', track: currentTrack, status: wasPlaying ? 'loading' : 'paused' });
    openSource(track.uri, { atSec: atEnd ? 0 : pos / 1000, autoplay: wasPlaying });
  },

  pause() {
    pendingPlay = false;
    player?.pause();
  },

  resume() {
    if (!player) return;
    if (loaded) resumePlayer(player); else pendingPlay = true;
  },

  toggle() {
    if (!player) return;
    // A tap while loading always means "play" — never cancel the request.
    if (!loaded) { pendingPlay = true; return; }
    if (queue?.waiting) return;   // buffering: nothing to toggle yet
    if (player.playing) player.pause();
    else resumePlayer(player);
  },

  /** @param millis absolute position (clamped to what is ready while streaming) */
  async seek(millis) {
    // Not loaded yet (a seek right after play): applied once it loads —
    // seeking a player that is still opening was silently lost.
    if (player && !loaded && !queue) { pendingSeekSec = Math.max(0, millis) / 1000; return; }
    if (!player) return;
    finished = false;
    if (!queue) { await player.seekTo(Math.max(0, millis) / 1000); return; }
    const target = Math.max(0, Math.min(millis, bufferedMillis() - 250));
    const i = queue.segs.findIndex(sg => target < sg.startMillis + (sg.durationMillis || 0));
    const idx = i < 0 ? queue.segs.length - 1 : i;
    const local = (target - queue.segs[idx].startMillis) / 1000;
    queue.waiting = false;
    if (idx === queue.index) { await player.seekTo(Math.max(0, local)); return; }
    const wasPlaying = !!player.playing;
    queue.index = idx;
    openSource(queue.segs[idx].uri, { atSec: Math.max(0, local), autoplay: wasPlaying });
  },

  /** @param deltaMillis relative jump, e.g. -15000 */
  async skip(deltaMillis) {
    if (!player) return;
    if (queue) { await this.seek(positionMillis() + deltaMillis); return; }
    const target = (player.currentTime || 0) + deltaMillis / 1000;
    const max = player.duration || Infinity;
    finished = false;
    await player.seekTo(Math.min(Math.max(0, target), max));
  },

  setRate(rate) {
    try { player?.setPlaybackRate(rate, 'high'); } catch {}
  },

  async unload() {
    clearTimeout(loadTimer);
    loadTimer = null;
    statusSub?.remove?.();
    statusSub = null;
    pendingPlay = false;
    pendingSeekSec = 0;
    loaded = false;
    finished = false;
    queue = null;
    if (player) {
      const p = player;
      player = null;
      try { p.pause(); } catch {}
      lockScreen(p, false);
      try { p.remove(); } catch {}
    }
    currentTrack = null;
  },

  async stop() {
    await this.unload();
    emit({ type: 'stopped' });
  },
};

export default audioService;
