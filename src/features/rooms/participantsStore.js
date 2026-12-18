/**
 * A synced room's PEOPLE, kept apart from its messages (round 49).
 *
 * The participants bar and the room info sheet used to work them out from
 * the messages loaded on screen — a person who wrote long ago was missing,
 * and the list waited for messages. Now:
 *   - the host says who is in the room (`room.participants` in a server's
 *     room: who wrote there, newest first; `room.guests` in your own room),
 *     20 at a time;
 *   - the last list is kept on the phone (one small AsyncStorage row per
 *     room, at most MAX_KEPT people) and shown AT ONCE on opening the room;
 *   - neither yet (first visit, host not reachable): who wrote among the
 *     messages this phone has — the old way, only as the fallback.
 *
 * Only the ACCOUNT on the room's own host is "me": a "Guest" this phone
 * wrote as while not connected is never listed beside it.
 */
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const PAGE = 20;
const MAX_KEPT = 60;
const KEY = (roomId) => `vx.roomPeople.${roomId}`;

const mem = new Map();          // roomId → { people, more, at }
const listeners = new Map();    // roomId → Set<fn>

function emit(roomId) { (listeners.get(roomId) || new Set()).forEach((l) => { try { l(); } catch { /* */ } }); }

/** Same person once; the first one wins (the host's order). Pure — tested. */
export function mergePeople(a, b) {
  const seen = new Set();
  const out = [];
  for (const p of [...(a || []), ...(b || [])]) {
    if (!p?.id || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  return out;
}

/**
 * Who is NOT shown (pure — tested): this phone's own guest / local ids when
 * there is an account on the room's host (that account is "me" there).
 */
export function withoutLocalSelf(people, { hostAccountId = null, localIds = [] } = {}) {
  if (!hostAccountId) return people || [];
  const drop = new Set(localIds.filter(Boolean).filter(id => id !== hostAccountId));
  return (people || []).filter(p => !drop.has(p.id));
}

export function peopleOf(roomId) { return mem.get(roomId) || null; }

async function readCache(roomId) {
  if (mem.has(roomId)) return mem.get(roomId);
  try {
    const raw = await AsyncStorage.getItem(KEY(roomId));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!Array.isArray(v?.people)) return null;
    if (!mem.has(roomId)) { mem.set(roomId, { people: v.people, more: !!v.more, at: v.at || 0, cached: true }); emit(roomId); }
    return mem.get(roomId);
  } catch { return null; }
}

function save(roomId, entry) {
  mem.set(roomId, entry);
  emit(roomId);
  try {
    AsyncStorage.setItem(KEY(roomId), JSON.stringify({ people: entry.people.slice(0, MAX_KEPT), more: entry.more || entry.people.length > MAX_KEPT, at: entry.at })).catch(() => {});
  } catch { /* */ }
}

/**
 * Fetch a page from the host. `fetchPage(offset, limit)` → { people, more }
 * (injected: serverSync.roomPeople / roomSync.roomGuests). Offset 0 replaces
 * the list; a later page adds to it.
 */
export async function loadPeople(roomId, fetchPage, offset = 0) {
  const r = await fetchPage(offset, PAGE);
  // Everything a row shows (round 51: the message count was dropped — "{{n}} message(s)" showed raw).
  const page = (r?.people || []).map(p => ({ id: p.id, handle: p.handle || null, displayName: p.displayName || null, color: p.color || null, avatar: p.avatar || null,
    ...(Number.isFinite(p.messages) ? { messages: p.messages } : {}), ...(p.last ? { last: p.last } : {}) }));
  const had = mem.get(roomId);
  const people = offset ? mergePeople(had?.people, page) : page;
  save(roomId, { people, more: !!r?.more, at: Date.now() });
  return mem.get(roomId);
}

/** Forget a room's people (it was left / deleted). */
export function dropPeople(roomId) {
  mem.delete(roomId);
  try { AsyncStorage.removeItem(KEY(roomId)).catch(() => {}); } catch { /* */ }
  emit(roomId);
}

/**
 * The room's people for a screen: the kept list at once, then the host's
 * first page; `more()` asks for the next 20. `fetchPage` null (not synced):
 * nothing — the caller falls back to who wrote among its messages.
 */
export function useRoomPeopleList(roomId, fetchPage, deps = []) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!roomId) return undefined;
    const set = listeners.get(roomId) || new Set();
    const l = () => bump(x => x + 1);
    set.add(l);
    listeners.set(roomId, set);
    return () => { set.delete(l); };
  }, [roomId]);
  useEffect(() => {
    if (!roomId || !fetchPage) return;
    readCache(roomId).finally(() => { loadPeople(roomId, fetchPage, 0).catch(() => {}); });
  }, [roomId, !!fetchPage, ...deps]);   // eslint-disable-line react-hooks/exhaustive-deps
  const more = useCallback(() => {
    const had = mem.get(roomId);
    if (!fetchPage || !had?.more) return Promise.resolve(had);
    return loadPeople(roomId, fetchPage, had.people.length).catch(() => had);
  }, [roomId, fetchPage]);
  const entry = roomId ? mem.get(roomId) : null;
  return { people: entry?.people || null, hasMore: !!entry?.more, more };
}
