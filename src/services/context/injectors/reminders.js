import { t as tx } from '../../../i18n';
/**
 * Skill "reminders": schedule a phone notification (expo-notifications).
 * Only for assistants with the skill. If this build has no notifications
 * module, the tool says so instead of pretending.
 */
import { hasSkill } from '../../skills';

let Notifications = null;
try {
  // eslint-disable-next-line global-require, import/no-unresolved
  Notifications = require('expo-notifications');
} catch { Notifications = null; }

export async function scheduleReminder({ title, body, at }) {
  if (!Notifications?.scheduleNotificationAsync) return { error: 'Notifications are not available in this build of the app.' };
  const when = new Date(at);
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 5000) return { error: 'The time must be a valid moment in the future (ISO 8601, e.g. 2026-09-27T09:00:00).' };
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) {
    const asked = await Notifications.requestPermissionsAsync();
    if (!asked.granted) return { error: 'The user has not allowed notifications.' };
  }
  const id = await Notifications.scheduleNotificationAsync({
    content: { title: String(title).slice(0, 80), body: body ? String(body).slice(0, 240) : undefined },
    trigger: { type: 'date', date: when },
  });
  return { id, at: when.toISOString() };
}

export default {
  id: 'reminders',
  applies: (ctx) => hasSkill(ctx.assistant, 'reminders'),
  system: () => `Reminders: you can schedule a notification on the user's phone with set_reminder. Agree the time with the user first; the current time is ${new Date().toISOString()}.`,
  tools: () => [{
    name: 'set_reminder',
    brief: "Schedule a notification on the user's phone.",
    description: 'Schedule a phone notification at a given moment (ISO 8601 local time). Only after the user agreed to the time and text.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short title' },
        body: { type: 'string', description: 'Optional text' },
        at: { type: 'string', description: 'When, ISO 8601, e.g. 2026-09-27T09:00:00' },
      },
      required: ['title', 'at'],
    },
    activity: () => tx('steps.schedulingAReminder', 'Scheduling a reminder'),
    async run(args) {
      const r = await scheduleReminder(args);
      return r.error ? r.error : `Reminder set for ${new Date(r.at).toLocaleString()}.`;
    },
  }],
};
