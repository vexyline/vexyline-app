/**
 * Undoing a recorded change to a document — through the diff engine
 * (services/edit/textEdits.revertEdits), the same one that made it.
 *
 * A revision stores, per edit, what it replaced and what it wrote, so no copy
 * of the whole document is kept. An undo applies only if the text it wrote
 * is still there; otherwise it says so instead of guessing.
 */
import { revertEdits } from '../../services/edit/textEdits';

export function revertRevision(artifact, revision) {
  const current = typeof artifact?.content === 'string' ? artifact.content : null;
  if (current == null) return { error: 'That entry has no editable text.' };
  if (!revision?.applied?.length) return { error: 'That change has nothing to undo.' };
  const r = revertEdits(current, revision.applied);
  return r.error ? { error: r.error } : { content: r.text };
}

/** A short human line for a revision, for the Changes list. */
export const describeRevision = (r) => {
  const n = r.applied?.length || 0;
  const sign = r.delta > 0 ? `+${r.delta}` : String(r.delta || 0);
  return `${n} change${n === 1 ? '' : 's'} · ${sign} chars`;
};

/** Where a revision changed things: "lines 3-5, after line 9". */
export const whereRevision = (r) => (r.applied || [])
  .map(a => (a.insert ? `after line ${a.from - 1}` : a.from === a.to ? `line ${a.from}` : `lines ${a.from}-${a.to}`))
  .join(', ');
