import { transaction, queued } from './queue';

const json = (v) => (v == null ? null : JSON.stringify(v));
const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const now = () => new Date().toISOString();

const project = (r) => r && ({
  id: r.id, displayName: r.display_name, createdAt: r.created_at, updatedAt: r.updated_at,
});
const workspace = (r) => r && ({
  id: r.id, projectId: r.project_id, displayName: r.display_name, rootKey: r.root_key,
  createdAt: r.created_at, updatedAt: r.updated_at,
});

/** Create or update an explicit identity. The id is always caller-owned. */
export function ensureProject({ id, displayName }) {
  const t = now();
  return transaction(async (db) => {
    await db.runAsync(
      `INSERT INTO projects (id, display_name, created_at, updated_at) VALUES (?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET display_name = excluded.display_name, updated_at = excluded.updated_at`,
      [id, String(displayName || 'Project').trim() || 'Project', t, t]);
    return project(await db.getFirstAsync('SELECT * FROM projects WHERE id = ?', [id]));
  });
}

export function ensureWorkspace({ id, projectId, displayName, rootKey = id }) {
  const t = now();
  return transaction(async (db) => {
    await db.runAsync(
      `INSERT INTO workspaces (id, project_id, display_name, root_key, created_at, updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET project_id = excluded.project_id, display_name = excluded.display_name,
         root_key = excluded.root_key, updated_at = excluded.updated_at`,
      [id, projectId, String(displayName || 'Workspace').trim() || 'Workspace', rootKey, t, t]);
    return workspace(await db.getFirstAsync('SELECT * FROM workspaces WHERE id = ?', [id]));
  });
}

export function recordWorkspaceImport({ id, workspaceId, archiveName, archiveRoot, byteCount, rejectedPaths = [], provenance = null }) {
  return queued(db => db.runAsync(
    `INSERT INTO workspace_imports
       (id, workspace_id, archive_name, archive_root, byte_count, rejected_paths, provenance, imported_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [id, workspaceId, archiveName || null, archiveRoot || null, Number(byteCount) || 0,
      json(rejectedPaths), json(provenance), now()]), { label: 'workspace-import' });
}

export const getProject = (id) => queued(async db => project(await db.getFirstAsync('SELECT * FROM projects WHERE id = ?', [id])));
export const getWorkspace = (id) => queued(async db => workspace(await db.getFirstAsync('SELECT * FROM workspaces WHERE id = ?', [id])));
export const listWorkspaces = ({ projectId = null } = {}) => queued(async (db) => {
  const rows = await db.getAllAsync(
    projectId ? 'SELECT * FROM workspaces WHERE project_id = ? ORDER BY display_name COLLATE NOCASE, id' : 'SELECT * FROM workspaces ORDER BY display_name COLLATE NOCASE, id',
    projectId ? [projectId] : []);
  return rows.map(workspace);
});
export const importsForWorkspace = (workspaceId) => queued(async db => (await db.getAllAsync(
  'SELECT * FROM workspace_imports WHERE workspace_id = ? ORDER BY imported_at DESC', [workspaceId])).map(r => ({
  id: r.id, workspaceId: r.workspace_id, archiveName: r.archive_name, archiveRoot: r.archive_root,
  byteCount: r.byte_count, rejectedPaths: parse(r.rejected_paths) || [], provenance: parse(r.provenance), importedAt: r.imported_at,
})));
