/**
 * A coding turn on the phone: the task's WORKING SET (restored from the task
 * record, with the files' current text) and the PROJECT INSTRUCTIONS (the
 * project's own VEXYLINE.md / AGENTS.md / CLAUDE.md — conventions, commands,
 * what not to touch), so every turn starts where the last one stopped
 * instead of re-reading. The engine itself is packages/vexy-agent (the same
 * on a host).
 */
import { createWorkingSet } from '../../../packages/vexy-agent/src/workingSet';
import { readFile, writeFile } from '../workspace/storage';
import { revisionOf } from '../workspace/journal';
import { updateContinuation } from '../../db/continuation';

export const INSTRUCTION_FILES = ['VEXYLINE.md', 'AGENTS.md', 'CLAUDE.md', '.vexyline/NOTES.md'];
const MAX_INSTRUCTIONS = 6000;

/** The project's instructions (the first file that exists), capped. */
export async function projectInstructions(wsId, read = readFile) {
  if (!wsId) return null;
  for (const name of INSTRUCTION_FILES) {
    const t = await Promise.resolve(read(wsId, name)).catch(() => null);
    if (t && t.trim()) return { file: name, text: t.length > MAX_INSTRUCTIONS ? `${t.slice(0, MAX_INSTRUCTIONS)}\n[… the rest: read_file ${name}]` : t };
  }
  return null;
}

/** Add a line to the project's notes (VEXYLINE.md, made when missing). */
export async function addProjectNote(wsId, note, { read = readFile, write = writeFile } = {}) {
  const cur = (await Promise.resolve(read(wsId, 'VEXYLINE.md')).catch(() => null)) || '# Project notes\nConventions, commands and decisions — read by every assistant working here.\n';
  const line = `- ${String(note).trim().replace(/\n+/g, ' ').slice(0, 400)}`;
  if (cur.includes(line)) return { added: false };
  await Promise.resolve(write(wsId, 'VEXYLINE.md', `${cur.replace(/\s*$/, '')}\n${line}\n`));
  return { added: true };
}

/** The task's working set: paths + ranges from its record, text read fresh. */
export async function restoreWorkingSet(continuation, { maxChars = 40000, read = readFile } = {}) {
  const set = createWorkingSet({ maxChars });
  const saved = continuation?.meta?.workingSet;
  if (Array.isArray(saved) && saved.length) {
    await set.reload(saved, async (ws, path) => {
      const t = await Promise.resolve(read(ws, path)).catch(() => null);
      return t == null ? null : { text: t, revision: revisionOf(t) };
    });
  }
  return set;
}

/** Kept with the task (paths and ranges only) — "continue" starts with the same files at hand. */
export async function saveWorkingSet(continuationId, set) {
  if (!continuationId || !set) return;
  const list = set.toJSON();
  await updateContinuation(continuationId, t => ({ ...t, meta: { ...(t.meta || {}), workingSet: list } })).catch(() => {});
}
