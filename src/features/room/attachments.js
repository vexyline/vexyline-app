/**
 * Photos waiting to go out with the NEXT message in a room.
 *
 * Photo / Camera save the picture to the Notebook (an import job) and put it
 * here; the tray above the composer shows it; sending takes it. Per room,
 * module-level (the tray and the send path are different components).
 */
import { useCallback, useSyncExternalStore } from 'react';
import { store } from '../../store';
import { sendToServer } from '../../services/server/serverNotebook';

const MAX_PENDING = 10;
const pending = new Map();     // roomId -> [{ type: 'image', artifactId, uri, mime, width, height }]
const listeners = new Map();
const EMPTY = [];
const emit = (roomId) => listeners.get(roomId)?.forEach(cb => cb());

export function addPending(roomId, att) {
  pending.set(roomId, [...(pending.get(roomId) || []), att].slice(-MAX_PENDING));   // up to 10 (the picker's limit)
  emit(roomId);
}
export function removePending(roomId, artifactId) {
  pending.set(roomId, (pending.get(roomId) || []).filter(a => a.artifactId !== artifactId));
  emit(roomId);
}
/** Is anything waiting? (a message may be photos only) */
export const hasPending = (roomId) => (pending.get(roomId) || EMPTY).length > 0;

/** Pasted text waiting as an attachment (no job, nothing saved yet). */
export function addPendingText(roomId, text) {
  const words = (String(text).match(/\S+/g) || []).length;
  const first = String(text).trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 60);
  addPending(roomId, { type: 'text', artifactId: `paste_${Date.now()}`, text: String(text), words, title: first || 'Pasted text' });
}

// ── "Save to the server's Library" (round 38 M2) ─────────────────────────
// Per room: off by default. On, what goes with the next message is also put
// in the server's Library (in the folder chosen), and the message points at
// those copies — so members can open them.
const saveTo = new Map();   // roomId → { on, folderId }
const saveSubs = new Map();
const NO_SAVE = { on: false, folderId: null };
export function setSaveTo(roomId, next) {
  saveTo.set(roomId, { ...(saveTo.get(roomId) || NO_SAVE), ...next });
  saveSubs.get(roomId)?.forEach(cb => cb());
}
export function useSaveTo(roomId) {
  const sub = useCallback((cb) => {
    if (!saveSubs.has(roomId)) saveSubs.set(roomId, new Set());
    saveSubs.get(roomId).add(cb);
    return () => saveSubs.get(roomId)?.delete(cb);
  }, [roomId]);
  return useSyncExternalStore(sub, () => saveTo.get(roomId) || NO_SAVE);
}
function saveToServer(roomId, list) {
  const pref = saveTo.get(roomId);
  if (!pref?.on) return list;
  const st = store.getState();
  const room = (st.rooms?.rooms || []).find(r => r.id === roomId);
  const server = room?.serverId ? (st.contacts?.servers || []).find(x => x.id === room.serverId) : null;
  // Round 120: never from an encrypted room — the server's Library is readable by the host.
  if (!server || room.e2e) return list;
  const ids = list.map(a => a.artifactId).filter(id => id && !String(id).startsWith('paste_'));
  const r = sendToServer(server, ids, pref.folderId || null);
  return list.map(a => (r.copies?.[a.artifactId] ? { ...a, artifactId: r.copies[a.artifactId], serverId: server.id } : a));
}

/** Take (and clear) what's waiting. */
export function takePending(roomId) {
  const list = pending.get(roomId) || EMPTY;
  pending.delete(roomId);
  emit(roomId);
  return list;
}
/**
 * Take what's waiting, ready to put on a message: pasted text becomes a
 * Notebook entry NOW (its card goes with the message); photos stay as they
 * are. The same for every room — with an assistant or only people.
 */
export function takePendingForMessage(roomId, { dispatch, addArtifact, newId, assistantId = null }) {
  return saveToServer(roomId, takePending(roomId).map((a) => {
    if (a.type !== 'text') return a;
    const id = newId();
    dispatch(addArtifact({
      id, type: 'document', title: a.title, content: a.text, words: a.words,
      createdAt: new Date().toISOString(), origin: 'paste', roomId, assistantId,
    }));
    return { type: 'artifact', artifactId: id, title: a.title };
  }));
}

export function usePendingAttachments(roomId) {
  const sub = useCallback((cb) => {
    if (!listeners.has(roomId)) listeners.set(roomId, new Set());
    listeners.get(roomId).add(cb);
    return () => listeners.get(roomId)?.delete(cb);
  }, [roomId]);
  return useSyncExternalStore(sub, () => pending.get(roomId) || EMPTY);
}
