/**
 * Runs of one sender (round 39 R2): each message's place in its run —
 * 'single' | 'first' (top) | 'middle' | 'last' (bottom, where the avatar is).
 * `data` is newest first (inverted list). A new day or 5 minutes apart starts
 * a new run. Pure (tested).
 */
export const RUN_GAP = 5 * 60 * 1000;
const senderOf = (m) => (m ? `${m.role === 'assistant' ? 'a' : 'p'}:${m.role === 'assistant' ? (m.assistantId || m.userId) : (m.userId || m.displayName || '')}` : null);
const together = (a, b) => {
  if (!a || !b || senderOf(a) !== senderOf(b)) return false;
  const ta = Date.parse(a.createdAt || ''); const tb = Date.parse(b.createdAt || '');
  if (Number.isNaN(ta) || Number.isNaN(tb)) return true;
  return Math.abs(ta - tb) < RUN_GAP && new Date(ta).toDateString() === new Date(tb).toDateString();
};
export function groupsOf(data) {
  const out = {};
  for (let i = 0; i < data.length; i += 1) {
    const m = data[i];
    const withOlder = together(m, data[i + 1]);
    const withNewer = together(m, data[i - 1]);
    const pos = withOlder && withNewer ? 'middle' : withOlder ? 'last' : withNewer ? 'first' : 'single';
    if (pos !== 'single') out[m.id] = pos;
  }
  return out;
}

