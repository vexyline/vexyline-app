/**
 * What a link carries besides the entry (round 87), for things the host doesn't have:
 *   a workspace of yours → its files (uploaded as blobs, by hash)
 *   a 3D scene placing other entries → the scene put together (models and textures filled in)
 *   round 145: anything but a photo → its picture for link previews (shareCard: title, a line, what it is)
 * → { files?, scene?, card? } or null.
 */
import { manifestOf } from '../server/projectFiles';
import { modelOf } from '../model3d/scene';
import { hasSceneRefs, resolveSceneRefs } from '../model3d/sceneRefs';
import { uriBase64 } from '../../utils/uriBase64';
import { store } from '../../store';
import { shareCard } from './shareCard';

export const SCENE_MAX = 6 * 1024 * 1024;

export async function shareExtra(host, a) {
  if (!a) return null;
  const base = await contentExtra(host, a);
  const card = await shareCard(host, a);   // null when it has none (a photo, another script, Skia away)
  return card ? { ...(base || {}), card } : base;
}

async function contentExtra(host, a) {
  if (a.type === 'workspace' && a.workspaceId && !a.serverId) {
    const files = await manifestOf(host, a.workspaceId);
    return files.length ? { files } : null;
  }
  if (a.type === 'model3d') {
    const m = modelOf(a);
    if (m?.kind !== 'scene' || !hasSceneRefs(m.scene)) return null;
    const arts = store.getState().notebook?.artifacts || [];
    const { scene } = await resolveSceneRefs(m.scene, { entryOf: (id) => arts.find(x => x.id === id) || null, readB64: uriBase64, self: a.id });
    return JSON.stringify(scene).length <= SCENE_MAX ? { scene } : null;
  }
  return null;
}
