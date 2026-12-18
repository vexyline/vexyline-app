/**
 * Narrow selectors for the player, in one place.
 *
 * `positionMillis` is written several times a second, so `useSelector(st =>
 * st.player)` re-renders its consumer on every tick. Every player component
 * reads through these instead.
 */
import { useSelector } from 'react-redux';

export const useHasTrack    = () => useSelector(st => !!st.player.track);
export const useTrackId     = () => useSelector(st => st.player.track?.id ?? null);
export const useTrackTitle  = () => useSelector(st => st.player.track?.title ?? '');
export const useTrackCues   = () => useSelector(st => st.player.track?.cues ?? null);
/** The track's text when it has no timed cues (a spoken entry): shown in the full player. */
export const useTrackText   = () => useSelector(st => st.player.track?.text ?? null);
export const usePlayerStatus= () => useSelector(st => st.player.status);
export const useIsPlaying   = () => useSelector(st => st.player.status === 'playing');
export const usePosition    = () => useSelector(st => st.player.positionMillis);
export const useDuration    = () => useSelector(st => st.player.durationMillis);
export const useExpanded    = () => useSelector(st => st.player.expanded);

/** True when `id` is the loaded track. Cheap enough to call per row. */
export const useIsCurrent = (id) =>
  useSelector(st => !!id && st.player.track?.id === id);

export const fmtTime = (ms = 0) => {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
