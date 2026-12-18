/**
 * Retrieved reference material (app docs, notebook entries, attached files).
 * Fetched and trimmed by contextManager; this only formats it.
 */
import { KNOWLEDGE_HEADER } from '../../../features/assistants/rules';

const label = (k) => [k.title, k.heading].filter(Boolean).join(' › ') || 'Source';

export default {
  id: 'knowledge',
  applies: (ctx) => !!ctx.knowledge?.length,
  system: (ctx) => [
    KNOWLEDGE_HEADER,
    ...ctx.knowledge.map((k, i) => `[${i + 1}] ${label(k)}\n${k.text}`),
  ].join('\n\n'),
};
