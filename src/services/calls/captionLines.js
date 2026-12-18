/** Live caption lines (round 86) — pure, tested; the store is services/calls/captions. */

/** A line in or out: the same id grows until final. Pure — tested. */
export function upsertLine(list, line, keep = 24) {
  const i = list.findIndex(x => x.key === line.key);
  const next = i >= 0 ? list.map((x, j) => (j === i ? { ...x, ...line } : x)) : [...list, line];
  return next.length > keep ? next.slice(next.length - keep) : next;
}

/**
 * The call's chat box: messages and the spoken lines, in order (round 138 — "the transcriptions of
 * live calls shouldn't be in a separate box; just in the regular chat box of the call, with an icon").
 * A spoken line already kept as a message (the speaker's device keeps its finished lines) is shown
 * once — as that message; a finished line no message came for is shown for 30 s. Pure — tested.
 */
export function chatWithCaptions(messages, lines, nameOf = () => null, now = Date.now()) {
  const said = new Set(messages.map(m => String(m.originalText || '').trim()).filter(Boolean));
  const extra = (lines || [])
    .filter(l => String(l.text || '').trim())
    .filter(l => !(l.final && said.has(String(l.text).trim())))
    .filter(l => !l.final || now - (l.at ?? now) < 30000)
    .map(l => ({ id: `cap:${l.key}`, caption: true, final: !!l.final, mine: !!l.mine, displayName: l.name || nameOf(l.from) || null,
      originalText: l.text, translated: l.translated || null, createdAt: new Date(l.at || now).toISOString() }));
  if (!extra.length) return messages;
  return [...messages, ...extra].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}
