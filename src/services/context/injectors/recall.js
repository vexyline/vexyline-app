import { t as tx } from '../../../i18n';
/**
 * recall_message: expand a message the context compacted (see compact.js).
 * Reads the stored message from SQLite, a page at a time.
 */
import { getMessage } from '../../../db/messages';

const PAGE = 5000;

export default {
  id: 'recall',
  applies: () => true,
  system: () => null,   // the compacted text itself says how to expand it
  tools: () => [{
    name: 'recall_message',
    description: 'Read an earlier message of this conversation in full, when it was shortened. Use the id from the "[Long message shortened …]" note.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The message id from the note' },
        offset: { type: 'integer', description: 'Character offset to continue from (default 0)' },
      },
      required: ['id'],
    },
    activity: () => tx('steps.rereadingAnEarlierMessage', 'Rereading an earlier message'),
    async run(args) {
      const m = await getMessage(String(args.id || ''));
      if (!m) return 'That message no longer exists.';
      const text = m.originalText || '';
      const from = Math.max(0, parseInt(args.offset, 10) || 0);
      const part = text.slice(from, from + PAGE);
      const more = from + PAGE < text.length ? `\n[… continues: call recall_message with offset=${from + PAGE}]` : '';
      return `${m.role === 'assistant' ? 'Earlier reply' : 'Earlier message'} (${text.length} chars):\n\n${part}${more}`;
    },
  }],
};
