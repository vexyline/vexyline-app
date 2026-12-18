import { t as tx } from '../../../i18n';
/**
 * The Context Card as a tool.
 *
 *   context_card   built on the phone from facts + the Notebook, SHOWN to the
 *                  user in the conversation (a private card, only they see
 *                  it) and returned to the model. Called before pulling more
 *                  context in — widening the search, merging threads,
 *                  carrying context across chats — or when the user asks
 *                  what is remembered. Not for a one-off lookup.
 *   save_facts     split a structured Notebook entry into facts (Claudish)
 *                  and merge them, when the user asks for it.
 *
 * The card costs one local build (no model call) and is capped at ~400
 * tokens, so it can't eat the window it exists to protect.
 */
import { buildContextCard } from '../contextCard';
import { importArtifactFacts } from '../factImport';
import { appGetState } from '../../appState';
import { artifactPlainText } from '../../../features/notebook/plainText';
import { canAccess } from '../../../features/notebook/access';

const THEME = { colors: {} };

export default {
  id: 'contextCard',
  applies: (ctx) => !!ctx.assistant?.id,
  system: (ctx) => (ctx.toolsOffered
    ? 'Before widening what you draw on — merging threads, carrying context from other chats, or a broad search of the library — call context_card first: the user sees what you already know and what you would use. Skip it for a simple lookup.'
    : null),
  tools: (ctx) => [
    {
      name: 'context_card',
      brief: 'Show the user what you remember and would draw on, before pulling in more context.',
      description: 'Build the context card: the strongest known facts, the Library entries relevant to this topic, and anything unsure or conflicting. It is shown to the user (only they see it) and returned to you. Call it before expanding or merging context, or when asked what you remember.',
      parameters: {
        type: 'object',
        properties: { topic: { type: 'string', description: 'What this is about, for picking relevant entries' } },
      },
      activity: () => tx('steps.buildingTheContextCard', 'Building the context card'),
      async run(args, turn) {
        const card = await buildContextCard({
          assistant: ctx.assistant,
          roomId: ctx.roomId,
          userId: ctx.userId,
          topic: args.topic || '',
        });
        turn.showCard?.(card);   // the user sees it in the conversation
        const previews = card.previews.map(p => `### ${p.title}\n${p.preview}`).join('\n\n');
        return `${card.markdown}\n\n${previews}`.trim();
      },
    },
    {
      name: 'save_facts',
      brief: 'Save a structured Library entry into remembered facts.',
      description: 'Split a Library entry that IS structured context (Claudish lines, or tagged schema/context/config/facts) into facts and remember them. Use when the user asks to save them, or after consolidating.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string', description: 'The entry id from list_artifacts' } },
        required: ['id'],
      },
      activity: () => tx('steps.savingFactsFromANotebook', 'Saving facts from a Library entry'),
      async run(args) {
        const a = (appGetState().notebook?.artifacts || []).find(x => x.id === args.id
          && canAccess(x, { assistantId: ctx.assistant?.id, roomId: ctx.roomId }));
        if (!a) return 'No entry with that id.';
        const { text } = await artifactPlainText(a, THEME);
        const r = await importArtifactFacts(a, text, {
          assistantId: ctx.assistant?.id, userId: ctx.userId, confirmed: true,
        });
        if (r.notFunctional) return 'That entry is prose, not structured context: nothing to split. Facts are lines like habits.smoking.frequency=never|conf:1.0.';
        return `Remembered ${r.merged} fact(s)${r.skipped ? `, skipped ${r.skipped}` : ''}${r.errors.length ? `; ${r.errors.length} line(s) could not be read` : ''}.`;
      },
    },
  ],
};
