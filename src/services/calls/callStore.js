/**
 * CALLS IN ROOMS, as this phone knows them (round 45 V1). The host keeps who
 * is in each room's call and tells everyone who can see the room
 * (`call.updated`); this store holds the latest per local room so the room's
 * participants bar, the call button and the session screen draw from it.
 * Also: how far others have read each room (round 45 M7, `room.read`).
 *
 * No React here beyond the hooks; the shapes are the host's:
 *   call { id, room, startedBy, startedAt, ring?: { assistant, name, text, at },
 *          people: [{ account, device, name, mic, cam, screen, speaking, joinedAt }] }
 */
import { useCallback, useSyncExternalStore } from 'react';

const calls = new Map();   // local room id → call
const reads = new Map();   // local room id → { accountId: seq }
const subs = new Set();
let version = 0;
const emit = () => { version += 1; subs.forEach((l) => { try { l(); } catch { /* */ } }); };
const subscribe = (l) => { subs.add(l); return () => subs.delete(l); };

// Who is speaking, kept APART from the call (round 51): it changes many times a second while
// people talk, and every change re-drew every screen holding the call — the room under the call
// screen too. A call that changed only in who speaks keeps its object; only speaking listeners hear.
const speakingNow = new Map();   // local room id → Set of "account:device"
const speakSubs = new Set();
const EMPTY_SET = new Set();
const shapeOf = (call) => (call ? JSON.stringify({ ...call, people: (call.people || []).map(({ speaking, ...rest }) => rest) }) : '');
const shapes = new Map();

export function setRoomCall(localRoomId, call) {
  if (!localRoomId) return;
  const speakers = new Set((call?.people || []).filter(p => p.speaking).map(p => `${p.account}:${p.device}`));
  const had = speakingNow.get(localRoomId) || EMPTY_SET;
  const speakChanged = had.size !== speakers.size || [...speakers].some(k => !had.has(k));
  if (speakChanged) { if (speakers.size) speakingNow.set(localRoomId, speakers); else speakingNow.delete(localRoomId); }
  const shape = shapeOf(call);
  const same = !!call && shapes.get(localRoomId) === shape && calls.has(localRoomId);
  if (!same) {
    if (call) { calls.set(localRoomId, call); shapes.set(localRoomId, shape); } else { calls.delete(localRoomId); shapes.delete(localRoomId); }
    emit();
  }
  if (speakChanged) speakSubs.forEach((l) => { try { l(); } catch { /* */ } });
}
/**
 * My own speaking, at once (round 56): the glow on my tile came back from the host — a round trip
 * late. The engine marks me here the moment my level rises; the host's word follows.
 */
export function setLocalSpeaking(localRoomId, key, on) {
  if (!localRoomId || !key) return;
  const had = speakingNow.get(localRoomId) || EMPTY_SET;
  if (had.has(key) === !!on) return;
  const next = new Set(had);
  if (on) next.add(key); else next.delete(key);
  if (next.size) speakingNow.set(localRoomId, next); else speakingNow.delete(localRoomId);
  speakSubs.forEach((l) => { try { l(); } catch { /* */ } });
}
/** Who speaks in the room's call now: a Set of "account:device" (the same Set while nothing changes). */
export const speakingIn = (localRoomId) => speakingNow.get(localRoomId) || EMPTY_SET;
export function useRoomSpeaking(localRoomId) {
  return useSyncExternalStore(useCallback((l) => { speakSubs.add(l); return () => speakSubs.delete(l); }, []), () => speakingNow.get(localRoomId) || EMPTY_SET);
}
export const roomCall = (localRoomId) => calls.get(localRoomId) || null;
export function useRoomCall(localRoomId) {
  return useSyncExternalStore(subscribe, () => calls.get(localRoomId) || null);
}
/** Every room with a call or a ring (for an incoming-call banner). */
export const activeCalls = () => [...calls.entries()];
export function useCallsVersion() { return useSyncExternalStore(subscribe, () => version); }

export function setRead(localRoomId, accountId, seq) {
  if (!localRoomId || !accountId) return;
  const had = reads.get(localRoomId) || {};
  if ((had[accountId] || 0) >= seq) return;
  reads.set(localRoomId, { ...had, [accountId]: seq });
  emit();
}
const NO_READS = {};
export const readsOf = (localRoomId) => reads.get(localRoomId) || NO_READS;
export function useRoomReads(localRoomId) {
  return useSyncExternalStore(subscribe, () => reads.get(localRoomId) || NO_READS);
}

// The call THIS phone is in (one at a time): { localRoomId, title, iceServers } | null.
let current = null;
export const currentCall = () => current;
export function setCurrentCall(c) { current = c || null; emit(); }
/** The header's call indicator, the room's call button. */
export function useCurrentCall() { return useSyncExternalStore(subscribe, () => current); }

/** Pure helpers — tested. */
/** Who is in the call (people, not an assistant ringing). */
export const peopleIn = (call) => (Array.isArray(call?.people) ? call.people : []);
/**
 * Am I in it? With `deviceId`: THIS device (round 77) — the same account on another device (a phone
 * and the web app, two tabs) is someone else in the call, not "you, join again for sound".
 */
export const amIn = (call, accountId, deviceId = null) => peopleIn(call).some(p => p.account === accountId && (!deviceId || !p.device || p.device === deviceId));
/**
 * A message of yours, as its mark shows (round 45 M7): 'unsynced' (not on the
 * host yet), 'sent' (there, nobody else read it), 'read' (someone did).
 * seq: its seq on the host (null = not there); readMap: { account: seq }.
 */
export function readState(seq, readMap, me = null) {
  if (seq == null) return 'unsynced';
  if (seq < 0) return 'sent';
  return Object.entries(readMap || {}).some(([a, q]) => a !== me && q >= seq) ? 'read' : 'sent';
}
