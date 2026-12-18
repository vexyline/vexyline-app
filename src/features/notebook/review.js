/**
 * REVIEW STATES of a picture (round 54) — separate words for separate decisions, so "continue
 * with this" never becomes an approval by accident:
 *
 *   reference-selected   picked as a reference for the next attempts (NOT an approval)
 *   candidate            made, not looked at by a person            (every generated picture)
 *   human-reviewed       a person looked at it
 *   identity-approved    a person says the identity matches
 *   approved-for-dataset a person approved it for a dataset
 *   rejected             a person (or an assistant on their word) set it aside
 *
 * Approvals are set ONLY by the person, in the picture's info — never by an assistant or a
 * workflow. Pure — tested.
 */
export const REVIEW_STATES = ['reference-selected', 'candidate', 'human-reviewed', 'identity-approved', 'approved-for-dataset', 'rejected'];
export const APPROVALS = new Set(['human-reviewed', 'identity-approved', 'approved-for-dataset']);
/** What an assistant or a workflow may set. */
export const ASSISTANT_MAY = new Set(['reference-selected', 'candidate', 'rejected']);

export const reviewOf = (a) => a?.review?.state || (a?.generation ? 'candidate' : null);

/** → { review } patch, or { error }. by: 'person' | 'assistant' | 'workflow'. */
export function setReview(a, state, by = 'person', note = null) {
  if (!REVIEW_STATES.includes(state)) return { error: `Unknown review state "${state}". One of: ${REVIEW_STATES.join(', ')}.` };
  if (by !== 'person' && !ASSISTANT_MAY.has(state)) return { error: `Only the person can set "${state}" (in the picture's info). You may set: ${[...ASSISTANT_MAY].join(', ')}.` };
  const history = [...(a?.review?.history || []), { state, by, at: new Date().toISOString(), ...(note ? { note: String(note).slice(0, 200) } : {}) }].slice(-12);
  return { review: { state, by, at: history[history.length - 1].at, history } };
}

/** "review: candidate" — for list_images. */
export const reviewLine = (a) => { const s = reviewOf(a); return s ? ` · review: ${s}` : ''; };
