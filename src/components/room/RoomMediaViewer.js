/**
 * The conversation's media viewer: every photo and video of the room, oldest
 * first, opened at the one you tapped. Swipe for the next; drawings and masks
 * stay current (the entries are read live while it is open).
 */
import React, { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { ImageViewer } from './bubble/ImageGallery';
import { roomMediaItems } from '../../features/room/roomMedia';

export default function RoomMediaViewer({ roomId, startId, onClose, onOpenEntry }) {
  const artifacts = useSelector(st => st.notebook.artifacts);
  // The LIST is fixed for this opening (the chat may grow meanwhile); the
  // entries' drawings are re-read so a saved mask shows at once.
  const base = useMemo(() => roomMediaItems(roomId, artifacts), [roomId, startId]);   // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => {
    const byId = new Map(artifacts.map(a => [a.id, a]));
    return base.map(it => (it.artifactId && byId.get(it.artifactId)
      ? { ...it, annotations: byId.get(it.artifactId).annotations || null, title: byId.get(it.artifactId).title || it.title }
      : it));
  }, [base, artifacts]);
  const index = Math.max(0, items.findIndex(it => it.id === startId || it.artifactId === startId || it.uri === startId));
  if (!items.length) return null;
  return <ImageViewer images={items} index={index} onClose={onClose} onOpenEntry={onOpenEntry} />;
}
