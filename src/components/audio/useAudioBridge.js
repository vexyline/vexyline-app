/**
 * The one place service events become redux state. Mount exactly once, at the
 * root, ABOVE any early return — a host that unmounts when idle would tear
 * down the subscription and the next play() would never report status.
 */
import { useEffect } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { afterEnd, listOf, trackFor } from '../../features/audio/audioQueue';
import audioService from '../../services/audioService';
import {
  playbackStatus, stopPlayback, setError, loadTrack,
} from '../../store/slices/playerSlice';

export function useAudioBridge() {
  const dispatch = useDispatch();
  const store = useStore();

  useEffect(() => audioService.subscribe((evt) => {
    switch (evt.type) {
      case 'status':
        dispatch(playbackStatus(evt));
        if (evt.status === 'error') dispatch(setError(evt.error));
        break;
      case 'track':    dispatch(loadTrack(evt.track)); break;
      case 'finished': {
        dispatch(playbackStatus({ status: 'paused', positionMillis: 0 }));
        // The player's order mode decides what comes next (round 36 A1).
        const st = store.getState();
        const track = st.player?.track;
        const next = afterEnd(track, listOf(track, st.notebook?.artifacts || []), st.player?.order || 'once');
        if (next) {
          const t = next.same ? track : trackFor(next, track?.context || (track?.artifactId ? { kind: 'notebook' } : null));
          setTimeout(() => { if (!next.same) dispatch(loadTrack(t)); audioService.play(t); }, 250);
        }
        break;
      }
      case 'stopped':  dispatch(stopPlayback()); break;
      default: break;
    }
  }), [dispatch, store]);

  // NOT `unload` on unmount of a player component — only on app teardown.
  // The old cleanup ran whenever the host re-rendered into an idle state.
}
