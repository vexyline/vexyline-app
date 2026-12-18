/**
 * REPORTING — ONLY ON VEXYLINE CLOUD (round 62). "Report" exists for what is ON
 * the hosted service: a message in a room there, a person's account there, a
 * server there. It goes to that service's staff with a reason; the service
 * takes the reported text itself from what you can read there.
 *
 * Nothing else can be reported, because nobody else moderates it: a room that is
 * only on this phone, what an assistant wrote with your own provider or a model
 * on the phone, a host someone runs themselves — there is no Report there at
 * all (the option is not shown), and nothing from them is ever sent anywhere.
 *
 * One small store opens the sheet from anywhere (a message's menu, a profile).
 */
import { useSyncExternalStore } from 'react';
import { store } from '../../store';
import { connectionOf } from '../server/instances';

export const REPORT_REASONS = ['spam', 'abuse', 'sexual', 'violence', 'illegal', 'other'];

let current = null;   // { kind, target, roomId?, serverId?, instanceId?, title?, text? }
const subs = new Set();
const emit = () => subs.forEach(fn => fn());
export function openReport(what) { current = what; emit(); }
export function closeReport() { current = null; emit(); }
const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const useReportTarget = () => useSyncExternalStore(subscribe, () => current, () => current);

const hostedInstance = (st, id) => !!id && (st.instances?.list || []).some(h => h.id === id && h.mode === 'hosted');

/** The hosted service this room / person / server is on — or null (then there is nothing to report to). Pure over the state — tested. */
export function reportInstance(st, { roomId = null, instanceId = null } = {}) {
  if (roomId) {
    const room = (st.rooms?.rooms || []).find(r => r.id === roomId);
    const id = room?.sync?.instanceId || null;
    return hostedInstance(st, id) && room?.sync?.roomId ? id : null;
  }
  return hostedInstance(st, instanceId) ? instanceId : null;
}
/** Is there a Report here at all? (Menus ask this before showing the option.) */
export const canReport = (where) => !!reportInstance(store.getState(), where);

/** What is sent for a report. Pure — tested. Never the text of anything: the service reads its own copy. */
export function reportPayload(what, reason, note, { hostRoomId = null } = {}) {
  const base = { reason: REPORT_REASONS.includes(reason) ? reason : 'other' };
  const clean = (s, n) => String(s || '').trim().slice(0, n);
  const extra = clean(note, 1000) ? { note: clean(note, 1000) } : {};
  if (what.kind === 'message') {
    if (!hostRoomId) return null;
    return { ...base, kind: 'message', target: what.target, room: hostRoomId, ...extra };
  }
  return { ...base, kind: what.kind, target: what.target, ...(what.serverId ? { server: what.serverId } : {}),
    ...(what.title ? { title: clean(what.title, 200) } : {}), ...extra };
}

/** Send it. → { ok, already } · throws { code: 'not_cloud' } for anything that is not on the hosted service. */
export async function sendReport(what, reason, note) {
  const st = store.getState();
  const id = reportInstance(st, what);
  const c = id ? connectionOf(id) : null;
  const room = what.roomId ? (st.rooms?.rooms || []).find(r => r.id === what.roomId) : null;
  const payload = c ? reportPayload(what, reason, note, { hostRoomId: room?.sync?.roomId || null }) : null;
  if (!payload) throw Object.assign(new Error('not_cloud'), { code: id ? 'offline' : 'not_cloud' });
  return c.request('report.create', payload);
}
