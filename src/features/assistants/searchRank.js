/**
 * FINDING ASSISTANTS BY WHAT YOU TYPE (round 42 R1): the @handle first, then
 * the name, then what it does. Pure (tested). A smarter, by-meaning search can
 * replace the score later without changing the callers.
 *
 *   rankAssistants(list, query, handleOf) → the matches, best first
 */
export function scoreAssistant(a, q, handleOf) {
  const query = String(q || '').trim().toLowerCase().replace(/^@/, '');
  if (!query) return 0;
  const h = String(handleOf(a) || '').toLowerCase();
  const n = String(a.name || '').toLowerCase();
  const d = String(a.description || '').toLowerCase();
  if (h === query) return 100;
  if (h.startsWith(query)) return 85;
  if (n === query) return 75;
  if (n.startsWith(query)) return 65;
  if (h.includes(query)) return 55;
  if (n.split(/\s+/).some(w => w.startsWith(query))) return 50;
  if (n.includes(query)) return 40;
  if (d.includes(query)) return 20;
  return 0;
}

export function rankAssistants(list = [], q = '', handleOf = (a) => a.handle) {
  return list.map(a => ({ a, s: scoreAssistant(a, q, handleOf) })).filter(x => x.s > 0)
    .sort((x, y) => y.s - x.s || String(x.a.name).localeCompare(String(y.a.name))).map(x => x.a);
}
