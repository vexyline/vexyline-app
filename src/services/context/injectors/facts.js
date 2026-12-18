import { t as tx } from '../../../i18n';
/**
 * L2 facts in the prompt: a compact Claudish block of what is CONFIRMED
 * about the user and the work — global facts (including what OTHER assistants
 * established), this assistant's own, and this room's.
 *
 * Claudish because this is machine storage: two dozen facts cost a few dozen
 * tokens where the same in prose costs hundreds. The assistant reads it and
 * answers in prose.
 *
 * Loaded by the context manager into `ctx.facts` (system() is synchronous);
 * written after a turn by memoryWriter → db/facts.js mergeFact.
 */
import { serializeClaudish } from '../claudish';
import { capabilitiesLine } from '../capabilities';

const FULL = 3;       // the most relevant, with value and attributes
const KEYS = 12;      // the next ones: keys only (recall_facts for values)

const words = (s) => new Set((String(s || '').toLowerCase().match(/[a-z0-9\u00c0-\u024f\u0400-\u04ff]{3,}/g) || []));

/**
 * Facts ranked for THIS message: shared words (key parts and value) first,
 * then confidence, then recency. Tiers keep the prompt small however many
 * facts exist: FULL in Claudish, KEYS as names only, the rest just counted.
 */
export function tierFacts(facts = [], turnText = '') {
  const want = words(turnText);
  const scored = facts.map((f) => {
    const have = words(`${String(f.key).replace(/[._]/g, ' ')} ${Array.isArray(f.value) ? f.value.join(' ') : f.value}`);
    let overlap = 0;
    have.forEach((w) => { if (want.has(w)) overlap += 1; });
    const conf = Number(f.attrs?.conf ?? f.conf ?? 0.5);
    const ts = Date.parse(f.attrs?.ts || f.ts || f.updatedAt || '') || 0;
    return { f, score: overlap * 10 + conf * 3 + ts / 1e13 };
  }).sort((a, b) => b.score - a.score).map(x => x.f);
  return { full: scored.slice(0, FULL), keys: scored.slice(FULL, FULL + KEYS), hidden: Math.max(0, scored.length - FULL - KEYS) };
}

export default {
  id: 'facts',
  applies: (ctx) => !!ctx.assistant?.id,
  system: (ctx) => {
    const parts = [];
    if (ctx.facts?.length) {
      const { full, keys, hidden } = tierFacts(ctx.facts, ctx.turnText);
      parts.push([
        `Known facts most relevant here (Claudish — key=value|attributes; reply in prose):\n${serializeClaudish(full)}`,
        keys.length ? `Also known (values via recall_facts): ${keys.map(f => f.key).join(', ')}` : '',
        hidden ? `${hidden} more facts stored — recall_facts(query) finds them.` : '',
      ].filter(Boolean).join('\n'));
    }
    // What this app cannot do right now, so nothing is promised (tool gaps).
    const gaps = capabilitiesLine(ctx.assistant);
    if (gaps) parts.push(gaps);
    return parts.length ? parts.join('\n\n') : null;
  },
  tools: (ctx) => (ctx.facts?.length > FULL ? [{
    name: 'recall_facts',
    brief: 'Values of stored facts, by key or by words.',
    description: 'Get stored facts in full: give keys (from "Also known") or a query (words to match in keys and values).',
    parameters: {
      type: 'object',
      properties: {
        keys: { type: 'array', items: { type: 'string' } },
        query: { type: 'string' },
      },
    },
    activity: () => tx('steps.recallingFacts', 'Recalling facts'),
    async run(args) {
      const keys = new Set((args.keys || []).map(String));
      const q = words(args.query || '');
      const hit = ctx.facts.filter((f) => {
        if (keys.has(f.key)) return true;
        if (!q.size) return false;
        const have = words(`${String(f.key).replace(/[._]/g, ' ')} ${Array.isArray(f.value) ? f.value.join(' ') : f.value}`);
        return [...q].some(w => have.has(w));
      }).slice(0, 20);
      return hit.length ? serializeClaudish(hit) : 'No stored fact matches.';
    },
  }] : []),
};
