/**
 * THINKING, NOT A BUBBLE (round 85, asked for): an assistant reply that has nothing to show yet —
 * no words, no steps, no files — is not drawn as a "Thinking…" bubble (they piled up in a room where
 * the assistant then stayed silent); the line above the composer shows who is thinking, with their
 * pictures, as "… is typing" does for people. Pure — tested.
 */

/** A reply still being made with nothing to show. */
export function isBareThinking(m) {
  if (!m || m.role !== 'assistant') return false;
  if (String(m.originalText || '').trim() || m.steps?.length || m.attachments?.length || m.artifactIds?.length) return false;
  return !!(m.streaming || m.isTranslating || m.activity);
}

/** The list without those, and who is thinking (once each, by assistant). Keeps the list's identity when none. */
export function splitThinking(list) {
  let any = false;
  for (const m of list || []) if (isBareThinking(m)) { any = true; break; }
  if (!any) return { shown: list || [], thinking: [] };
  const thinking = [];
  const seen = new Set();
  const shown = [];
  for (const m of list) {
    if (!isBareThinking(m)) { shown.push(m); continue; }
    const who = m.assistantId || m.userId || m.displayName || m.id;
    if (!seen.has(who)) { seen.add(who); thinking.push({ id: who, name: m.displayName || null, activity: m.activity || null }); }
  }
  return { shown, thinking };
}
