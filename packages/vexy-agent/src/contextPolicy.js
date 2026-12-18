/**
 * THE CONTEXT POLICY for tool work — what each round carries.
 *
 * Old policy: every tool result older than the latest round shrank to ~700
 * characters, at once. Cheap per round, but the model lost what it had just
 * read and read it again (and again). New policy, like a long-context coding
 * agent:
 *   1. Reads are not kept in the history at all once used: their lines live
 *      in the WORKING SET (always current), so the history keeps a pointer.
 *   2. Everything else stays WHOLE while the request fits comfortably
 *      (≤ `roomy` of the budget).
 *   3. Over that, older results shrink to their heads (newest kept), then —
 *      still over — everything but the latest round is squeezed hard.
 * `msgs` items: { role, content, name?, toolCalls?, refId? }.
 */
export const READ_TOOLS = new Set(['read_file', 'read_lines']);

export const charsOf = (msgs) => msgs.reduce((n, m) => n + String(m.content ?? '').length
  + (m.toolCalls ? JSON.stringify(m.toolCalls).length : 0), 0);

function shrink(m, limit) {
  const c = String(m.content || '');
  if (c.length <= limit + 80) return m;
  const how = m.refId
    ? `Full result kept: recall_ref id="${m.refId}" (no need to run the tool again).`
    : 'Call the tool again, with offset if it has one, to read more.';
  return { ...m, content: `${c.slice(0, limit)}\n[… shortened after use (${c.length} chars). ${how}]` };
}

/**
 * → { msgs, stage } — stage: 'whole' | 'heads' | 'hard' (for the trace).
 * latestRound: index from which messages belong to the latest round (kept).
 * workingSet: true when read results are mirrored in the working set.
 */
export function shapeToolHistory(msgs, { budgetChars, latestRound = msgs.length, workingSet = false, roomy = 0.6 } = {}) {
  let out = msgs;
  if (workingSet) {
    out = out.map((m, i) => (m.role === 'tool' && READ_TOOLS.has(m.name) && i < latestRound && String(m.content || '').length > 240 && !/^(No file|NOT |Which workspace)/.test(String(m.content))
      ? { ...m, content: `${String(m.content).split('\n')[0].slice(0, 200)}\n[Its lines are in the WORKING SET above, kept current — read them there.]` }
      : m));
  }
  if (!budgetChars || charsOf(out) <= budgetChars * roomy) return { msgs: out, stage: 'whole' };
  // Heads for older results, newest first kept longest.
  out = out.map((m, i) => (m.role === 'tool' && i < latestRound ? shrink(m, i < latestRound - 6 ? 280 : 900) : m));
  if (charsOf(out) <= budgetChars) return { msgs: out, stage: 'heads' };
  out = out.map((m, i) => (m.role === 'tool' && i < latestRound ? shrink(m, 200) : m));
  if (charsOf(out) > budgetChars) out = out.map(m => (m.role === 'tool' ? shrink(m, 600) : m));
  return { msgs: out, stage: 'hard' };
}

/** How much of the request the working set may take: a share of the budget, floor and ceiling. */
export const workingSetBudget = (requestChars) => Math.max(6000, Math.min(160000, Math.round((requestChars || 24000) * 0.4)));
