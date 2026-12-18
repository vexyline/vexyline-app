/**
 * The strategy registry. A new strategy is a file here and one entry below —
 * never a branch inside the context manager, and never a branch in a screen.
 *
 * 'summary' is an alias rather than a fourth implementation: session already
 * summarises its overflow, and having two code paths that both mean "compress
 * the old part" is how they drift apart.
 */
import none from './none';
import session from './session';
import persistent from './persistent';

export const STRATEGIES = {
  none,
  session,
  persistent,
  summary: session,
};

export const STRATEGY_IDS = Object.keys(STRATEGIES);

export { makeSummarizer, invalidateSummaries } from './summarize';
export default STRATEGIES;
