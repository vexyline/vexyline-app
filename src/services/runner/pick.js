/**
 * Which runner a name means — ONE rule for tools, scripts and workflows.
 * Models drift ("blade" for "Blade runner", or invent "machine", "user",
 * "chat"): exact first, then a unique partial / word match; with a single
 * runner, that one. → runner | null (several runners and no clear match)
 */
export function findRunner(list, name) {
  if (!list?.length) return null;
  const want = String(name || '').trim().toLowerCase();
  if (!want) return list[0];
  const label = (r) => String(r.label || r.baseUrl || '').toLowerCase();
  const exact = list.filter(r => label(r) === want);
  if (exact.length === 1) return exact[0];
  const partial = list.filter(r => label(r).includes(want) || want.includes(label(r)));
  if (partial.length === 1) return partial[0];
  const words = new Set(want.split(/[^a-z0-9]+/).filter(w => w.length >= 3));
  const byWord = list.filter(r => label(r).split(/[^a-z0-9]+/).some(w => words.has(w)));
  if (byWord.length === 1) return byWord[0];
  return list.length === 1 ? list[0] : null;
}

/**
 * The `target` parameter for a tool: an ENUM of the real names, so the model
 * cannot invent one (with none configured, a plain string).
 */
export function targetParam(list, what = 'Machine') {
  const names = (list || []).map(r => r.label || r.baseUrl).filter(Boolean);
  return names.length
    ? { type: 'string', enum: names, description: `${what} — exactly one of: ${names.join(', ')}${names.length === 1 ? ' (the only one: may be omitted)' : ''}` }
    : { type: 'string', description: what };
}
