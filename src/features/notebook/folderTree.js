/**
 * Folders as a TREE: a folder may sit in another (folder.parentId). Entries
 * point at one folder (artifact.folderId). Pure helpers, shared by the
 * folder strip, the "Move" browser and the store.
 */

/** The folders directly in `parentId` (null = the top), by name. */
export function childrenOf(folders, parentId = null) {
  return (folders || []).filter(f => (f.parentId || null) === (parentId || null))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

/** From the top down to `id`: [top, …, folder] (empty for null / unknown). */
export function pathOf(folders, id) {
  const by = new Map((folders || []).map(f => [f.id, f]));
  const out = [];
  let cur = by.get(id);
  const seen = new Set();
  while (cur && !seen.has(cur.id)) { seen.add(cur.id); out.unshift(cur); cur = by.get(cur.parentId); }
  return out;
}

/** `id` and every folder inside it, at any depth. */
export function subtreeIds(folders, id) {
  const out = new Set(id ? [id] : []);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders || []) if (f.parentId && out.has(f.parentId) && !out.has(f.id)) { out.add(f.id); grew = true; }
  }
  return out;
}

/** Whether `id` may move into `parentId` (never into itself or its own subfolder). */
export const canNest = (folders, id, parentId) => !parentId || !subtreeIds(folders, id).has(parentId);

/** "Work › Clients › Acme" */
export const pathLabel = (folders, id, sep = ' › ') => pathOf(folders, id).map(f => f.name).join(sep);

/** Entries per folder, counting those in its subfolders too. */
export function treeCounts(folders, artifacts) {
  const direct = {};
  for (const a of artifacts || []) if (a.folderId) direct[a.folderId] = (direct[a.folderId] || 0) + 1;
  const total = {};
  for (const f of folders || []) {
    let n = 0;
    for (const id of subtreeIds(folders, f.id)) n += direct[id] || 0;
    total[f.id] = n;
  }
  return total;
}
