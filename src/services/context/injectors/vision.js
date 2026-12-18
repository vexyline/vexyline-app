import { t as tx } from '../../../i18n';
/**
 * look_again: the answering model can't see the photo — it got a short
 * description (services/vision/describe.js). When it needs a detail the
 * description doesn't have, it asks a NARROW question, and only that
 * question goes back to the vision model with the photo. Offered only on
 * turns that carry photos (ctx.images).
 */
import { describeImages } from '../../vision/describe';
import { readBytes } from '../../documents/storage';

export default {
  id: 'vision',
  applies: (ctx) => !!ctx.images?.length,
  system: (ctx) => (ctx.toolsOffered
    ? 'The user attached photo(s); you get a short description, not the image. For a detail it lacks, call look_again with a narrow question.'
    : null),
  tools: (ctx) => [{
    name: 'look_again',
    description: 'Ask the vision model one specific question about the attached photo(s), e.g. "what exact model number is printed on the label?"',
    parameters: {
      type: 'object',
      properties: { question: { type: 'string', description: 'One narrow question about the photo' } },
      required: ['question'],
    },
    activity: (a) => tx('steps.lookingAgain', 'Looking again: {{p1}}', { p1: String(a?.question || '').slice(0, 50) }),
    async run(args, turn) {
      const r = await describeImages({
        images: ctx.images, question: String(args.question || ''), assistant: ctx.assistant, readBytes, signal: turn.signal, roomId: ctx.roomId || null,
      });
      return r.text || 'The vision model had nothing to add.';
    },
  }],
};
