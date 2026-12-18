/**
 * Compact now, expand on demand.
 *
 * Context is spent on what the model needs for THIS turn. Long things it
 * might need are kept as a short head plus a handle it can expand with a
 * tool, instead of verbatim every turn:
 *
 *   history     beyond the last KEEP_RECENT messages, a message longer than
 *               LONG_CHARS becomes its opening + "[… N words — recall_message
 *               id=…]" (injectors/recall.js reads it back from SQLite)
 *   tool data   in the agent loop, a tool result the model has already
 *               moved past shrinks to its head + how to read more (tools
 *               take `offset`), and a request over the size budget is
 *               compacted harder before it is sent
 *
 * Only when tools are offered — without them, nothing could expand a handle,
 * and the strategies' own summaries do the compressing.
 */
export const KEEP_RECENT = 4;
export const LONG_CHARS = 1500;
const HEAD_CHARS = 420;

const words = (s) => (String(s || '').match(/\S+/g) || []).length;

/** history is NEWEST FIRST (useLLM / assistantTurns order). */
export function compactHistory(history = [], { keepRecent = KEEP_RECENT, longChars = LONG_CHARS } = {}) {
  const compacted = [];
  const out = history.map((m, i) => {
    const text = m.originalText || '';
    if (i < keepRecent || text.length <= longChars || !m.id) return m;
    compacted.push(m.id);
    return {
      ...m,
      originalText: `${text.slice(0, HEAD_CHARS).trim()}…\n[Long message shortened: ${words(text)} words. `
        + `To read it in full call recall_message with id="${m.id}".]`,
    };
  });
  return { history: out, compacted };
}

export const chars = (msgs) => msgs.reduce((n, m) => n + String(m.content ?? '').length
  + (m.toolCalls ? JSON.stringify(m.toolCalls).length : 0), 0);

/**
 * Shrink tool results. `keepFrom`: index in msgs from which results are
 * kept whole (the latest round). `hard`: squeeze everything, recent too.
 * `squeezeBefore`: results before this index get the hard limit — once the
 * model is editing, the investigation that led there shrinks to heads, so an
 * edit round carries the code it touches, not the whole search history.
 * A result with a `refId` was kept whole by the task record: the model is
 * told to read it back with recall_ref instead of running the tool again.
 */
export function compactToolResults(msgs, { keepFrom = msgs.length, hard = false, squeezeBefore = 0 } = {}) {
  return msgs.map((m, i) => {
    if (m.role !== 'tool' || (!hard && i >= keepFrom)) return m;
    const limit = hard || i < squeezeBefore ? 280 : 700;
    const c = String(m.content || '');
    if (c.length <= limit + 80) return m;
    const how = m.refId
      ? `Full result kept: recall_ref id="${m.refId}" (no need to run the tool again).`
      : 'Call the tool again, with offset if it has one, to read more.';
    return { ...m, content: `${c.slice(0, limit)}\n[… shortened after use (${c.length} chars). ${how}]` };
  });
}

/** "Limit 6000, Requested 9500" and similar → the provider's token limit. */
export function parseTokenLimit(detail = '') {
  const m = /limit[^\d]{0,20}(\d{3,7})/i.exec(detail) || /maximum[^\d]{0,40}(\d{3,7})\s*tokens/i.exec(detail);
  return m ? parseInt(m[1], 10) : null;
}

export const isTooLarge = (e) => e?.status === 413
  || (e?.status === 400 && /too large|too long|context length|maximum context|reduce the length|tokens per/i.test(e?.detail || ''));
