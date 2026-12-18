/**
 * GOALS (round 74) — an assistant that acts on its own, on the room's host (server goals.rs).
 *
 * A goal: one assistant, one room, an instruction in your words, how often it checks, and what it may
 * spend a day. Each check, the assistant decides: it acts and reports in the room, or it stays quiet.
 * The room must be on a host (synced, or a server's room) — the checks run there, also while every
 * phone sleeps.
 */
import { connectionOf } from '../../services/server/instances';

/** The host connection and its room id for a room of this phone; null when it is on no host. */
export function hostOf(room) {
  const s = room?.sync;
  if (!s?.instanceId || !s?.roomId) return null;
  const c = connectionOf(s.instanceId);
  return c ? { c, roomId: s.roomId, instanceId: s.instanceId } : null;
}

export const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/**
 * A schedule ↔ its parts. Pure — tested.
 *   every:240 → { kind: 'every', minutes }      daily:09:00 → { kind: 'daily', time }
 *   weekly:mon,thu@09:00 → { kind: 'weekly', days, time }  (round 120)
 *   at:<ISO> → { kind: 'once', at }  (round 120)           event → { kind: 'event' }
 */
export function readSchedule(s) {
  const v = String(s || '');
  if (v === 'event') return { kind: 'event' };
  const m = /^every:(\d+)$/.exec(v);
  if (m) return { kind: 'every', minutes: Number(m[1]) };
  const d = /^daily:(\d\d:\d\d)$/.exec(v);
  if (d) return { kind: 'daily', time: d[1] };
  const w = /^weekly:([a-z,]+)@(\d\d:\d\d)$/.exec(v);
  if (w) return { kind: 'weekly', days: w[1].split(',').filter(x => WEEK.includes(x)), time: w[2] };
  const o = /^at:(.+)$/.exec(v);
  if (o) return { kind: 'once', at: o[1] };
  return { kind: 'every', minutes: 240 };
}
export function writeSchedule(x) {
  if (x.kind === 'event') return 'event';
  if (x.kind === 'daily') return `daily:${x.time}`;
  if (x.kind === 'weekly') return `weekly:${WEEK.filter(d => (x.days || []).includes(d)).join(',') || 'mon'}@${x.time || '09:00'}`;
  if (x.kind === 'once') return `at:${x.at}`;
  return `every:${Math.max(1, Math.round(x.minutes))}`;
}

/** Short weekday names, in the app's language. */
export const dayNames = (t) => ({
  mon: t('goals.day.mon', 'Mon'), tue: t('goals.day.tue', 'Tue'), wed: t('goals.day.wed', 'Wed'), thu: t('goals.day.thu', 'Thu'),
  fri: t('goals.day.fri', 'Fri'), sat: t('goals.day.sat', 'Sat'), sun: t('goals.day.sun', 'Sun'),
});

/** A local date and time with this device's offset → an ISO time ("2026-12-14T09:00:00-03:00"). Pure — tested. */
export function localIso(date, time, offsetMin) {
  const sign = offsetMin < 0 ? '-' : '+';
  const a = Math.abs(offsetMin);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date}T${time}:00${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

/** How a schedule reads: "Every 4 hours", "Every day at 09:00", "Mon, Thu at 09:00", "Once, 14 Dec 09:00". Pure — tested. */
export function scheduleText(s, t) {
  const x = readSchedule(s);
  if (x.kind === 'event') return t('goals.onEvent', 'When something happens');
  if (x.kind === 'daily') return t('goals.daily', 'Every day at {{time}}', { time: x.time });
  if (x.kind === 'weekly') { const n = dayNames(t); return t('goals.weekly', '{{days}} at {{time}}', { days: x.days.map(d => n[d]).join(', '), time: x.time }); }
  if (x.kind === 'once') {
    const at = new Date(x.at);
    return t('goals.once', 'Once, {{when}}', { when: Number.isNaN(at.getTime()) ? x.at : at.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) });
  }
  if (x.minutes % 60 === 0) return x.minutes === 60 ? t('goals.hourly', 'Every hour') : t('goals.everyHours', 'Every {{n}} hours', { n: x.minutes / 60 });
  return t('goals.everyMinutes', 'Every {{n}} minutes', { n: x.minutes });
}

/** This device's offset from UTC in minutes (east positive), for "every day at 09:00". */
export const tzOffsetMin = () => -new Date().getTimezoneOffset();

/**
 * Is this a schedule we know? (round 122) readSchedule reads anything unknown as "every 4 hours" — a
 * model writing "in:1" or "once" got a goal every 4 hours instead of a refusal it could correct.
 * Pure — tested.
 */
export function validSchedule(s) {
  const v = String(s || '').trim();
  if (v === 'event' || /^every:\d+$/.test(v) || /^daily:([01]\d|2[0-3]):[0-5]\d$/.test(v)) return true;
  const w = /^weekly:([a-z,]+)@([01]\d|2[0-3]):[0-5]\d$/.exec(v);
  if (w) return w[1].split(',').every(d => WEEK.includes(d));
  const o = /^at:(.+)$/.exec(v);
  return !!o && Number.isFinite(new Date(o[1]).getTime());
}

/**
 * The time HERE, for the model (round 122): "Sun 2026-12-13 16:45, America/Santiago (UTC-03:00)". A
 * model told only an ISO time in UTC took the device for UTC and set "4:40 pm Chile time" as 19:40.
 * Pure — tested.
 */
export function localNow(d = new Date(), zone = null) {
  const pad = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const a = Math.abs(off);
  let tz = zone;
  if (tz == null) { try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { tz = ''; } }
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  return `${day} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}, ${tz ? `${tz} ` : ''}(UTC${off < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)})`;
}

/** What every goal and reminder tool says about time (round 122). */
export const timeNote = () => `The person's local time now: ${localNow()}. Every HH:MM in a schedule is THIS local time — never convert it to UTC; a time "in Chile", "in Madrid"… that is another zone: convert it to this one first. An "at:" time needs this offset.`;

export const listGoals = (h, d = {}) => h.c.request('goal.list', { room: h.roomId, ...d });
export const saveGoal = (h, goal) => h.c.request('goal.save', { room: h.roomId, tzOffsetMin: tzOffsetMin(), ...goal });
export const deleteGoal = (h, id) => h.c.request('goal.delete', { id });
export const runGoal = (h, id) => h.c.request('goal.run', { id });
export const goalRuns = (h, id) => h.c.request('goal.runs', { id, limit: 30 });
/** The goal's event address (round 75): another app calls it and a check starts. → { url } once. */
export const hookGoal = (h, id, on = true) => h.c.request('goal.hook', { id, on });
