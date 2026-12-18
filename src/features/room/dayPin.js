/**
 * Where the room's day badge sits (round 116 — StickyDay.js draws it). Pure — tested; a worklet, so
 * the UI thread runs it every scroll frame.
 */
export const CHIP_H = 24;   // the chip's height (11.5 pt text, 4 + 4 padding, hairline border)
const GAP = 8;              // between the pinned badge and the separator pushing it up

/**
 * `ys`: separator id → its chip's top (page coordinates); `line`: where the badge rests; `rideId`: the
 * conversation's first separator when it is loaded (the badge rides it down to its place).
 * → { id (the separator the badge shows, or null: the oldest message's day), y }.
 *   · the separator that last passed the line (the lowest one at or above it) is the badge's day;
 *   · none passed, and the first separator of the conversation is below the line: the badge rides it;
 *   · the next separator below pushes the badge up when it comes within a chip and a gap.
 */
export function pinState(ys, line, chipH = CHIP_H, rideId = null) {
  'worklet';
  let cur = null; let curY = -Infinity; let next = Infinity;
  for (const k in ys) {
    const v = ys[k];
    if (v <= line + 0.5) { if (v > curY) { curY = v; cur = k; } } else if (v < next) next = v;
  }
  let id = cur; let y = line;
  if (cur === null && rideId != null && ys[rideId] != null) {
    id = rideId; y = ys[rideId]; next = Infinity;
    for (const k in ys) if (k !== rideId && ys[k] > y && ys[k] < next) next = ys[k];
  }
  if (next - y < chipH + GAP) y = next - chipH - GAP;
  return { id, y };
}
