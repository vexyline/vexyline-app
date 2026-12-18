import { toTurn, costOf, hasText, emptyPointers } from './shared';

const MAX_VERBATIM = 40;

/**
 * The room's own history, newest first, taken until the budget runs out.
 *
 * What doesn't fit is SUMMARISED, not dropped. Dropping is what makes an
 * assistant appear to develop amnesia halfway through a long conversation with
 * no indication that anything happened; a summary keeps the thread coherent
 * and, because the summarised ids are recorded as pointers, the user can see
 * exactly which messages were compressed.
 *
 * The verbatim cap exists separately from the budget: forty recent turns is
 * already more than any answer needs, and a 200k-window model would otherwise
 * ship the entire room on every message for no benefit and real money.
 */
export default async function session({
  turnMessages, budget, history = [], summarize, multiparty,
}) {
  const verbatim = [];
  const overflow = [];

  for (const m of history) {
    if (!hasText(m)) continue;
    const cost = costOf(m);
    if (verbatim.length < MAX_VERBATIM && budget.fits(cost)) {
      budget.take('history', cost);
      verbatim.push(m);
    } else {
      overflow.push(m);
    }
  }

  const messages = [];
  let summaryText = null;

  if (overflow.length && summarize) {
    try {
      // Oldest first: a summariser reads a transcript, not a reversed feed.
      summaryText = await summarize(overflow.slice(0, 60).reverse());
    } catch (e) {
      console.warn('[context] summarize failed', e?.message);
    }
    if (summaryText && budget.fits(summaryText)) {
      budget.take('summary', summaryText);
      messages.push({
        role: 'system',
        content: `Earlier in this conversation:\n${summaryText}`,
      });
    } else {
      summaryText = null;
    }
  }

  messages.push(
    ...verbatim.slice().reverse().map(m => toTurn(m, { multiparty })),
    ...turnMessages.map(m => toTurn(m, { multiparty })),
  );

  return {
    messages,
    pointers: {
      ...emptyPointers(),
      verbatimMessageIds: verbatim.map(m => m.id).filter(Boolean),
      summarizedMessageIds: overflow.map(m => m.id).filter(Boolean),
      summaryIncluded: !!summaryText,
    },
  };
}
