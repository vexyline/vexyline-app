import { estimateTokens } from '../llm/types';

/**
 * A budget is a ledger, not a limit check.
 *
 * Priority order is fixed and deliberate: system prompt → injectors → the
 * current turn → retrieved chunks → recent history → summarised history. When
 * room runs out, history degrades to summary BEFORE retrieval is cut, because
 * a retrieved fact usually carries more than a verbatim old turn.
 *
 * Everything it spends is recorded, so the snapshot panel can show where the
 * window went — which is the only way a user can understand why the assistant
 * "forgot" something.
 */
export function makeBudget(contextWindow = 4096, { reserveOut = 1024 } = {}) {
  const total = Math.max(512, contextWindow - reserveOut);
  const spent = [];
  let used = 0;

  return {
    total,
    get used() { return used; },
    get left() { return Math.max(0, total - used); },

    /** Record a spend. Returns false when it did not fit. */
    take(label, content) {
      const cost = typeof content === 'number' ? content : estimateTokens(content);
      if (cost > total - used) return false;
      used += cost;
      spent.push({ label, tokens: cost });
      return true;
    },

    fits(content) {
      const cost = typeof content === 'number' ? content : estimateTokens(content);
      return cost <= total - used;
    },

    report() {
      return {
        contextWindow,
        reserveOut,
        available: total,
        used,
        left: Math.max(0, total - used),
        spent: spent.slice(),
      };
    },
  };
}

export default makeBudget;
