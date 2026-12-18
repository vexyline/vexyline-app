/**
 * Pull one JSON object out of model output. Small models wrap it in fences,
 * prefix "Sure! Here it is:", or leave trailing commas; all of that is
 * tolerated. Returns null rather than throwing.
 */
export function parseJsonObject(text) {
  if (!text || typeof text !== 'string') return null;
  const s = text.replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  const body = s.slice(a, b + 1);
  const candidates = [body, body.replace(/,\s*([}\]])/g, '$1')];
  for (const c of candidates) {
    try {
      const v = JSON.parse(c);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    } catch { /* try next */ }
  }
  return null;
}
