/**
 * PHONE NOTIFICATIONS for messages from PEOPLE (round 36 S8): someone wrote in
 * a server room or a shared room while you were elsewhere — a notification
 * (one per room, the newest replaces the last). Tapping it opens the room.
 *
 * Not for: your own messages, the room you are looking at (app in front),
 * history arriving on reconnect (only messages from the last 2 minutes),
 * muted people / rooms / servers, blocked people (features/people/peoplePrefs).
 *
 * While the app is closed, the HOST pushes instead (round 37 — hostNotify.js:
 * the push token, and these same mutes mirrored to the host).
 */
import { AppState, Platform } from 'react-native';
import { isMuted, isBlocked, personKey } from '../../features/people/peoplePrefs';
import { namesHandle } from '../../features/people/handles';
import { t as tx } from '../../i18n';
import { hostPushReady } from './hostNotify';

let N = null;
try { N = require('expo-notifications'); } catch { N = null; }   // eslint-disable-line global-require

let storeRef = null;
let openRoom = null;
let asked = false;
const RECENT_MS = 2 * 60 * 1000;

export function configureMessageAlerts(store, { onOpenRoom } = {}) {
  storeRef = store;
  openRoom = onOpenRoom || null;
  if (!N) return;
  try {
    N.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === 'android') N.setNotificationChannelAsync?.('messages', { name: tx('notify.channel.messages', 'Messages'), importance: N.AndroidImportance?.HIGH ?? 4 }).catch(() => {});
    // Incoming calls (round 47 K5): their own ringtone, full priority, on the lock screen.
    if (Platform.OS === 'android') {
      N.setNotificationChannelAsync?.('calls', {
        name: tx('notify.channel.calls', 'Calls'), importance: N.AndroidImportance?.MAX ?? 5, sound: 'call_ring.mp3',
        vibrationPattern: [0, 600, 400, 600, 400, 600], lockscreenVisibility: N.AndroidNotificationVisibility?.PUBLIC ?? 1,
        audioAttributes: { usage: N.AndroidAudioUsage?.NOTIFICATION_RINGTONE ?? 6, contentType: N.AndroidAudioContentType?.SONIFICATION ?? 4 },
      }).catch(() => {});
    }
    N.addNotificationResponseReceivedListener?.((r) => {
      const roomId = r?.notification?.request?.content?.data?.roomId;
      if (roomId) openRoom?.(roomId);
    });
  } catch { /* an old build without the module's native side */ }
}

/** Should this message ring? (pure — the tests check it) */
export function shouldAlert({ room, message, instanceId, activeRoomId, appActive, myHandle = null, now = Date.now() }) {
  if (!room || !message || message.isOwn) return false;
  // An assistant on this phone answers while you look; one answering on your HOST may finish while you are away.
  if (message.role === 'assistant' && !message.userId && message.answeredOn !== 'host') return false;
  const at = Date.parse(message.createdAt || '') || now;
  if (now - at > RECENT_MS) return false;
  if (appActive && activeRoomId === room.id) return false;
  if (message.userId && isBlocked(instanceId, message.userId)) return false;
  if (message.userId && isMuted(personKey(instanceId, message.userId), now)) return false;
  if (isMuted(`room:${room.id}`, now)) return false;
  if (room.serverId && isMuted(`server:${room.serverId}`, now)) return false;
  // Only when mentioned (round 37 N2): @you or @everyone.
  if (room.serverId && isMuted(`mentions:${room.serverId}`, now)) {
    const text = String(message.originalText || message.text || '').toLowerCase();
    if (!(myHandle && namesHandle(text, myHandle)) && !namesHandle(text, 'everyone')) return false;
  }
  return true;
}

export async function alertMessage({ room, message, instanceId }) {
  if (!N || !storeRef) return;
  const st = storeRef.getState();
  const myHandle = (st.instances?.list || []).find(x => x.id === instanceId)?.handle || null;
  const ok = shouldAlert({ room, message, instanceId, myHandle, activeRoomId: st.rooms?.activeRoom?.id || null, appActive: AppState.currentState === 'active' });
  if (!ok) return;
  // Behind, with a host that pushes to this phone: the host's notification comes — not a second one (round 44 N1).
  if (AppState.currentState !== 'active' && hostPushReady(instanceId)) return;
  try {
    const perm = await N.getPermissionsAsync();
    if (!perm.granted) {
      if (asked || perm.canAskAgain === false) return;
      asked = true;
      if (!(await N.requestPermissionsAsync()).granted) return;
    }
    const server = room.serverId ? (st.contacts?.servers || []).find(x => x.id === room.serverId) : null;
    const who = message.displayName || tx('notify.someone', 'Someone');
    const where = server ? `${server.name} · #${room.title || ''}` : (room.title || '');
    const text = isMuted(`preview:${instanceId}`) ? tx('notify.newMessage', 'New message') : (String(message.originalText || message.text || '').replace(/\s+/g, ' ').trim()
      || ((message.attachments || []).length ? tx('notify.sentFile', 'sent a file') : ''));
    await N.scheduleNotificationAsync({
      identifier: `room:${room.id}`,
      content: { title: where ? `${who} — ${where}` : who, body: text.slice(0, 200), data: { roomId: room.id } },
      trigger: Platform.OS === 'android' ? { channelId: 'messages' } : null,
    });
  } catch { /* notifications are a courtesy */ }
}
