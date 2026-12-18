/**
 * REMINDERS ON THIS DEVICE (round 120 — "assistant could notify us at certain time"). When the room is
 * on a host, a reminder is a goal there (it reaches every device and the room, also with this phone
 * off — server goals.rs, action "notify"). When it is not, the assistant schedules a notification on
 * this phone instead: no network, no tokens. The web app can only remind while its tab stays open.
 *
 *   whenOf({ at, in_minutes })          → Date | null (pure — tested)
 *   repeatsOf('weekly:mon,thu@09:00')   → [{ weekday, hour, minute }] (pure — tested; Sunday = 1)
 *   remindHere({ text, title, at, repeat, roomId }) → { ids, at } | throws
 */
import { Platform } from 'react-native';
import { t as tx } from '../../i18n';

let N = null;
try { N = require('expo-notifications'); } catch { N = null; }   // eslint-disable-line global-require

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** When a one-time reminder is due; null when nothing usable or in the past. */
export function whenOf({ at = null, in_minutes: inMin = null } = {}, now = Date.now()) {
  let t = null;
  if (at) t = new Date(at).getTime();
  else if (Number.isFinite(Number(inMin)) && Number(inMin) > 0) t = now + Math.min(Number(inMin), 60 * 24 * 366) * 60000;
  return Number.isFinite(t) && t > now ? new Date(t) : null;
}

/** "daily:HH:MM" / "weekly:mon,thu@HH:MM" → the device's repeating triggers; [] when not a repeat. */
export function repeatsOf(repeat) {
  const s = String(repeat || '');
  const d = /^daily:(\d\d):(\d\d)$/.exec(s);
  if (d) return [{ hour: Number(d[1]), minute: Number(d[2]) }];
  const w = /^weekly:([a-z,]+)@(\d\d):(\d\d)$/.exec(s);
  if (!w) return [];
  return w[1].split(',').filter(x => DAYS.includes(x)).map(x => ({ weekday: DAYS.indexOf(x) + 1, hour: Number(w[2]), minute: Number(w[3]) }));
}

let channel = false;
async function ready() {
  if (!N) throw new Error(tx('reminders.noModule', 'This build cannot show notifications.'));
  const p = await N.getPermissionsAsync?.().catch(() => null);
  if (!p?.granted) {
    const r = await N.requestPermissionsAsync?.().catch(() => null);
    if (!r?.granted) throw new Error(tx('reminders.noPermission', 'Notifications are off for Vexyline — turn them on to get reminders.'));
  }
  if (Platform.OS === 'android' && !channel) {
    channel = true;
    await N.setNotificationChannelAsync?.('reminders', { name: tx('notify.channel.reminders', 'Reminders'), importance: N.AndroidImportance?.HIGH ?? 4 }).catch(() => {});
  }
}

const T = () => N?.SchedulableTriggerInputTypes || {};

/** Schedule it here. → { ids, at: Date | null } */
export async function remindHere({ text, title = null, at = null, in_minutes: inMin = null, repeat = null, roomId = null, alarm = false }) {
  const body = String(text || '').trim().slice(0, 1000);
  if (!body) throw new Error(tx('reminders.noText', 'A reminder needs its text.'));
  const reps = repeatsOf(repeat);
  const once = reps.length ? null : whenOf({ at, in_minutes: inMin });
  if (!reps.length && !once) throw new Error(tx('reminders.noTime', 'Say when — a time still to come.'));
  if (reps.length && Platform.OS === 'web') throw new Error(tx('reminders.webRepeat', 'The web app cannot repeat reminders — keep this room on a host for that.'));
  await ready();
  // Round 123: an ALARM rings — the calls channel (its ringtone, full priority, over the lock screen).
  const content = { title: title || tx('reminders.title', 'Reminder'), body, data: { kind: alarm ? 'alarm' : 'reminder', ...(roomId ? { roomId } : {}) },
    ...(alarm ? { sound: 'call_ring.mp3', priority: 'max' } : {}) };
  const android = Platform.OS === 'android' ? { channelId: alarm ? 'calls' : 'reminders' } : {};
  const ids = [];
  if (once) {
    ids.push(await N.scheduleNotificationAsync({ content, trigger: { type: T().DATE ?? 'date', date: once, ...android } }));
  } else {
    for (const r of reps) {
      const trigger = r.weekday ? { type: T().WEEKLY ?? 'weekly', weekday: r.weekday, hour: r.hour, minute: r.minute, ...android }
        : { type: T().DAILY ?? 'daily', hour: r.hour, minute: r.minute, ...android };
      ids.push(await N.scheduleNotificationAsync({ content, trigger }));
    }
  }
  return { ids, at: once };
}

/** Reminders waiting on this device: [{ id, text }]. */
export async function remindersHere() {
  if (!N?.getAllScheduledNotificationsAsync) return [];
  const all = await N.getAllScheduledNotificationsAsync().catch(() => []);
  return all.filter(n => n?.content?.data?.kind === 'reminder').map(n => ({ id: n.identifier, text: n.content?.body || '' }));
}

export async function cancelReminderHere(id) { await N?.cancelScheduledNotificationAsync?.(id); }
