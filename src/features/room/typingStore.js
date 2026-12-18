/**
 * Who is TYPING in a room (round 36 B5): the host relays `room.typing`; each
 * lasts 5 s unless renewed. useTyping(roomId) → [{ id, name }].
 */
import { useSyncExternalStore } from 'react';

const TTL = 5000;
const rooms = new Map();   // localRoomId → Map(accountId → { name, until })
const subs = new Set();
const EMPTY = [];
let cache = new Map();     // localRoomId → the array last handed out (stable identity)

function emit() { subs.forEach(l => { try { l(); } catch { /* */ } }); }

export function setTyping(roomId, id, name) {
  const m = rooms.get(roomId) || new Map();
  m.set(id, { name, until: Date.now() + TTL });
  rooms.set(roomId, m);
  cache.delete(roomId);
  emit();
  setTimeout(() => { cache.delete(roomId); emit(); }, TTL + 50);
}
/** They sent the message: no longer typing. */
export function stopTyping(roomId, id) {
  const m = rooms.get(roomId);
  if (m?.delete(id)) { cache.delete(roomId); emit(); }
}
export function typingIn(roomId, now = Date.now()) {
  if (cache.has(roomId)) return cache.get(roomId);
  const m = rooms.get(roomId);
  const list = m ? [...m].filter(([, v]) => v.until > now).map(([id, v]) => ({ id, name: v.name })) : EMPTY;
  const out = list.length ? list : EMPTY;
  cache.set(roomId, out);
  return out;
}
export function useTyping(roomId) {
  return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => typingIn(roomId));
}
