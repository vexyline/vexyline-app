/**
 * Kokoro gives no word timestamps. Within one sentence (whose start and end
 * are measured exactly), spreading time by word length plus a pause weight for
 * trailing punctuation tracks speech closely enough for highlighting.
 */
const PAUSE = { ',': 3, ';': 4, ':': 4, '—': 4, '–': 3 };
const STRIP = /[.,!?;:"'()[\]…—–-]/g;

/** Sentence cues → estimated word cues. */
export function wordCues(cues) {
  const out = [];
  (cues || []).forEach((cue) => {
    const tokens = String(cue.text || '').match(/\S+/g) || [];
    if (!tokens.length) return;

    const weights = tokens.map(
      w => (w.replace(STRIP, '').length || 1) + (PAUSE[w[w.length - 1]] || 0),
    );
    const total = weights.reduce((a, b) => a + b, 0);
    const span = cue.endMillis - cue.startMillis;

    let acc = 0;
    tokens.forEach((text, i) => {
      const startMillis = cue.startMillis + (span * acc) / total;
      acc += weights[i];
      out.push({ text, startMillis, endMillis: cue.startMillis + (span * acc) / total });
    });
  });
  return out;
}

/** Index of the word being spoken at `ms`, or -1 before the first. */
export function wordAt(words, ms) {
  let lo = 0;
  let hi = words.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].startMillis <= ms) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
