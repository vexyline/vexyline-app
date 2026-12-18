/**
 * LIVE WORDS for hosted speech to text (round 85, asked for — only "Listening…" until you stopped):
 * every few seconds the part since the last cut is written down; a long part is cut at its quietest
 * moment and kept, so each second is sent only a few times. Pure — tested; used by hooks/useSTT.
 */
export const LIVE_EVERY_MS = 2500;
const LIVE_MIN = 12;     // chunks (100 ms each) before a part is worth writing down
const LIVE_CUT = 100;    // a part this long (10 s) is cut and kept
/**
 * What to write down now, from the chunks' loudness since `seg`: null (too little), or { to, cut } —
 * cut: the part ends at the quietest chunk of its last 2 s and is kept; else it is everything so far.
 */
export function livePlan(levels, seg) {
  const n = levels.length;
  if (n - seg < LIVE_MIN) return null;
  if (n - seg < LIVE_CUT) return { to: n, cut: false };
  let best = n - 1;
  for (let i = Math.max(seg + 1, n - 20); i < n; i++) if (levels[i] <= levels[best]) best = i;
  return { to: best + 1, cut: true };
}
/** Two pieces of transcript, one space between. */
export const joinWords = (a, b) => [String(a || '').trim(), String(b || '').trim()].filter(Boolean).join(' ');


// ── Live captions in a call (round 86) — pure, tested ──
export const CAPTION_EVERY_MS = 1500;
/**
 * What to do with the microphone's chunks (100 ms each, their loudness) since `seg`, `sent` of them
 * already written down as a partial line:
 *   { act: 'wait' }                      too little, or nothing new
 *   { act: 'drop', to }                  only silence: skip it (nothing is sent — no cost)
 *   { act: 'send', to, final }           write [seg, to) down; final: the line is done (a pause after
 *                                        speech, or 10 s long — cut at its quietest moment)
 */
export function captionPlan(levels, seg, sent = seg, speech = 0.05) {
  const n = levels.length;
  if (n - seg < 8) return { act: 'wait' };
  let spoke = false;
  for (let i = seg; i < n; i++) if (levels[i] >= speech) { spoke = true; break; }
  if (!spoke) return n - seg >= 30 ? { act: 'drop', to: n - 5 } : { act: 'wait' };
  let quietTail = true;
  for (let i = Math.max(seg, n - 8); i < n; i++) if (levels[i] >= speech) { quietTail = false; break; }
  if (quietTail) return { act: 'send', to: n, final: true };
  if (n - seg >= 100) {
    let best = n - 1;
    for (let i = Math.max(seg + 1, n - 20); i < n; i++) if (levels[i] <= levels[best]) best = i;
    return { act: 'send', to: best + 1, final: true };
  }
  return n - sent >= 10 ? { act: 'send', to: n, final: false } : { act: 'wait' };
}

/**
 * Hands-free voice mode (round 86): has the person spoken (≥ 0.4 s of speech) and then paused for
 * `pause` chunks (100 ms each)? Pure — tested.
 */
export function pauseAfterSpeech(levels, pause = 12, speech = 0.05) {
  const n = levels.length;
  if (n < pause + 4) return false;
  for (let i = n - pause; i < n; i++) if (levels[i] >= speech) return false;
  let spoken = 0;
  for (let i = 0; i < n - pause; i++) if (levels[i] >= speech) spoken += 1;
  return spoken >= 4;
}
