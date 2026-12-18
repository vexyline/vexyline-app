/**
 * PEOPLE PREFERENCES on this phone (round 36 S6/S8): who is BLOCKED and what is
 * MUTED. Kept in one small file (never synced: it is this person's own choice
 * on this phone).
 *
 *   mutes   key → until (ms since epoch; FOREVER = -1)
 *           keys: person:<instanceId>:<accountId> · room:<localRoomId> · server:<serverId>
 *   blocked accountKey → { name, handle, instanceId, at }
 *
 *   isMuted(key) · muteFor(key, ms | FOREVER) · unmute(key) · mutedUntil(key)
 *   block(person) · unblock(key) · isBlocked(instanceId, accountId) · blockedList()
 *   usePeoplePrefs()  re-renders on change · onPeoplePrefs(fn) hears every change
 *   peoplePrefsState() the whole state (services/notify/hostNotify mirrors it to hosts,
 *                     so a host never PUSHES what you muted or whom you blocked)
 *   also: mentions:<serverId> (only when mentioned) · preview:<instanceId> (no message text)
 *   MUTE_STEPS / muteLabel  the "mute for" slider's stops (not linear)
 */
import { useSyncExternalStore } from 'react';
import { File, Paths } from 'expo-file-system';
import { t as tx } from '../../i18n';

export const FOREVER = -1;
let state = { mutes: {}, blocked: {} };
let loaded = false;
const subs = new Set();
const file = () => new File(Paths.document, 'people-prefs.json');

function load() {
  if (loaded) return;
  loaded = true;
  try { const f = file(); if (f.exists) state = { mutes: {}, blocked: {}, ...JSON.parse(f.textSync()) }; } catch { /* first run */ }
}
let saveTimer = null;
function changed() {
  state = { ...state };
  subs.forEach(l => { try { l(); } catch { /* */ } });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { const f = file(); if (!f.exists) f.create(); f.write(JSON.stringify(state)); } catch { /* next time */ } }, 200);
}

export const personKey = (instanceId, accountId) => `person:${instanceId || '-'}:${accountId}`;

export function mutedUntil(key, now = Date.now()) {
  load();
  const u = state.mutes[key];
  if (u == null) return null;
  if (u === FOREVER || u > now) return u;
  return null;
}
export const isMuted = (key, now) => mutedUntil(key, now) != null;
export function muteFor(key, ms) {
  load();
  state.mutes = { ...state.mutes, [key]: ms === FOREVER ? FOREVER : Date.now() + Math.max(60000, ms) };
  changed();
}
export function unmute(key) { load(); const m = { ...state.mutes }; delete m[key]; state.mutes = m; changed(); }

export function block({ instanceId, accountId, name = null, handle = null }) {
  load();
  state.blocked = { ...state.blocked, [personKey(instanceId, accountId)]: { instanceId, accountId, name, handle, at: new Date().toISOString() } };
  changed();
}
export function unblock(key) { load(); const b = { ...state.blocked }; delete b[key]; state.blocked = b; changed(); }
export function isBlocked(instanceId, accountId) { load(); return !!state.blocked[personKey(instanceId, accountId)]; }
export function blockedList() { load(); return Object.entries(state.blocked).map(([key, v]) => ({ key, ...v })); }

export function onPeoplePrefs(fn) { subs.add(fn); return () => subs.delete(fn); }
export function peoplePrefsState() { load(); return state; }

export function usePeoplePrefs() {
  return useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => { load(); return state; });
}

/**
 * The slider's stops: short ones close together at the start, long ones at
 * the end — a straight line whose meaning is not linear (round 36 S6).
 */
const MIN = 60000; const H = 60 * MIN; const D = 24 * H;
export const MUTE_STEPS = [15 * MIN, H, 2 * H, 4 * H, 8 * H, D, 2 * D, 3 * D, 7 * D, 14 * D, 30 * D, 90 * D, FOREVER];
export function muteLabel(ms) {
  if (ms === FOREVER) return tx('people.mute.forever', 'Until I turn them on');
  if (ms < H) return tx('people.mute.minutes', '{{n}} minutes', { n: Math.round(ms / MIN) });
  if (ms < D) return tx('people.mute.hours', '{{n}} hour(s)', { n: Math.round(ms / H) });
  if (ms < 7 * D) return tx('people.mute.days', '{{n}} day(s)', { n: Math.round(ms / D) });
  if (ms < 30 * D) return tx('people.mute.weeks', '{{n}} week(s)', { n: Math.round(ms / (7 * D)) });
  return tx('people.mute.months', '{{n}} month(s)', { n: Math.round(ms / (30 * D)) });
}
/** What is left of a mute, for the line under the slider. */
export function untilLabel(until, now = Date.now()) {
  if (until === FOREVER) return tx('people.mute.offForever', 'Off until you turn them on');
  const left = until - now;
  if (left <= 0) return null;
  return tx('people.mute.offFor', 'Off for {{left}} more', { left: muteLabel(left) });
}
/** The slider position (0…1) closest to a remaining time. */
export function stepIndexFor(until, now = Date.now()) {
  if (until == null) return 0;
  if (until === FOREVER) return MUTE_STEPS.length - 1;
  const left = until - now;
  let best = 0;
  MUTE_STEPS.forEach((v, i) => { if (v !== FOREVER && Math.abs(v - left) < Math.abs(MUTE_STEPS[best] - left)) best = i; });
  return best;
}
