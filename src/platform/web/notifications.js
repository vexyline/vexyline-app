/**
 * WEB stand-in for expo-notifications (round 65): the browser's Notification API while a Vexyline tab
 * is open (in the background or another tab). Push to a CLOSED browser is not offered
 * (capabilities `pushNotifications` is false on the web), so there is no push token.
 */
import { t as tx } from '../../i18n';
const responseListeners = new Set();
const shown = new Map();   // identifier → Notification (the newest per room replaces the last)
let last = null;
const has = () => typeof Notification !== 'undefined';

const perm = () => {
  const p = has() ? Notification.permission : 'denied';
  return { granted: p === 'granted', status: p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'undetermined', canAskAgain: p === 'default' };
};

export async function getPermissionsAsync() { return perm(); }
export async function requestPermissionsAsync() { if (has() && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* old browsers */ } } return perm(); }
export function setNotificationHandler() {}
export async function setNotificationChannelAsync() { return null; }

/** Shows it now (a delayed trigger waits in this tab). → its identifier. */
export async function scheduleNotificationAsync({ identifier, content = {}, trigger } = {}) {
  if (!has() || Notification.permission !== 'granted') throw new Error(tx('errors.notificationsBlocked', 'Notifications are not allowed in this browser.'));
  const id = identifier || `n-${Date.now()}`;
  const show = () => {
    shown.get(id)?.close();
    const n = new Notification(content.title || 'Vexyline', { body: content.body || '', tag: id, data: content.data || {}, icon: '/favicon.ico' });
    n.onclick = () => {
      try { window.focus(); } catch { /* fine */ }
      const response = { notification: { request: { identifier: id, content } }, actionIdentifier: 'expo.modules.notifications.actions.DEFAULT' };
      last = response;
      responseListeners.forEach(f => { try { f(response); } catch { /* its own */ } });
      n.close();
    };
    shown.set(id, n);
  };
  const secs = trigger?.seconds ?? (trigger?.date ? (new Date(trigger.date).getTime() - Date.now()) / 1000 : 0);
  if (secs > 0) setTimeout(show, secs * 1000); else show();
  return id;
}
export async function dismissNotificationAsync(id) { shown.get(id)?.close(); shown.delete(id); }
export async function cancelScheduledNotificationAsync(id) { return dismissNotificationAsync(id); }
export function addNotificationResponseReceivedListener(f) { responseListeners.add(f); return { remove: () => responseListeners.delete(f) }; }
export function addNotificationReceivedListener() { return { remove() {} }; }
export function addPushTokenListener() { return { remove() {} }; }
export async function getLastNotificationResponseAsync() { return last; }
export async function getExpoPushTokenAsync() { throw new Error(tx('errors.noBrowserPush', 'Push to a closed browser is not available.')); }
export async function getDevicePushTokenAsync() { throw new Error(tx('errors.noBrowserPush', 'Push to a closed browser is not available.')); }
export const AndroidImportance = { MAX: 5, HIGH: 4, DEFAULT: 3 };
export const AndroidNotificationVisibility = { PUBLIC: 1 };
export const AndroidAudioUsage = { NOTIFICATION_RINGTONE: 6 };
export const AndroidAudioContentType = { SONIFICATION: 4 };
export default { getPermissionsAsync, requestPermissionsAsync, setNotificationHandler, setNotificationChannelAsync, scheduleNotificationAsync, dismissNotificationAsync, cancelScheduledNotificationAsync, addNotificationResponseReceivedListener, addNotificationReceivedListener, addPushTokenListener, getLastNotificationResponseAsync, getExpoPushTokenAsync, getDevicePushTokenAsync, AndroidImportance, AndroidNotificationVisibility, AndroidAudioUsage, AndroidAudioContentType };
