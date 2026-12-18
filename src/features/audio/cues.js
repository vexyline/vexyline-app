/**
 * Cue lookup. Called on every position tick (4–10 Hz), so it must not be a
 * linear scan over a few hundred sentences — binary search, and the caller
 * memoises the result so the highlight only re-renders when the INDEX
 * changes, not on every tick.
 */
export function cueIndexAt(cues, positionMillis) {
  if (!cues?.length) return -1;
  let lo = 0, hi = cues.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = cues[mid];
    if (positionMillis < c.startMillis) hi = mid - 1;
    else if (positionMillis >= c.endMillis) { found = mid; lo = mid + 1; }
    else return mid;
  }
  // Between two cues (inside an inter-sentence gap): keep the last one lit
  // rather than flashing back to nothing.
  return found;
}

export const cueStart = (cues, i) => cues?.[i]?.startMillis ?? 0;
