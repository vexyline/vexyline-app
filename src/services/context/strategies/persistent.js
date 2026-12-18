import session from './session';

const MAX_CHUNKS = 6;

/**
 * Session plus retrieval across other rooms and attached artifacts.
 *
 * Retrieval is charged to the budget BEFORE history, and that ordering is the
 * whole point: history can degrade to a summary and still carry its meaning,
 * a retrieved chunk cannot degrade at all — half a quoted paragraph is worse
 * than none. So retrieval takes its space first and history lives on what is
 * left.
 *
 * Chunks are labelled [1], [2]… so the model can cite them and the snapshot
 * can resolve the citation back to a page and offset in the original.
 */
export default async function persistent(ctx) {
  const { budget, retrieval, turnMessages } = ctx;

  const query = turnMessages
    .map(m => m.originalText ?? m.content ?? '')
    .join(' ')
    .slice(0, 500)
    .trim();

  let candidates = [];
  if (retrieval?.search && query) {
    try {
      candidates = await retrieval.search(query, { limit: MAX_CHUNKS });
    } catch (e) {
      // Retrieval is an enhancement. Losing it degrades the answer; failing
      // the turn over it loses the answer entirely.
      console.warn('[context] retrieval failed', e?.message);
    }
  }

  const used = [];
  for (const c of candidates) {
    if (!budget.fits(c.text)) break;
    budget.take('retrieval', c.text);
    used.push(c);
  }

  const base = await session(ctx);

  const messages = used.length
    ? [
        {
          role: 'system',
          content: [
            'Relevant material from the user\'s documents and past conversations.',
            'Cite it as [1], [2] when you use it, and say so when it does not answer the question.',
            '',
            ...used.map((c, i) => `[${i + 1}] ${c.text}`),
          ].join('\n'),
        },
        ...base.messages,
      ]
    : base.messages;

  return {
    messages,
    pointers: { ...base.pointers, chunkIds: used.map(c => c.id) },
  };
}
