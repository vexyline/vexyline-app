import { createSlice } from '@reduxjs/toolkit';

/**
 * Global audio player state. Kept deliberately small: the actual `Audio.Sound`
 * lives in services/audioService and pushes status updates in here, so playback
 * survives navigation and screen unmounts (Spotify-style mini player).
 *
 * `positionMillis` is written several times a second, so every consumer should
 * select a single field. Selecting the whole slice re-renders on every tick.
 */
const initialState = {
  track: null,      // { id, uri, title, subtitle, roomId, messageId, artifactId, cues }
  status: 'idle',   // 'idle' | 'loading' | 'playing' | 'paused' | 'error'
  positionMillis: 0,
  durationMillis: 0,
  // Streamed tracks (audio still being synthesised): how much is ready.
  bufferedMillis: null,
  streaming: false,
  expanded: false,  // full-screen player overlay open
  rate: 1.0,
  error: null,
  // Set by seekRequested. Status events already in flight when a seek fires
  // carry the OLD position; applying them makes the bar snap backwards for a
  // frame or two, which is what read as "seeking doesn't work".
  ignorePositionUntil: 0,
  // What happens when a track ends (round 36 A1): 'once' stop · 'order' the
  // next one · 'shuffle' a random other · 'one' this again · 'all' the next,
  // from the start again after the last.
  order: 'once',
};

const playerSlice = createSlice({
  name: 'player',
  initialState,
  reducers: {
    setOrder(state, { payload }) { state.order = ORDER_MODES.includes(payload) ? payload : 'once'; },
    loadTrack(state, action) {
      state.track = action.payload;
      state.status = 'loading';
      state.positionMillis = 0;
      state.durationMillis = action.payload?.durationMillis || 0;
      state.bufferedMillis = null;
      state.streaming = !!action.payload?.partial;
      state.error = null;
      state.ignorePositionUntil = 0;
    },

    playbackStatus(state, action) {
      const { status, positionMillis, durationMillis, bufferedMillis, streaming } = action.payload;
      if (status) state.status = status;
      if (streaming !== undefined) state.streaming = !!streaming;
      state.bufferedMillis = streaming ? (bufferedMillis ?? state.bufferedMillis) : null;
      if (durationMillis) state.durationMillis = durationMillis;
      if (positionMillis == null) return;

      const locked = state.ignorePositionUntil > Date.now();
      // Accept a locked update only once the engine has actually reached the
      // target — that's the signal the seek landed, so unlock immediately.
      const arrived = Math.abs(positionMillis - state.positionMillis) < 500;
      if (!locked || arrived) {
        state.positionMillis = positionMillis;
        state.ignorePositionUntil = 0;
      }
    },

    /** Optimistic position + a short window where stale ticks are dropped. */
    seekRequested: {
      reducer(state, action) {
        const { ms, at } = action.payload;
        state.positionMillis = Math.max(0, Math.min(state.durationMillis || 0, ms));
        state.ignorePositionUntil = at + 700;
      },
      prepare(ms) { return { payload: { ms, at: Date.now() } }; },
    },

    /** Segments arriving from a streaming synthesis extend the live track. */
    trackExtended(state, action) {
      if (!state.track || state.track.id !== action.payload.trackId) return;
      const { durationMillis, cues } = action.payload;
      if (durationMillis) state.durationMillis = durationMillis;
      if (cues) state.track = { ...state.track, cues };
    },

    setRate(state, action) { state.rate = action.payload; },
    setExpanded(state, action) { state.expanded = action.payload; },
    setError(state, action) { state.status = 'error'; state.error = action.payload; },
    stopPlayback() { return { ...initialState }; },
  },
});

export const ORDER_MODES = ['once', 'order', 'shuffle', 'one', 'all'];

export const {
  setOrder, loadTrack, playbackStatus, seekRequested, trackExtended,
  setRate, setExpanded, setError, stopPlayback,
} = playerSlice.actions;

export default playerSlice.reducer;
