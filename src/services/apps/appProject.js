/**
 * Every app can be a PROJECT: a workspace (files, history, checkpoints, the
 * code map, workflows, machines) — the same machinery as a workspace entry.
 *
 *   createAppProject(title, { files, actor })   a new workspace with these files
 *   makeAppProject(artifact, { actor })        a one-page app → a project with
 *                                              its page as index.html (nothing lost:
 *                                              the entry keeps its HTML as well)
 */
import { ensureProject, ensureWorkspace } from '../../db/workspaces';
import { writeTracked, newChangeSet } from '../workspace/journal';
import { appDispatchAction } from '../appState';
import { patchArtifact } from '../../store/slices/notebookSlice';

export async function createAppProject(id, title, files, { actor = 'you', label = null } = {}) {
  const wsId = `ws_app_${id}`;
  const projectId = `project_${wsId}`;
  await ensureProject({ id: projectId, displayName: title });
  await ensureWorkspace({ id: wsId, projectId, displayName: `${title} (app)`, rootKey: wsId });
  const cs = newChangeSet();
  for (const [path, text] of Object.entries(files)) {
    await writeTracked(wsId, path, text, { changeSet: cs, label: label || `${actor}: new app`, actor });
  }
  return { wsId, projectId, changeSet: cs };
}

export async function makeAppProject(artifact, { actor = 'you' } = {}) {
  if (!artifact || artifact.type !== 'app') throw new Error('Not an app.');
  if (artifact.workspaceId) return { wsId: artifact.workspaceId, projectId: artifact.projectId, already: true };
  const html = String(artifact.content || '').trim() || '<!doctype html><html><body></body></html>';
  const r = await createAppProject(artifact.id, artifact.title || 'App', { 'index.html': html }, { actor, label: `${actor}: made the app a project` });
  appDispatchAction(patchArtifact({ id: artifact.id, workspaceId: r.wsId, projectId: r.projectId }));
  return r;
}
