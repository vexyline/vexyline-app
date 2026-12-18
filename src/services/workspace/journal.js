import { t as tx } from '../../i18n';
/**
 * The workspace CHANGE JOURNAL — every change to a workspace file, grouped
 * into change sets (one per assistant reply / workflow step / sync).
 *
 *   writeTracked()      write a file and record before/after
 *   undoChangeSet()     restore a whole change set — refused per file if the
 *                       file changed since (no newer work is overwritten); the
 *                       undo is itself a change set, so undoing it = redo
 *   checkpoint()        a named marker; restoreCheckpoint() undoes every
 *                       change set after it, newest first
 *   history()           change sets, newest first, with their files
 *
 * Text up to MAX_KEEP is stored (undoable); bigger files keep only hashes.
 * Sync-ready rows (text ids, timestamps) — docs/plans/server.md.
 */
import { queued, transaction } from '../../db/queue';
import { sha256 } from '../security/sha256';
import { readFile, writeFile, deleteFile, onFileWritten } from './storage';
import { diffLines, diffFromOps } from '../../utils/lineDiff';
import { lineDiffNative } from '../core/native';

const MAX_KEEP = 400000;
const newId = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const hashOf = (t) => (t == null ? null : sha256(t));

export const newChangeSet = () => newId('cs');

/** Someone wrote a workspace file (an assistant, a sync, an undo): onWorkspaceChange(fn(workspaceId, path)). */
// Round 54: storage announces every write (tracked or not) — the journal no longer does it twice.
export function onWorkspaceChange(fn) { return onFileWritten(fn); }

/**
 * A file's REVISION: a short hash of its content ('none' when it does not
 * exist). read_file returns it; an edit that names the revision it was based
 * on is refused if the file has changed since (no silent overwrite).
 */
export const revisionOf = (text) => (text == null ? 'none' : `r_${sha256(String(text)).slice(0, 12)}`);

/** Lines beyond which the diff is computed in the Rust core (when linked). */
const NATIVE_LINES = 1500;
const linesOf = (t) => (t == null ? 0 : String(t).split('\n').length);

/** A real diff for any size: the Rust core for big files, JavaScript otherwise. */
export async function diffAny(before, after, opts = {}) {
  if (linesOf(before) + linesOf(after) > NATIVE_LINES) {
    const ops = await lineDiffNative(before ?? '', after ?? '');
    if (ops != null) return diffFromOps(before, after, ops, opts);
  }
  return diffLines(before, after, opts);
}

/** Exact line counts; big files through the Rust core, else the cheap estimate. */
async function lineDeltaAsync(before, after) {
  if (linesOf(before) + linesOf(after) > NATIVE_LINES) {
    const ops = await lineDiffNative(before ?? '', after ?? '');
    if (ops != null) return { added: (ops.match(/\+/g) || []).length, removed: (ops.match(/-/g) || []).length };
  }
  return lineDelta(before, after);
}

/** Lines added / removed between two texts (cheap counts for big files). */
export function lineDelta(before, after) {
  if (before == null && after == null) return { added: 0, removed: 0 };
  const a = before == null ? [] : String(before).split('\n');
  const b = after == null ? [] : String(after).split('\n');
  if (a.length * b.length <= 250000) { const d = diffLines(before, after, { context: 0 }); return { added: d.added, removed: d.removed }; }
  // Too big for LCS: a multiset count (exact for pure additions / removals).
  const count = new Map();
  a.forEach(l => count.set(l, (count.get(l) || 0) + 1));
  let added = 0;
  b.forEach((l) => { const n = count.get(l) || 0; if (n) count.set(l, n - 1); else added++; });
  let removed = 0;
  count.forEach((n) => { removed += n; });
  return { added, removed };
}

async function insert(db, row) {
  await db.runAsync(
    `INSERT INTO workspace_changes (id, workspace_id, change_set, label, actor, kind, path, before_text, after_text,
       before_hash, after_hash, undoable, revert_of, created_at, added_lines, removed_lines, request_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [row.id || newId('ch'), row.workspaceId, row.changeSet, row.label || null, row.actor || null, row.kind, row.path || null,
      row.before ?? null, row.after ?? null, row.beforeHash ?? null, row.afterHash ?? null, row.undoable ? 1 : 0,
      row.revertOf || null, row.createdAt || new Date().toISOString(), row.added ?? null, row.removed ?? null, row.requestId || null]);
}

/**
 * Write (or delete, with content === null) a workspace file and record it.
 *
 *   baseRevision  the revision the caller's edit was made against: if the
 *                 file is not at it any more, NOTHING is written →
 *                 { changed: false, conflict: true, revision: <current> }
 *   requestId     one intended operation: a retry with the same id (after a
 *                 dropped connection) returns the first result, not a second change
 *
 * → { changed, revision, previous, changeSet, added, removed, conflict?, replayed? }
 */
export async function writeTracked(workspaceId, path, content, { changeSet, label = null, actor = 'user', revertOf = null, baseRevision = null, requestId = null } = {}) {
  if (requestId) {
    const done = await queued(db => db.getFirstAsync(
      'SELECT change_set, after_hash, before_hash, added_lines, removed_lines FROM workspace_changes WHERE workspace_id = ? AND request_id = ? AND path = ? LIMIT 1',
      [workspaceId, String(requestId), path])).catch(() => null);
    if (done) {
      const now = await readFile(workspaceId, path);
      return { changed: false, replayed: true, changeSet: done.change_set, revision: revisionOf(now), added: done.added_lines || 0, removed: done.removed_lines || 0 };
    }
  }
  const before = await readFile(workspaceId, path);
  const previous = revisionOf(before);
  if (baseRevision && baseRevision !== previous) return { changed: false, conflict: true, revision: previous, previous };
  if (before === content) return { changed: false, revision: previous, previous };
  if (content === null) deleteFile(workspaceId, path);
  else writeFile(workspaceId, path, content);
  const small = (before == null || before.length <= MAX_KEEP) && (content == null || content.length <= MAX_KEEP);
  const { added, removed } = await lineDeltaAsync(before, content);
  const cs = changeSet || newChangeSet();
  // Its own row id (round 38 B6): several writes of one turn share a change set,
  // and a step's "Show the changes" must show ITS write, not the first one.
  const changeId = newId('ch');
  await transaction(db => insert(db, {
    id: changeId, workspaceId, changeSet: cs, label, actor, path, revertOf,
    kind: before == null ? 'create' : content == null ? 'delete' : 'edit',
    before: small ? before : null, after: small ? content : null,
    beforeHash: hashOf(before), afterHash: hashOf(content), undoable: small,
    added, removed, requestId,
  }));
  return { changed: true, revision: revisionOf(content), previous, changeSet: cs, changeId, added, removed };
}

/** Change sets, newest first: { changeSet, label, actor, at, files, undone, checkpoint }. */
export function history(workspaceId, { limit = 50 } = {}) {
  return queued(async (db) => {
    const rows = await db.getAllAsync(
      'SELECT change_set, label, actor, kind, path, undone_by, created_at, added_lines, removed_lines FROM workspace_changes WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?',
      [workspaceId, limit * 20]);
    const sets = new Map();
    for (const r of rows) {
      if (!sets.has(r.change_set)) sets.set(r.change_set, { changeSet: r.change_set, label: r.label, actor: r.actor, at: r.created_at, files: [], undone: !!r.undone_by, checkpoint: r.kind === 'checkpoint' });
      // Markers: + added · ~ changed · − deleted; then (+lines −lines) when known.
      if (r.path) sets.get(r.change_set).files.push(`${r.kind === 'create' ? '+' : r.kind === 'delete' ? '−' : '~'} ${r.path}${r.added_lines != null ? ` (+${r.added_lines} −${r.removed_lines || 0})` : ''}`);
    }
    return [...sets.values()].slice(0, limit);
  });
}

/**
 * What undoing a change set WOULD do, changing nothing:
 * → { ok, restore: [{ path, kind, added, removed }], refuse: [{ path, why }], untouched: [paths changed by
 *   later change sets that this undo leaves alone] }
 */
export async function previewUndo(workspaceId, changeSet) {
  const rows = await queued(db => db.getAllAsync(
    "SELECT * FROM workspace_changes WHERE workspace_id = ? AND change_set = ? AND kind != 'checkpoint' ORDER BY created_at DESC",
    [workspaceId, changeSet]));
  if (!rows.length) return { ok: false, reason: 'No such change.' };
  if (rows.some(r => r.undone_by)) return { ok: false, reason: 'Already undone.' };
  const restore = [];
  const refuse = [];
  for (const r of rows) {
    if (!r.undoable) { refuse.push({ path: r.path, why: 'too large to keep a copy' }); continue; }
    const now = await readFile(workspaceId, r.path);
    if (hashOf(now) !== r.after_hash) { refuse.push({ path: r.path, why: 'changed since — undoing would discard the later edit' }); continue; }
    const d = lineDelta(now, r.before_text);
    restore.push({ path: r.path, kind: r.before_text == null ? 'delete' : r.after_text == null ? 'recreate' : 'revert', added: d.added, removed: d.removed });
  }
  // Later = written after this change set (round 83: by the order rows were written — two changes in
  // the same millisecond looked simultaneous by their times).
  const later = await queued(db => db.getAllAsync(
    `SELECT DISTINCT path FROM workspace_changes WHERE workspace_id = ? AND change_set != ? AND path IS NOT NULL
       AND rowid > (SELECT MAX(rowid) FROM workspace_changes WHERE workspace_id = ? AND change_set = ?)`,
    [workspaceId, changeSet, workspaceId, changeSet]));
  const mine = new Set(rows.map(r => r.path));
  return { ok: restore.length > 0, restore, refuse, untouched: later.map(x => x.path).filter(p => !mine.has(p)) };
}

/** Undo a change set. Per file: refused if the file changed since. */
export async function undoChangeSet(workspaceId, changeSet, { actor = 'user' } = {}) {
  const rows = await queued(db => db.getAllAsync(
    "SELECT * FROM workspace_changes WHERE workspace_id = ? AND change_set = ? AND kind != 'checkpoint' ORDER BY created_at DESC",
    [workspaceId, changeSet]));
  if (!rows.length) return { ok: false, reason: 'No such change.' };
  if (rows.some(r => r.undone_by)) return { ok: false, reason: 'Already undone.' };
  const undoSet = newChangeSet();
  const restored = [];
  const refused = [];
  for (const r of rows) {
    if (!r.undoable) { refused.push(`${r.path} (too large to keep a copy)`); continue; }
    const now = await readFile(workspaceId, r.path);
    if (hashOf(now) !== r.after_hash) { refused.push(`${r.path} (changed since)`); continue; }
    await writeTracked(workspaceId, r.path, r.before_text, { changeSet: undoSet, label: tx('steps.undo', 'Undo: {{p1}}', { p1: r.label || 'change' }), actor, revertOf: r.id });
    restored.push(r.path);
  }
  if (restored.length) {
    await transaction(db => db.runAsync('UPDATE workspace_changes SET undone_by = ? WHERE change_set = ?', [undoSet, changeSet]));
  }
  return { ok: restored.length > 0, restored, refused, undoSet };
}

export async function checkpoint(workspaceId, name) {
  const changeSet = newChangeSet();
  await transaction(db => insert(db, { workspaceId, changeSet, label: String(name || 'Checkpoint').slice(0, 80), actor: 'user', kind: 'checkpoint', undoable: false }));
  return changeSet;
}

/**
 * Undo every change set after the named checkpoint that isn't undone yet —
 * undo and redo sets included (edit → undo → redo → restore ends at the
 * checkpoint), newest first.
 */
export async function restoreCheckpoint(workspaceId, name) {
  const cp = await queued(db => db.getFirstAsync(
    "SELECT created_at FROM workspace_changes WHERE workspace_id = ? AND kind = 'checkpoint' AND label = ? ORDER BY created_at DESC LIMIT 1",
    [workspaceId, name]));
  if (!cp) return { ok: false, reason: `No checkpoint called "${name}".` };
  const sets = await queued(db => db.getAllAsync(
    `SELECT change_set, MAX(created_at) AS at FROM workspace_changes
     WHERE workspace_id = ? AND created_at > ? AND kind != 'checkpoint' AND undone_by IS NULL
     GROUP BY change_set ORDER BY at DESC`, [workspaceId, cp.created_at]));
  const results = [];
  for (const s of sets) results.push(await undoChangeSet(workspaceId, s.change_set, { actor: 'checkpoint' }));
  return { ok: true, undone: results.filter(r => r.ok).length, refused: results.flatMap(r => r.refused || []) };
}

/**
 * The files of one change set, with what was kept of them: before / after
 * text for small files (diffable), only the kind and path otherwise.
 * → [{ path, kind, before, after, kept }]
 */
/**
 * One file's change in one change set as a unified diff (bounded) —
 * change_diff. → string
 */
export async function changeDiff(workspaceId, changeSet, path, { maxLines = 400 } = {}) {
  const row = await queued(db => db.getFirstAsync(
    'SELECT kind, before_text, after_text, undoable, added_lines, removed_lines, created_at FROM workspace_changes WHERE workspace_id = ? AND change_set = ? AND path = ? ORDER BY created_at DESC LIMIT 1',
    [workspaceId, changeSet, path]));
  if (!row) return null;
  if (!row.undoable) return `${path}: ${row.kind} (+${row.added_lines ?? '?'} −${row.removed_lines ?? '?'}) — too large; only its size was kept.`;
  const d = await diffAny(row.before_text, row.after_text, { context: 3 });
  const out = [`--- ${row.kind === 'create' ? '/dev/null' : `a/${path}`}`, `+++ ${row.kind === 'delete' ? '/dev/null' : `b/${path}`}`];
  for (const h of d.hunks) {
    const oldN = h.lines.filter(l => l.t !== '+').length;
    const newN = h.lines.filter(l => l.t !== '-').length;
    out.push(`@@ -${h.oldStart},${oldN} +${h.newStart},${newN} @@`);
    for (const l of h.lines) out.push(`${l.t}${l.text}`);
  }
  if (out.length > maxLines) return `${out.slice(0, maxLines).join('\n')}\n… (${out.length - maxLines} more diff lines; +${d.added} −${d.removed} in all)`;
  return out.join('\n');
}

export function changeFiles(workspaceId, changeSet) {
  return queued(async (db) => (await db.getAllAsync(
    `SELECT path, kind, before_text, after_text FROM workspace_changes
     WHERE workspace_id = ? AND change_set = ? AND path IS NOT NULL ORDER BY path`, [workspaceId, changeSet]))
    .map(r => ({ path: r.path, kind: r.kind, before: r.before_text, after: r.after_text, kept: r.before_text != null || r.after_text != null })));
}

/** One recorded write (a step's own change) → { path, kind, before, after, kept } | null. */
export function changeRow(workspaceId, changeId) {
  return queued(async (db) => {
    const r = await db.getFirstAsync('SELECT path, kind, before_text, after_text FROM workspace_changes WHERE workspace_id = ? AND id = ?', [workspaceId, changeId]);
    return r ? { path: r.path, kind: r.kind, before: r.before_text, after: r.after_text, kept: r.before_text != null || r.after_text != null } : null;
  });
}

/**
 * How many file changes a workspace had AFTER a moment (a map's build time):
 * → { changes, files, newest } — map freshness for map_index_status / map_overview.
 */
export function changesSince(workspaceId, iso) {
  return queued(async (db) => {
    const r = await db.getFirstAsync(
      `SELECT COUNT(*) AS n, COUNT(DISTINCT path) AS files, MAX(created_at) AS newest FROM workspace_changes
       WHERE workspace_id = ? AND path IS NOT NULL AND created_at > ?`, [workspaceId, iso || '']);
    return { changes: r?.n || 0, files: r?.files || 0, newest: r?.newest || null };
  });
}
