/**
 * PROJECT CONTEXT CARDS (round 30 C3) — the assistant's own notes about a
 * project, written for itself: the architecture, conventions, where data
 * lives and its shape, decisions and why, how to test. Short (≤ 2,500
 * characters each), Claudish style allowed, referenced by id (`card:<id>`)
 * from plan steps (update_task plan [{ name, files, context: ["card:arch"] }]),
 * and kept as workspace files `.vexyline/cards/<id>.md` — so they travel with
 * the project (export, sync), every change is recorded and undoable, and the
 * next conversation reads them instead of re-deriving the project.
 *
 * File format:
 *   # <title>
 *   kind: architecture | conventions | data | decision | testing | other
 *   updated: <iso>
 *   <blank>
 *   <body>
 */
import { readFile, listFiles } from '../workspace/storage';
import { writeTracked, newChangeSet } from '../workspace/journal';

export const CARD_DIR = '.vexyline/cards';
export const CARD_MAX = 2500;
export const CARD_KINDS = ['architecture', 'conventions', 'data', 'decision', 'testing', 'other'];

export const cardSlug = (s) => String(s || '').toLowerCase().replace(/^card:/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
export const cardPath = (id) => `${CARD_DIR}/${cardSlug(id)}.md`;

export function parseCard(id, text) {
  const lines = String(text || '').split('\n');
  const title = (lines[0] || '').replace(/^#\s*/, '').trim() || id;
  const kind = (/^kind:\s*(\S+)/m.exec(text) || [])[1] || 'other';
  const updated = (/^updated:\s*(\S+)/m.exec(text) || [])[1] || null;
  const blank = lines.findIndex((l, i) => i > 0 && !l.trim());
  const body = lines.slice(blank > 0 ? blank + 1 : 1).join('\n').trim();
  return { id: cardSlug(id), title, kind, updated, body };
}

export function listCards(workspaceId, { list = listFiles } = {}) {
  return (list(workspaceId) || [])
    .filter(f => f.path.startsWith(`${CARD_DIR}/`) && f.path.endsWith('.md'))
    .map(f => f.path.slice(CARD_DIR.length + 1, -3));
}

export async function readCard(workspaceId, id, { read = readFile } = {}) {
  const text = await read(workspaceId, cardPath(id)).catch(() => null);
  return text == null ? null : parseCard(id, text);
}

/** Create or replace a card (recorded in the workspace history). */
export async function writeCard(workspaceId, { id, title, kind = 'other', body }, { actor = 'assistant', changeSet = newChangeSet(), write = writeTracked } = {}) {
  const slug = cardSlug(id || title);
  if (!slug) throw new Error('A card needs an id or a title.');
  const text = String(body || '').trim();
  if (!text) throw new Error('A card needs a body.');
  if (text.length > CARD_MAX) throw new Error(`A card is at most ${CARD_MAX} characters (this one has ${text.length}): split it into two cards, or keep only what you would need again.`);
  const k = CARD_KINDS.includes(kind) ? kind : 'other';
  const file = `# ${String(title || slug).trim().slice(0, 80)}\nkind: ${k}\nupdated: ${new Date().toISOString()}\n\n${text}\n`;
  const r = await write(workspaceId, cardPath(slug), file, { changeSet, label: `${actor}: context card`, actor });
  return { id: slug, path: cardPath(slug), changed: r?.changed !== false };
}
