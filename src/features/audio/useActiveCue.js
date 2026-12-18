import { useSelector } from 'react-redux';
import { cueIndexAt } from './cues';

/** Index only — a primitive, so consumers re-render once per sentence. */
export function useActiveCue(cues) {
  return useSelector(st => (st.player.track ? cueIndexAt(cues, st.player.positionMillis) : -1));
}
