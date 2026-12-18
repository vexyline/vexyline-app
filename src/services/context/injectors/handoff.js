import { t as tx } from '../../../i18n';
/**
 * hand_off: one assistant passes the next step to another.
 *
 * The assistant finishes its own reply; then the named assistant takes a
 * turn with the instructions — shown in the conversation as a message from
 * the first to the second, so the user sees the collaboration. Everyone
 * reads the same visible thread. Chains stop after MAX_HANDOFFS
 * (services/chat/assistantTurns.js) so two assistants can't loop.
 *
 * Instructions may be Claudish when compact coordination is enough; what the
 * user reads stays prose.
 */
import { appGetState } from '../../appState';

const others = (ctx) => (appGetState().contacts?.contacts || [])
  .filter(c => c.type === 'assistant' && c.id !== ctx.assistant?.id);

export default {
  id: 'handoff',
  applies: (ctx) => !!ctx.assistant?.id && others(ctx).length > 0,
  system: (ctx) => (ctx.toolsOffered
    ? `Other assistants you can hand a step to: ${others(ctx).slice(0, 8).map(a => a.name).join(', ')}. Use hand_off when another is better placed for the next step; say so in your reply.`
    : null),
  tools: (ctx) => [{
    name: 'hand_off',
    brief: 'Pass the next step to another assistant, with instructions.',
    description: 'Hand the next step to another assistant. After your reply, it takes a turn with your instructions, visibly in the conversation. Write instructions it can act on without your context: what to do, what you found, what to return. They may be Claudish lines when compact coordination is enough.',
    parameters: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'The other assistant\'s name' },
        instructions: { type: 'string', description: 'What it should do next' },
      },
      required: ['to', 'instructions'],
    },
    activity: (a) => tx('steps.handingOffTo', 'Handing off to {{p1}}', { p1: a?.to || 'another assistant' }),
    async run(args, turn) {
      const target = others(ctx).find(a => a.name.toLowerCase() === String(args.to || '').toLowerCase().trim());
      if (!target) return `No assistant called "${args.to}". Available: ${others(ctx).map(a => a.name).join(', ')}.`;
      turn.handoff = { assistantId: target.id, name: target.name, instructions: String(args.instructions || '').slice(0, 4000) };
      return `${target.name} will take the next turn after your reply. Finish your reply for the user now.`;
    },
  }],
};
