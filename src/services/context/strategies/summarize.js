import { textOf } from './shared';
import { t as tx } from '../../../i18n';
/**
 * The summariser the session strategy calls when history overflows.
 *
 * It runs on the 'intent' role, not 'chat': summarising is background work,
 * it should not burn a hosted provider's budget, and a small on-device model
 * is perfectly good at it. Assigning 'intent' to nothing (the default) means
 * it runs locally and free.
 *
 * Summaries ROLL per room (see `rolling` below): made once, extended every
 * REFRESH_AFTER messages with just the new ones, reused in between.
 *
 * A failure returns null rather than throwing: the strategy then sends the
 * verbatim window alone, which is worse but still correct.
 */
import { withRole } from '../../llm/registry';

const SYSTEM =
  'You compress a conversation into notes for another assistant to read. ' +
  'Keep decisions, facts about the user, open questions and anything referred to later. ' +
  'Drop pleasantries. Write short bullet points, no preamble, no closing remark.';

// ROLLING, per room: { ids: Set of message ids covered, text }. The window of older messages
// moves by one on every turn, so a cache keyed on the exact span missed
// EVERY time — a long conversation was re-summarised on each message. Now the
// summary is extended only when enough new messages have left the verbatim
// window (REFRESH_AFTER); until then the cached notes are reused and the few
// newer ones are added as short lines.
const rolling = new Map();
const REFRESH_AFTER = 12;
const MAX_ROOMS = 32;

const lineOf = (m, max = 400) => `${m.displayName || (m.role === 'assistant' ? 'Assistant' : 'User')}: ${textOf(m).replace(/\s+/g, ' ').slice(0, max)}`;

/**
 * @param onActivity  told what is happening ("Summarising earlier messages"):
 *        this is a SECOND model call and used to happen in silence, which is
 *        most of the unexplained wait before an answer starts.
 * @param onStep      ({ kind, ms, usage, chars }) for the turn's statistics.
 */
export function makeSummarizer({ roomId, onActivity, onStep, assistant = null }) {
  /** messages: the overflow, oldest first. → notes text, or null. */
  return async function summarize(messages) {
    if (!messages?.length) return null;
    const key = roomId || 'none';
    const prev = rolling.get(key);
    // Messages not yet in the notes (newer than what they cover).
    const fresh = prev ? messages.filter(m => !prev.ids.has(m.id)) : messages;
    if (prev && fresh.length < REFRESH_AFTER) {
      // Reuse: the notes, plus the few newer messages as short lines.
      return fresh.length ? `${prev.text}\n${fresh.map(m => `- ${lineOf(m, 200)}`).join('\n')}` : prev.text;
    }

    const transcript = fresh.map(m => lineOf(m)).join('\n').slice(0, 12000);
    const started = Date.now();
    onActivity?.(tx('steps.summarisingEarlierMessages', 'Summarising earlier messages'));
    let usage = null;
    try {
      const text = await withRole('intent', async (provider) => {
        const out = await provider.generate({
          messages: [
            { role: 'system', content: SYSTEM },
            // Extending earlier notes costs the new messages only, not the whole history again.
            { role: 'user', content: prev ? `Earlier notes:\n${prev.text}\n\nNewer messages to fold in:\n${transcript}` : transcript },
          ],
          temperature: 0.2,
          maxTokens: 450,
        });
        usage = out.usage || null;
        return out.text;
      }, { assistant });   // round 133: the assistant's own order for background work

      const clean = (text || '').trim();
      onStep?.({ kind: 'summarize', ms: Date.now() - started, usage, inChars: transcript.length, outChars: clean.length, messages: fresh.length });
      if (!clean) return prev?.text || null;

      const ids = new Set(prev ? prev.ids : []);
      messages.forEach(m => m.id && ids.add(m.id));
      rolling.delete(key);
      rolling.set(key, { ids, text: clean });
      if (rolling.size > MAX_ROOMS) rolling.delete(rolling.keys().next().value);
      return clean;
    } catch (e) {
      console.warn('[context] summarizer', e?.message);
      onStep?.({ kind: 'summarize', ok: false, ms: Date.now() - started, error: e?.detail || e?.message });
      return prev?.text || null;
    }
  };
}

/** Call when a room's messages are edited or deleted: the notes are stale. */
export function invalidateSummaries(roomId) {
  rolling.delete(roomId || 'none');
}

export default makeSummarizer;
