/** @handles and #tags — pure (round 41 S6): used by the composer, the bubbles and the chat services. */
export const tagOf = (name) => String(name || '').toLowerCase().trim().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
/**
 * An assistant's @handle (round 41 S6): its name as one word ("Part Part2" →
 * part-part2) — what the @ helper puts in a message, a link there, and what
 * the host and the phone match. "@Part Part2" was two words: half a link.
 */
export const assistantHandle = (a) => (a?.handle ? String(a.handle).replace(/^@/, '') : tagOf(a?.name));

/**
 * The @ list without doubles (round 41 S6): an assistant that is both in the
 * server and one of mine shows once (`sa:<id>` and `<id>` are the same one),
 * and two entries with the same handle are one.
 */
export function dedupeMentions(list) {
  const ids = new Set(); const handles = new Set(); const out = [];
  for (const p of list || []) {
    const id = String(p.id || '').replace(/^sa:/, '');
    const h = (p.handle || '').toLowerCase();
    if (ids.has(id) || (h && handles.has(h))) continue;
    ids.add(id); if (h) handles.add(h);
    out.push(p);
  }
  return out;
}


/**
 * Is "@token" in `text` as a WHOLE handle (round 116 — "I have an assistant with handle
 * @vexy-architect and when I mention it the regular @vexy assistant tries to respond"): "@vexy" is not
 * in "@vexy-architect", "@vexy.pro" or "x@vexy"; it is in "@vexy, hi" and "(@Vexy)". Case-insensitive.
 * Pure — tested.
 */
export function namesHandle(text, token) {
  const t = String(token || '').toLowerCase().trim();
  if (!t) return false;
  const s = String(text || '').toLowerCase();
  const word = /[a-z0-9_-]/;
  for (let i = s.indexOf(`@${t}`); i !== -1; i = s.indexOf(`@${t}`, i + 1)) {
    const before = i ? s[i - 1] : '';
    const after = s[i + 1 + t.length] || '';
    const next = s[i + 2 + t.length] || '';
    if (before && /[a-z0-9_.-]/.test(before)) continue;
    if (word.test(after) || (after === '.' && /[a-z0-9]/.test(next))) continue;
    return true;
  }
  return false;
}
