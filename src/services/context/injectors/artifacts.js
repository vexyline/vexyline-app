import { t as tx } from '../../../i18n';
/**
 * The artifact catalogue: assistants can see what was made before, read it,
 * and EDIT it by diff instead of rewriting it whole.
 *
 *   list_artifacts   titles, ids, type, date — cheap, so past work can be
 *                    referenced instead of redone
 *   read_artifact    the text of one, in pages, WITH LINE NUMBERS — so an
 *                    edit can name lines instead of quoting them back
 *   edit_document    several edits in one call, each either a line range
 *                    (cheapest: "lines 12-14 become this") or an exact
 *                    find/replace. Rewriting a 5,000-word script to fix a
 *                    paragraph costs the whole script twice; a line range
 *                    costs the paragraph. Every edit is kept as a revision
 *                    with the text it replaced, so it can be undone
 *                    (undo_edit, or the Changes list on the artifact).
 */
import { saveMaterial } from '../../../db/material';
import { appGetState, appDispatchAction } from '../../appState';
import { patchArtifact } from '../../../store/slices/notebookSlice';
import { artifactPlainText } from '../../../features/notebook/plainText';
import { getDraft } from '../../../features/notebook/documentDrafts';
import { revertRevision } from '../../../features/notebook/revisions';
import { applyEdits } from '../../edit/textEdits';
import { canAccess } from '../../../features/notebook/access';
import { foldersFor, placeFor } from '../place';
import { forwardArtifact } from '../../../features/notebook/forward';
import { numbered } from '../../edit/textEdits';
import { recordInvestigationFinding, recordSourceRead } from '../projectContinuation';
import { sha256 } from '../../security/sha256';
import { getContinuationSource, listInvestigationFindings } from '../../../db/continuation';

const PAGE = 5000;
const THEME = { colors: {} };
// Only what THIS assistant may see (features/notebook/access.js).
const allArtifacts = () => appGetState().notebook?.artifacts || [];
const visibleTo = (ctx) => allArtifacts().filter(a => canAccess(a, { assistantId: ctx.assistant?.id, roomId: ctx.roomId }));

const folderName = (id) => (id ? (appGetState()?.notebook?.folders || []).find(f => f.id === id)?.name || null : null);
const line = (a) => `${a.id} · ${a.type} · ${String(a.createdAt || '').slice(0, 10)} · ${a.title || '(untitled)'}${a.folderId && folderName(a.folderId) ? ` · in ${folderName(a.folderId)}` : ''}${a.maskUri ? ' · has a mask the user painted (apply_mask_effect uses it on the phone; send_to_machine copies it as <name>.mask.png)' : a.annotations?.strokes?.length ? ' · has drawings' : ''}`;

export default {
  id: 'artifacts',
  applies: () => true,
  system: (ctx) => (ctx.toolsOffered
    ? 'Earlier results live in the user\'s Library. Before redoing work, call list_artifacts; read one with read_artifact; change one with edit_document (exact find/replace) instead of rewriting it. To point the user at an entry, link it in your reply as [its title](entry:ENTRY_ID) — they can tap it to open it.'
    : null),
  tools: (ctx) => [
    {
      name: 'list_artifacts',
      description: 'List Library entries (id, type, date, title), newest first. Optional query filters by title.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Filter by words in the title' },
          mine: { type: 'boolean', description: 'Only entries this assistant made (default false)' },
          limit: { type: 'integer', description: '1–40 (default 20)' },
        },
      },
      activity: () => tx('steps.checkingTheNotebook', 'Checking the Library'),
      async run(args) {
        const q = String(args.query || '').toLowerCase();
        const limit = Math.max(1, Math.min(40, parseInt(args.limit, 10) || 20));
        const list = visibleTo(ctx)
          .filter(a => (!args.mine || a.assistantId === ctx.assistant?.id))
          .filter(a => !q || (a.title || '').toLowerCase().includes(q))
          .slice()
          .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)))
          .slice(0, limit);
        if (!list.length) return 'The Library has nothing matching.';
        return `${list.length} entr${list.length === 1 ? 'y' : 'ies'}:\n${list.map(line).join('\n')}`;
      },
    },
    // Folders (round 42 A8): see them, put entries in them.
    {
      name: 'list_folders',
      description: 'The Library folders you may put entries in (here: the server\'s when in a server\'s room). create_document / create_app / create_app_project take one as `folder`; move_entry moves an entry.',
      parameters: { type: 'object', properties: {} },
      activity: () => tx('steps.lookingAtFolders', 'Looking at the folders'),
      async run() {
        const list = foldersFor(ctx);
        return list.length ? `${list.length} folder(s):\n${list.map(f => `${f.id} · ${f.path}`).join('\n')}` : 'No folders yet — entries go at the top of the Library.';
      },
    },
    {
      name: 'move_entry',
      description: 'Move a Library entry you can see into an existing folder (name or id from list_folders), or to the top with folder "".',
      parameters: { type: 'object', properties: { id: { type: 'string' }, folder: { type: 'string' } }, required: ['id', 'folder'] },
      activity: () => tx('steps.movingEntry', 'Putting an entry in a folder'),
      async run(args) {
        const a = visibleTo(ctx).find(x => x.id === args.id);
        if (!a) return 'No entry with that id.';
        if (!String(args.folder || '').trim()) { appDispatchAction(patchArtifact({ id: a.id, folderId: null })); return `Moved "${a.title}" to the top of the Library.`; }
        const place = placeFor(ctx, args.folder);
        if (!place.folderId) return place.note || 'No such folder.';
        appDispatchAction(patchArtifact({ id: a.id, folderId: place.folderId }));
        return `Moved "${a.title}" into ${folderName(place.folderId)}.`;
      },
    },
    {
      name: 'read_artifact',
      description: 'Read a Library entry by id in bounded pages. An active investigation resumes from its saved source cursor when no position is provided.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The entry id from list_artifacts' },
          from_line: { type: 'integer', description: 'First line to read (default 1)' },
          from_char: { type: 'integer', description: 'Character offset within a long line (default 0)' },
        },
        required: ['id'],
      },
      activity: () => tx('steps.readingANotebookEntry', 'Reading a Library entry'),
      async run(args) {
        const a = visibleTo(ctx).find(x => x.id === args.id);
        if (!a) return 'No entry with that id.';
        const { text, reason } = await artifactPlainText(a, THEME);
        if (!text) return reason === 'image' ? 'That entry is a photo; use look_again for photos in this conversation.' : 'That entry has no text.';
        const lines = text.split('\n');
        const cursor = ctx.continuation?.id ? await getContinuationSource(ctx.continuation.id, a.id) : null;
        const revision = sha256(text);
        const explicit = args.from_line != null || args.from_char != null;
        if (!explicit && cursor?.revision && cursor.revision !== revision) {
          return `The saved reading position for ${a.id} is stale because the entry changed. Read it again with an explicit from_line.`;
        }
        const fromLine = Math.max(1, parseInt(args.from_line ?? cursor?.nextLine, 10) || 1);
        const fromChar = Math.max(0, parseInt(args.from_char ?? (args.from_line != null ? 0 : cursor?.nextChar), 10) || 0);
        if (fromLine > lines.length) return `${a.title || a.id}: all ${lines.length} lines have been read. Review saved findings or choose another source.`;
        // Re-reading the same part in one reply: point back, don't resend.
        // (A 16k document was read 16 times in ~5k slices — 60k tokens.)
        ctx.readsSeen = ctx.readsSeen || new Map();
        const seen = ctx.readsSeen.get(a.id) || [];
        const again = !fromChar && seen.find(r => fromLine >= r.from && fromLine <= r.to);
        if (again) return `You already read lines ${again.from}–${again.to} of "${a.title || a.id}" in this reply — it is above. Use it${again.nextChar ? `, or continue with from_line=${again.nextLine} from_char=${again.nextChar}` : again.to < lines.length ? `, or continue with from_line=${again.nextLine}` : ''}.`;
        // The slice follows the model's context (~⅓ of it, ≤ 60k chars): most
        // documents come back WHOLE in one read.
        // Leave room for the header line so the agent's cap (same budget)
        // never cuts it — what the guard records is what the model SAW.
        const PAGE_NOW = Math.max(3000, (ctx.readChars || PAGE) - 600);
        const out = numbered(text, { from: fromLine, fromChar, maxChars: PAGE_NOW });
        const more = out.more ? `\n[… continues: read_artifact from_line=${out.nextLine}${out.nextChar ? ` from_char=${out.nextChar}` : ''} (of ${lines.length})]` : '';
        seen.push({ from: fromLine, to: out.to, nextLine: out.nextLine, nextChar: out.nextChar });
        ctx.readsSeen.set(a.id, seen);
        // Kept for LATER turns as room material: the next reply sees "Read: …"
        // in its material list and reopens it with open_material instead of
        // starting from nothing (tool results don't carry over by themselves).
        if (ctx.roomId) {
          saveMaterial({
            roomId: ctx.roomId, kind: 'entry', assistantId: ctx.assistant?.id || null,
            title: tx('steps.readLinesOf', 'Read: {{p1}} (lines {{p2}}–{{p3}} of {{p4}})', { p1: a.title || a.id, p2: fromLine, p3: out.to, p4: lines.length }),
            gist: out.text.slice(0, 160),
            body: out.text,
            meta: { artifactId: a.id, from: fromLine, to: out.to, nextLine: out.nextLine, nextChar: out.nextChar },
          }).catch(() => {});
        }
        ctx.continuation = await recordSourceRead(ctx.continuation, {
          sourceKind: 'artifact', artifactId: a.id, title: a.title, fromLine, toLine: out.to,
          nextLine: out.nextLine, nextChar: out.nextChar, totalLines: lines.length, revision,
        });
        return `${a.title || a.id} (${lines.length} lines, ${text.length} chars)\n\n${out.text}${more}`;
      },
    },
    {
      name: 'save_investigation_finding',
      brief: 'Keep a short sourced finding for the current investigation.',
      description: 'Save one concise finding with its Library artifact ID or source reference. It remains in the investigation continuation after context resets; the full source stays in the Library.',
      parameters: { type: 'object', properties: {
        text: { type: 'string' }, artifact_id: { type: 'string' }, source: { type: 'string' },
      }, required: ['text'] },
      activity: () => tx('steps.savingAnInvestigationFinding', 'Saving an investigation finding'),
      async run(args) {
        if (ctx.continuation?.kind !== 'investigation') return 'No active investigation is saved for this conversation.';
        if (args.artifact_id && !visibleTo(ctx).some(a => a.id === args.artifact_id)) return 'No accessible source with that artifact ID.';
        const note = String(args.text || '').trim();
        if (!note) return 'Give a finding.';
        ctx.continuation = await recordInvestigationFinding(ctx.continuation, {
          text: note, artifactId: args.artifact_id || null, source: args.source || null,
        });
        return `Saved finding for investigation ${ctx.continuation.id}.`;
      },
    },
    {
      name: 'read_investigation_notes',
      brief: 'Read saved findings from the active investigation.',
      description: 'Retrieve bounded pages of findings with source references from the current investigation continuation.',
      parameters: { type: 'object', properties: {
        from: { type: 'integer', description: 'Finding index, default 0' },
        limit: { type: 'integer', description: '1-10 findings, default 8' },
      } },
      activity: () => tx('steps.readingSavedFindings', 'Reading saved findings'),
      async run(args) {
        if (ctx.continuation?.kind !== 'investigation') return 'No active investigation is saved for this conversation.';
        const from = Math.max(0, parseInt(args.from, 10) || 0);
        const limit = Math.max(1, Math.min(10, parseInt(args.limit, 10) || 8));
        const page = await listInvestigationFindings(ctx.continuation.id, { from, limit });
        return `${page.total} saved findings; showing ${from + 1}-${from + page.findings.length}.\n${page.findings.map(f => `${f.seq + 1}. ${f.text}${f.artifactId ? ` [artifact ${f.artifactId}]` : f.source ? ` [${f.source}]` : ''}`).join('\n') || '(none)'}${page.next != null ? `\n[next: from=${page.next}]` : ''}`;
      },
    },
    {
      name: 'edit_document',
      brief: 'Edit lines of a Library document; returns only the changed lines.',
      description: 'Change a Library document by line numbers from read_artifact (services/edit/textEdits — the same engine as edit_file). edits: [{from_line, to_line, replace, expect}] replaces lines (expect = first line as you read it; refused if it changed), [{after_line, insert}] inserts, [{find, replace}] replaces a unique passage. All edits refer to the text as read and are applied together; nothing is applied if one is refused. Never resend the whole document.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The entry id' },
          edits: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from_line: { type: 'integer' }, to_line: { type: 'integer' }, replace: { type: 'string' },
                expect: { type: 'string' }, after_line: { type: 'integer' }, insert: { type: 'string' }, find: { type: 'string' },
              },
            },
          },
        },
        required: ['id', 'edits'],
      },
      activity: (a) => tx('steps.editingADocumentChangeS', 'Editing a document ({{p1}} change(s))', { p1: (a?.edits || []).length }),
      async run(args) {
        const a = visibleTo(ctx).find(x => x.id === args.id);
        if (!a) return 'No entry with that id.';
        const current = getDraft(a.id) ?? (typeof a.content === 'string' ? a.content : null);
        if (current == null) return 'That entry cannot be edited here (its text is a file, or it is not a document).';
        const res = applyEdits(current, Array.isArray(args.edits) ? args.edits : []);
        if (res.rejected.length) {
          return `Nothing changed:\n${res.rejected.map(x => `- ${x.error}${x.current ? `\n  now:\n${x.current}` : ''}`).join('\n')}`;
        }
        const revisions = [...(a.revisions || []), {
          id: `rev_${Date.now().toString(36)}`,
          at: new Date().toISOString(),
          by: ctx.assistant?.id || null,
          byName: ctx.assistant?.name || null,
          applied: res.applied,                 // before/after per edit: exact undo
          delta: res.text.length - current.length,
        }].slice(-30);
        appDispatchAction(patchArtifact({ id: a.id, content: res.text, revisions }));
        return `${res.applied.length} change(s). Now:\n${res.hunks.join('\n…\n').split('\n').slice(0, 40).join('\n')}`;
      },
    },
    {
      name: 'set_notes',
      brief: 'Write the notes (Markdown) kept with any entry — an audio, a photo, a video.',
      description: 'Set or replace the notes of a Library entry: Markdown shown with it (under an audio recording\'s player, a photo, a video…) — remarks, a summary, to-dos the user asked for. Empty notes remove them.',
      parameters: { type: 'object', properties: { id: { type: 'string' }, notes: { type: 'string' } }, required: ['id', 'notes'] },
      activity: () => tx('steps.writingNotes', 'Writing notes'),
      async run(args) {
        const a = visibleTo(ctx).find(x => x.id === args.id);
        if (!a) return 'No entry with that id.';
        const notes = String(args.notes || '').trim().slice(0, 20000);
        appDispatchAction(patchArtifact({ id: a.id, notes: notes || null }));
        return notes ? `Notes saved on "${a.title || a.id}" (${notes.length} chars).` : 'Notes removed.';
      },
    },
    {
      name: 'forward_artifact',
      brief: 'Send a Library entry to another assistant — the entry itself, not a rewrite.',
      description: 'Forward a Library entry to another assistant: its card is posted in this conversation, and that assistant is given access to the entry. Use instead of rewriting or pasting the content.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'The entry id' },
          to: { type: 'string', description: 'The other assistant\'s name' },
        },
        required: ['id', 'to'],
      },
      activity: (a) => tx('steps.forwardingTo', 'Forwarding to {{p1}}', { p1: a?.to || 'another assistant' }),
      async run(args) {
        const a = visibleTo(ctx).find(x => x.id === args.id);
        if (!a) return 'No entry with that id.';
        const target = (appGetState().contacts?.contacts || [])
          .find(x => x.type === 'assistant' && x.name.toLowerCase() === String(args.to || '').toLowerCase().trim());
        if (!target) return `No assistant called "${args.to}".`;
        forwardArtifact({
          artifact: a,
          targets: [...(ctx.roomId ? [{ kind: 'room', roomId: ctx.roomId, assistantId: target.id }] : [{ kind: 'assistant', assistantId: target.id }])],
          from: { assistantId: ctx.assistant?.id, name: `${ctx.assistant?.name || 'Assistant'} → ${target.name}` },
          dispatch: appDispatchAction,
        });
        return `Forwarded "${a.title}" to ${target.name}; it can now read the entry.`;
      },
    },
    {
      name: 'undo_edit',
      description: 'Undo the last change made to a Library document (the same as Undo in its Changes list).',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string', description: 'The entry id' } },
        required: ['id'],
      },
      activity: () => tx('steps.undoingTheLastChange', 'Undoing the last change'),
      async run(args) {
        const a = visibleTo(ctx).find(x => x.id === args.id);
        if (!a?.revisions?.length) return 'That entry has no recorded changes.';
        const { content, error } = revertRevision(a, a.revisions[a.revisions.length - 1]);
        if (error) return error;
        appDispatchAction(patchArtifact({ id: a.id, content, revisions: a.revisions.slice(0, -1) }));
        return `Undone. The document is now ${content.length} characters.`;
      },
    },
  ],
};
