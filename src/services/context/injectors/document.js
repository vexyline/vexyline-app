import { placeFor } from '../place';
import { t as tx } from '../../../i18n';
/**
 * create_document: long deliverables go to the Notebook, not the chat.
 *
 * When the user asks for a report, an article, a podcast script, a guide —
 * anything long enough to keep — the model calls this first, then writes the
 * whole document as its next output. The turn engine streams that output into
 * a `report` artifact and leaves a short link in the conversation
 * (services/context/agent.js, DOCUMENT MODE).
 */
// Terse: in every prompt that offers the tool.
const RULES = 'Documents: an "artifact", "document" or "Library entry" is what YOU create with create_document — no app feature to look up. Never for apps or their code (App entries: open_app / create_app_project). For a report, article, script, guide or anything long to keep: call create_document, then reply with only the full document in Markdown. Several separate documents: one at a time — create_document, its full text, then create_document again for the next.';

const APP_WORDS = /\b(app|apps|web ?app|mini ?app|website|web ?page|landing page|game|calculator|tracker|widget|html page|react component)\b/i;
const BUILD_WORDS = /\b(make|build|create|write|code|develop|program|design|improve|fix|change|edit|update)\b/i;
/** "Make an app that…" / a title like "Calculator app" — not a report ABOUT apps. */
// Writing ABOUT apps (a report on how building one went, an analysis, feedback).
const ABOUT = /\b(report|article|essay|summary|guide|review|comparison|plan|notes|analysis|improvements?|issues|problems|performance|feedback|post-?mortem|retrospective|lessons|findings|proposal|recommendations?|document|write-?up)\b/i;
export function looksLikeAppRequest(turnText = '', title = '') {
  const t = String(turnText || '');
  if (ABOUT.test(title) || ABOUT.test(t)) return false;
  return (APP_WORDS.test(title) && !/\b(about|of|on)\b/i.test(title)) || (APP_WORDS.test(t) && BUILD_WORDS.test(t));
}

export default {
  id: 'document',
  applies: (ctx) => ctx.assistant?.documents !== false,
  system: (ctx) => (ctx.toolsOffered ? RULES : null),
  tools: (ctx) => [
    {
      name: 'create_document',
      description: 'Create a NEW document — a new Library entry (an "artifact") — from your next reply. Call it, then write the complete document as your reply; everything you write is saved to it. NOT for changing an existing entry: use read_artifact then edit_document. NOT for apps, web pages, games or code: use create_app_project / open_app.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'A short, specific title' },
          kind: { type: 'string', enum: ['report', 'article', 'script', 'guide', 'notes'], description: 'What kind of document' },
          folder: { type: 'string', description: 'Optional: an existing Library folder to save it in (its name or id — list_folders)' },
        },
        required: ['title'],
      },
      activity: (a) => tx('steps.starting', 'Starting “{{p1}}”', { p1: String(a?.title || 'document').slice(0, 60) }),
      async run(args) {
        const title = String(args.title || 'Document').slice(0, 120);
        // An app asked for, a document about to be written: refuse and point
        // to the app tools (they load with need_tools(["apps"])).
        if (looksLikeAppRequest(ctx?.turnText, title)) {
          return 'Not started: this is an APP, not a document. Use create_app_project (or open_app to change an existing app) — need_tools(["apps"]) if they are not loaded. Do not write the app as text.';
        }
        const place = placeFor(ctx, args.folder || null);
        return {
          content: `Document "${title}" started. Now write the complete document as your reply. Everything you write next is saved as the document.${place.note ? ` (${place.note})` : ''}`,
          startDocument: { title, kind: args.kind || 'report', place },
        };
      },
    },
  ],
};
