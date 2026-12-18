/**
 * Spirits: asking an assistant something inside ANY conversation, without
 * posting to it.
 *
 * The composer's attach row carries the spirit's avatar. Tap it and the next
 * message you send goes to the spirit instead of the room; long-press to
 * change which assistant it is. Both your question and the answer are
 * EPHEMERAL: only you see them, they are never written to the conversation
 * (messageStore add/patch skip SQLite for `ephemeral` messages), and they are
 * gone when the room is reopened.
 *
 * The spirit is a full assistant: its models, tools, documents, notes and
 * knowledge all work. Its thread is kept apart from the room's, so asking it
 * something doesn't leak into what the room's assistant remembers.
 */
import { useCallback, useSyncExternalStore } from 'react';

const chosen = new Map();     // roomId -> assistantId
const asking = new Set();     // rooms where the next message goes to the spirit
const listeners = new Map();

const emit = (roomId) => listeners.get(roomId)?.forEach(cb => cb());
const snapshot = (roomId) => `${chosen.get(roomId) || ''}:${asking.has(roomId) ? 1 : 0}`;

export function setSpirit(roomId, assistantId) {
  chosen.set(roomId, assistantId);
  asking.add(roomId);           // choosing one means you want to ask it
  emit(roomId);
}
export function toggleAsking(roomId) {
  if (asking.has(roomId)) asking.delete(roomId); else asking.add(roomId);
  emit(roomId);
}
export function stopAsking(roomId) { asking.delete(roomId); emit(roomId); }
export const spiritId = (roomId) => chosen.get(roomId) || null;
export const isAsking = (roomId) => asking.has(roomId);

/** { assistantId, asking } for this room, subscribed. */
export function useSpirit(roomId) {
  const sub = useCallback((cb) => {
    if (!listeners.has(roomId)) listeners.set(roomId, new Set());
    listeners.get(roomId).add(cb);
    return () => listeners.get(roomId)?.delete(cb);
  }, [roomId]);
  const key = useSyncExternalStore(sub, () => snapshot(roomId));
  const [assistantId, flag] = key.split(':');
  return { assistantId: assistantId || null, asking: flag === '1' };
}
