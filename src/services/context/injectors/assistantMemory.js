/**
 * Durable notes the assistant keeps about the user, grouped by the categories
 * in its blueprint. Not conversation history: a short list the user can see
 * and delete, injected on every turn regardless of context strategy.
 */
import { blueprintOf } from '../../../features/assistants/blueprint';
import { MEMORY_HEADER } from '../../../features/assistants/rules';

export default {
  id: 'assistantMemory',
  applies: (ctx) => !!ctx.assistant?.memory?.length,
  system: (ctx) => {
    const labels = new Map((blueprintOf(ctx.assistant)?.tracks || []).map(tr => [tr.key, tr.label]));
    const groups = new Map();
    ctx.assistant.memory.forEach((m) => {
      const label = labels.get(m.track) || 'Other';
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(m.text);
    });

    if (groups.size === 1) {
      return [MEMORY_HEADER, ...[...groups.values()][0].map(t => `- ${t}`)].join('\n');
    }
    const body = [...groups.entries()]
      .map(([label, items]) => `${label}:\n${items.map(t => `- ${t}`).join('\n')}`)
      .join('\n');
    return `${MEMORY_HEADER}\n${body}`;
  },
};
