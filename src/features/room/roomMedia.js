/**
 * Every photo and video of a conversation, oldest first — what the media
 * viewer swipes through: the ones you sent and the ones an assistant brought
 * (files from a machine, pictures from the web, edited photos).
 *
 * Read when the viewer opens (no subscription while you scroll the chat).
 */
import { createContext, useContext } from 'react';
import { messageStore } from '../../db/store';

export function roomMediaItems(roomId, artifacts = []) {
  const byId = new Map(artifacts.map(a => [a.id, a]));
  const msgs = (messageStore.snapshot(roomId)?.data || []).slice().reverse();   // oldest first
  const out = [];
  const seen = new Set();
  const push = (it) => {
    const key = it.artifactId || it.uri;
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ ...it, id: key });
  };
  for (const m of msgs) {
    for (const a of m.attachments || []) {
      if (a.type !== 'image' && a.type !== 'video') continue;
      const art = a.artifactId ? byId.get(a.artifactId) : null;
      push({
        artifactId: a.artifactId || null, type: a.type, uri: art?.uri || a.uri, thumbUri: art?.thumbUri || a.thumbUri || null,
        title: art?.title || null, width: art?.width || a.width || null, height: art?.height || a.height || null,
        annotations: art?.annotations || null, messageId: m.id,
      });
    }
    const ids = m.artifactIds?.length ? m.artifactIds : (m.artifactId ? [m.artifactId] : []);
    for (const id of ids) {
      const art = byId.get(id);
      if (!art || !art.uri || (art.type !== 'image' && art.type !== 'video')) continue;
      push({
        artifactId: art.id, type: art.type, uri: art.uri, thumbUri: art.thumbUri || null, title: art.title || null,
        width: art.width || null, height: art.height || null, annotations: art.annotations || null, messageId: m.id,
      });
    }
  }
  return out;
}

/** (idOrUri) => void — opens the conversation's media viewer at that item. Null outside a room. */
export const MediaViewerContext = createContext(null);
export const useOpenMedia = () => useContext(MediaViewerContext);
