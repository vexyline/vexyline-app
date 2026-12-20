/**
 * An injector contributes to the system prompt or the tool list. Adding a
 * capability later means appending a file here — no edits to the manager.
 *
 *   id
 *   applies(ctx)   -> bool
 *   system(ctx)    -> string | null       appended to the system prompt
 *   tools(ctx)     -> ToolSpec[] | null   offered when caps.supportsTools
 *                     ToolSpec = { name, description, parameters (JSON
 *                     schema), activity(args) → label, run(args, turn) →
 *                     string | { content, startDocument? } }
 *
 * Data an injector needs must be on ctx (system/tools are synchronous): the
 * context manager preloads ctx.facts, ctx.knowledge, ctx.images.
 *
 * `ctx.toolsOffered` is true when the provider can take tools; an injector
 * writes tool-usage rules into the system prompt only then (a model without
 * tools must not be told it can search).
 *
 * Order matters: stable parts first, per-turn parts (knowledge) last.
 */
import time from './time';
import assistantMemory from './assistantMemory';
import knowledge from './knowledge';
import web from './web';
import document from './document';
import recall from './recall';
import app from './app';
import vision from './vision';
import facts from './facts';
import artifacts from './artifacts';
import contextCard from './contextCard';
import handoff from './handoff';
import maps from './maps';
import runner from './runner';
import workflows from './workflows';
import roomAside from './roomAside';
import material from './material';
import forwarded from './forwarded';
import previousWork from './previousWork';
import pronunciation from './pronunciation';
import reminders from './reminders';
import continuation from './continuation';
import permissions from './permissions';
import skills from './skills';
import images from './images';
import roomPosts from './roomPosts';
import files from './files';
import mcp from './mcp';
import apps from './apps';
import goals from './goals';
import assistants from './assistants';
import serverSetup from './serverSetup';

export const INJECTORS = [app, permissions, continuation, skills, roomAside, forwarded, previousWork, material, pronunciation, reminders, goals, assistants, serverSetup, time, facts, assistantMemory, contextCard, handoff, maps, runner, mcp, apps, workflows, files, artifacts, images, roomPosts, vision, web, document, recall, knowledge];

/**
 * How much of the window the instructions may take, and what goes first when
 * they don't fit. The persona and the app's own rules always stay; the rest
 * is dropped from the BOTTOM of this list until the prompt fits, so a simple
 * "hi" doesn't carry six blocks of tool rules and reference material.
 * `maxChars` from the caller (contextManager) — see instructionBudget().
 */
// Ids must match the injectors' own ids: 'memory' was a typo for
// 'assistantMemory', which ranked it last, so the user's notes were the
// first thing dropped when the budget was tight — the assistant stopped
// seeing them at all.
const PRIORITY = ['permissions', 'continuation', 'skills', 'roomAside', 'forwarded', 'previousWork', 'material', 'pronunciation', 'reminders', 'goals', 'assistants', 'serverSetup', 'assistantMemory', 'facts', 'app', 'time', 'vision', 'runner', 'mcp', 'apps', 'maps', 'handoff', 'contextCard', 'artifacts', 'files', 'images', 'recall', 'document', 'web', 'knowledge'];
export const PINNED = new Set(['permissions', 'continuation']);
const TRIMMABLE = new Set(['knowledge']);
const rank = (id) => { const i = PRIORITY.indexOf(id); return i < 0 ? PRIORITY.length : i; };

export function buildSystem(basePrompt, ctx, { maxChars = Infinity } = {}) {
  const parts = INJECTORS
    .filter(i => !ctx.allowed || ctx.allowed.has(i.id))
    .filter(i => (i.applies ? i.applies(ctx) : true))
    .map(i => ({ id: i.id, text: i.system?.(ctx) }))
    .filter(p => p.text);

  const base = basePrompt || '';
  let total = base.length;
  const kept = new Map();
  // Add in priority order, stop when the budget is spent.
  for (const p of [...parts].sort((a, b) => rank(a.id) - rank(b.id))) {
    // Pinned parts are never dropped: permissions, safety, and the active
    // task (its constraints and where to resume) — over budget or not.
    if (!PINNED.has(p.id) && total + p.text.length + 2 > maxChars && kept.size) {
      // Reference material is cut to the room left (whole passages first),
      // not dropped whole: a long second passage used to cost the first one.
      const room = maxChars - total - 2;
      if (!TRIMMABLE.has(p.id) || room < 400) continue;
      const cut = p.text.slice(0, room);
      const end = cut.lastIndexOf('\n\n');
      const text = end > room * 0.4 ? cut.slice(0, end) : cut;
      kept.set(p.id, text);
      total += text.length + 2;
      continue;
    }
    kept.set(p.id, p.text);
    total += p.text.length + 2;
  }
  // Emit in declaration order: stable parts first, per-turn parts last.
  const ordered = parts.filter(p => kept.has(p.id)).map(p => kept.get(p.id));
  return {
    system: [base, ...ordered].filter(Boolean).join('\n\n'),
    dropped: parts.filter(p => !kept.has(p.id)).map(p => p.id),
  };
}

/**
 * Tools for this turn. With ctx.allowed (a Set of injector ids from
 * services/context/intent.js), only those injectors contribute — the rest
 * can be loaded mid-turn through need_tools.
 */
export function buildTools(ctx, caps, { only = null } = {}) {
  if (!caps.supportsTools) return [];
  const allow = only || ctx.allowed || null;
  return INJECTORS
    .filter(i => !allow || allow.has(i.id))
    .flatMap(i => (i.applies?.(ctx) === false ? [] : i.tools?.(ctx) || []));
}

/** The rules text of some injectors (loaded with their tools by need_tools). */
export function rulesFor(ctx, ids) {
  return INJECTORS.filter(i => ids.has(i.id) && i.applies?.(ctx) !== false)
    .map(i => i.system?.(ctx)).filter(Boolean).join('\n');
}
