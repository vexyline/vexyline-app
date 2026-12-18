/**
 * Comparing times and ids (round 93): ISO times ("2026-12-05T16:07:00Z") and ids sort by their code
 * points — `localeCompare` asked the language's collator for every pair (slow in the phone app's
 * engine) and could even order them differently by locale.
 *   cmp(a, b)        -1 | 0 | 1
 *   newestFirst(k)   a sort function on a field (default createdAt), newest first
 */
export const cmp = (a, b) => {
  const x = a == null ? '' : String(a);
  const y = b == null ? '' : String(b);
  return x < y ? -1 : x > y ? 1 : 0;
};
export const newestFirst = (k = 'createdAt') => (a, b) => cmp(b?.[k], a?.[k]);
