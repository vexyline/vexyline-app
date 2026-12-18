/**
 * SKILL GUIDES in the context (services/skills/guides.js).
 *
 * Every turn: a short index (best matches for this request first). In full:
 * the guide the request clearly matches, and every guide already used on this
 * task — kept in the task record (continuation meta.skills), so "continue"
 * tomorrow brings back the same know-how even if the new message doesn't
 * mention it. use_skill loads one; save_skill writes a new one to the Notebook.
 */
import { t as tx } from '../../../i18n';
import { allSkills, rankSkills, findSkill, skillMarkdown, branchesOf } from '../../skills/guides';
import { updateContinuation } from '../../../db/continuation';
import { addArtifact, patchArtifact } from '../../../store/slices/notebookSlice';
import { appDispatchAction, appGetState } from '../../appState';
import { generateLocalId } from '../../../utils/guestId';

const MAX_LOADED = 2;
const MAX_CHARS = 7000;
const AUTO_SCORE = 2;   // "When" words found in the request

/** The server a room belongs to (its skills apply there), or null. */
const serverOf = (ctx) => (appGetState().rooms?.rooms || []).find(r => r.id === ctx.roomId)?.serverId || null;
const skillsHere = (ctx) => allSkills(serverOf(ctx));

/** "Parts of this guide, read when the work needs them" — after a loaded guide. */
function branchesFooter(s, list) {
  const b = branchesOf(s, list);
  return b.length ? `\n\nParts of this guide — use_skill when the work needs one:\n${b.map(x => `- ${x.title} — ${x.summary}`).join('\n')}` : '';
}

function remember(ctx, ids) {
  const id = ctx.continuation?.id;
  if (!id || !ids.length) return;
  const have = ctx.continuation?.meta?.skills || [];
  if (ids.every(x => have.includes(x))) return;
  updateContinuation(id, t => ({ ...t, meta: { ...(t.meta || {}), skills: [...new Set([...(t.meta?.skills || []), ...ids])].slice(-4) } }))
    .then((next) => { if (next) ctx.continuation = next; }).catch(() => {});
}

/** Which guides go in full this turn (also used by tests). */
export function loadedSkills(ctx, list = skillsHere(ctx)) {
  const kept = new Set(ctx.continuation?.meta?.skills || []);
  const fromTask = list.filter(s => kept.has(s.id));
  const best = rankSkills(ctx.turnText || '', list).filter(s => s.score >= AUTO_SCORE && !kept.has(s.id)).slice(0, 1);
  return [...fromTask, ...best].slice(0, MAX_LOADED);
}

export default {
  id: 'skills',
  applies: (ctx) => !!ctx.assistant,
  system: (ctx) => {
    const list = skillsHere(ctx);
    if (!list.length) return null;
    // Branches are listed under their parent (a short index).
    const ranked = rankSkills(ctx.turnText || '', list).filter(s => !s.parent || !list.some(p => p.title.toLowerCase() === s.parent.toLowerCase())).slice(0, 8);
    const full = loadedSkills(ctx, list);
    remember(ctx, full.map(s => s.id));
    // Parts by their short names ("Bevy: 2D" under "Bevy games" → "2D"): the index stays short.
    const short = (title) => title.replace(/^[^:]{2,24}:\s+/, '');
    const branchLine = (s) => { const b = branchesOf(s, list); return b.length ? ` (parts: ${b.map(x => short(x.title)).join(', ')})` : ''; };
    return [
      `Skills — know-how for kinds of work; read one with use_skill before work it covers:\n${ranked.map(s => `- ${s.title}${s.server ? ' (this server\'s)' : s.mine ? ' (the user\'s)' : ''} — ${s.summary}${branchLine(s)}`).join('\n')}`,
      ...full.map(s => `SKILL “${s.title}” (follow it):\n${s.body.slice(0, MAX_CHARS)}${branchesFooter(s, list)}`),
    ].join('\n\n');
  },
  tools: (ctx) => [
    {
      name: 'use_skill',
      brief: 'Read a skill (know-how) before work it covers.',
      description: 'Read a skill guide in full by its title (from the Skills list). It stays with this task, so it is back when the work continues.',
      parameters: { type: 'object', properties: { name: { type: 'string', description: 'Skill title' } }, required: ['name'] },
      activity: (a) => tx('steps.readingSkill', 'Reading the skill “{{p1}}”', { p1: a?.name || '' }),
      async run(args) {
        const s = findSkill(args.name, skillsHere(ctx));
        if (!s) return `No skill called "${args.name}". Available: ${skillsHere(ctx).map(x => x.title).join(', ')}.`;
        remember(ctx, [s.id]);
        return `SKILL “${s.title}”:\n${s.body.slice(0, MAX_CHARS * 2)}${branchesFooter(s, skillsHere(ctx))}`;
      },
    },
    {
      name: 'save_skill',
      brief: 'Save know-how as a skill the user can read and edit.',
      description: 'Save a reusable guide (how this user wants a kind of work done, a project\'s conventions, a tool\'s quirks) as a Library skill. when: words that mean it applies; summary: one line; body: the guidance in Markdown. Only when the user asks, or agrees.',
      parameters: {
        type: 'object',
        properties: { title: { type: 'string' }, when: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' }, body: { type: 'string' } },
        required: ['title', 'summary', 'body'],
      },
      activity: () => tx('steps.savingSkill', 'Saving a skill'),
      async run(args) {
        const id = generateLocalId();
        const serverId = serverOf(ctx);
        appDispatchAction(addArtifact({ id, type: 'skill', title: String(args.title).slice(0, 80), content: skillMarkdown(args),
          createdAt: new Date().toISOString(), roomId: ctx.roomId, assistantId: ctx.assistant?.id || null, ...(serverId ? { serverId } : {}) }));
        return `Saved the skill "${args.title}" to the ${serverId ? "server's " : ''}Library — the user can read and edit it (Settings → Skills); ${serverId ? "assistants use it in this server's rooms" : 'every assistant can use it'}.`;
      },
    },
    {
      // Round 36 K5: assistants improve skills too (the user's own; a built-in
      // one is copied first — the copy wins on the same title).
      name: 'edit_skill',
      brief: 'Change a skill (its guidance, when it applies, its summary, its parent).',
      description: 'Change one of the user\'s skills by title: give only what changes (body replaces the whole guidance — read it with use_skill first and keep what still holds). A built-in skill is copied into the user\'s skills and the copy is changed. parent: the title of the skill this one is a part (branch) of, or "" for none. Only when the user asks or agrees.',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string', description: 'The skill to change (title)' }, title: { type: 'string' }, when: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' }, body: { type: 'string' }, parent: { type: 'string' } },
        required: ['name'],
      },
      activity: (a) => tx('steps.editingSkill', 'Editing the skill “{{p1}}”', { p1: a?.name || '' }),
      async run(args) {
        const list = skillsHere(ctx);
        const s = findSkill(args.name, list);
        if (!s) return `No skill called "${args.name}". Available: ${list.map(x => x.title).join(', ')}.`;
        const next = {
          title: args.title ? String(args.title).slice(0, 80) : s.title,
          when: Array.isArray(args.when) ? args.when : s.when,
          summary: args.summary != null ? String(args.summary) : s.summary,
          body: args.body != null ? String(args.body) : s.body,
          parent: args.parent != null ? (String(args.parent).trim() || null) : s.parent,
        };
        const content = skillMarkdown(next);
        const entry = s.mine ? (appGetState().notebook?.artifacts || []).find(a => a.id === s.id) : null;
        if (entry) {
          appDispatchAction(patchArtifact({ id: entry.id, title: next.title, content, updatedAt: new Date().toISOString() }));
          remember(ctx, [entry.id]);
          return `Changed the skill "${next.title}" — it applies from the next turn. The user can see and edit it in Settings → Skills.`;
        }
        const id = generateLocalId();
        const serverId = serverOf(ctx);
        appDispatchAction(addArtifact({ id, type: 'skill', title: next.title, content, createdAt: new Date().toISOString(), roomId: ctx.roomId, assistantId: ctx.assistant?.id || null, ...(serverId ? { serverId } : {}) }));
        return `"${s.title}" is built in, so it was copied into the user's skills and the copy changed (the copy wins on the same title).`;
      },
    },
  ],
};
