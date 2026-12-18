import audioService from '../../services/audioService';
import ttsFileService from '../../services/ttsFileService';
import { removeArtifacts } from '../../store/slices/notebookSlice';
import { notebookEvents } from './notebookEvents';
import { meantToRemove } from '../../services/server/notebookSync';
import { removeImport } from '../../services/documents/storage';
import { removeWorkspace } from '../../services/workspace/storage';
import { listMaps, deleteMap } from '../../db/maps';

const urisOf = (a) => [a.uri, ...(a.files || []).map(f => f.uri)].filter(Boolean);

/**
 * Order: release → state → back-references → files.
 *
 * This reverses the old "files first" rule on purpose. The uris are captured
 * before anything changes, so dropping state first can't lose them. A file
 * that outlives its artifact is an orphan that prune() collects. An artifact
 * that outlives its file is a dead link the user can tap, which is the bug
 * we just had.
 */
export const deleteArtifacts = (ids) => async (dispatch, getState) => {
  if (!ids?.length) return;
  const drop = new Set(ids);
  const doomed = getState().notebook.artifacts.filter(a => drop.has(a.id));
  const uris = doomed.flatMap(urisOf);

  // The player holds the file open. Deleting it underneath gives a player
  // that looks loaded and plays nothing.
  const track = audioService.getTrack();
  if (track && (drop.has(track.artifactId) || uris.includes(track.uri))) {
    await audioService.stop();
  }

  // Deleted on purpose: the host deletes them too, however many (round 89 holds back the rest).
  meantToRemove(ids);
  dispatch(removeArtifacts(ids));
  notebookEvents.removed(doomed);

  await Promise.allSettled(uris.map(async (uri) => ttsFileService.remove(uri)));
  // Imported files (documents, photos) live in one folder per artifact.
  doomed.forEach(a => removeImport(a.dirUri));
  // A workspace / app project goes with its entry: its files and its project
  // map — an assistant reached them after the entry was deleted (round 33 B5).
  // Kept while another entry still uses the same workspace.
  const left = getState().notebook.artifacts;
  const wsGone = [...new Set(doomed.map(a => a.workspaceId).filter(Boolean))].filter(ws => !left.some(a => a.workspaceId === ws));
  await Promise.allSettled(wsGone.map(async (ws) => {
    const maps = await listMaps({ kind: 'project', scopeId: ws }).catch(() => []);
    for (const m of maps) await deleteMap(m.id).catch(() => {});
    removeWorkspace(ws);
  }));
};
