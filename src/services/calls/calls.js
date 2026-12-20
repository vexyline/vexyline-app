/**
 * Calls in rooms (rounds 45–46) — join, leave, microphone / camera / screen,
 * ringing people, an assistant's ring, and starting a call with a person
 * (their last 1:1 room, or a new one). The host keeps who is in each call;
 * callStore keeps what this phone heard; mediaEngine carries the sound and
 * pictures; vexy-call keeps it going in the background (an ongoing
 * notification with Mute / Leave).
 */
import { AppState } from 'react-native';
import { syncedRoom, inviteToRoom, enableSync } from '../server/roomSync';
import { linkedInstance, onServerEvent, connectionOf, onStatusChange, statusOf } from '../server/instances';
import { setRoomCall, roomCall, peopleIn, currentCall as current0, setCurrentCall, activeCalls } from './callStore';
import { startMedia, stopMedia, setMic, setCam, setScreen, mediaAvailable, callMedia } from './mediaEngine';
import { startCallService, updateCallService, stopCallService, onCallAction, callServiceRunning, takeDeclines } from '../../../modules/vexy-call';
import { addRoom } from '../../store/slices/roomsSlice';
import { buildDirectRoom } from '../../features/rooms/directRoom';
import { t as tx } from '../../i18n';
import { lastRoomWith } from './callRooms';
import { stopRinging } from './ringtone';
import { playCallSound, preloadCallSounds } from './callSounds';

export { lastRoomWith };

/** The call this phone is in (one at a time): { localRoomId, title, iceServers } — kept in callStore. */
let current = current0();
export const currentCall = () => current;
const currentChanged = () => setCurrentCall(current);
/** Rooms this phone is joining right now (its own call.updated may come first). */
const joining = new Set();

// A call notification left by an earlier run of the app (it was closed, the
// phone restarted): this run has no call — the notification goes (round 47 K2).
if (!current && callServiceRunning()) stopCallService();

/**
 * The host lists THIS device in a room's call, but this run of the app is not
 * in it (the app was closed or the phone restarted, round 47 K1): no sound,
 * no working buttons — leave it; joining again starts it properly.
 */
export function checkStale(localRoomId, call) {
  const x = syncedRoom(localRoomId);
  if (!x || !call || joining.has(localRoomId) || current?.localRoomId === localRoomId) return false;
  const me = linkedInstance(x.instanceId);
  if (!peopleIn(call).some(p => p.account === me?.accountId && p.device === me?.deviceId)) return false;
  x.conn.request('call.leave', { room: x.roomId }).catch(() => {});
  return true;
}

const need = (localRoomId) => {
  const x = syncedRoom(localRoomId);
  if (!x) throw new Error(tx('call.needsHost', 'Calls go through a host — sync this room with one first'));
  return x;
};

const send = (localRoomId) => (to, toDevice, data) => {
  const x = syncedRoom(localRoomId);
  x?.conn.request('call.signal', { room: x.roomId, to, toDevice, data }).catch(() => {});
};
const report = (localRoomId) => (patch) => {
  const x = syncedRoom(localRoomId);
  x?.conn.request('call.state', { room: x.roomId, ...patch }).catch(() => {});
};

// ── the ongoing notification (round 46 K2) ──────────────────────────────
function serviceInfo() {
  const call = current && roomCall(current.localRoomId);
  const n = peopleIn(call).length;
  const m = callMedia();
  return {
    title: current?.title || tx('call.title', 'Call'),
    text: m.screen ? tx('call.sharingScreen', 'Sharing your screen · {{n}} in the call', { n })
      : tx('call.inCall', '{{n}} in the call', { n }),
    muted: !m.mic, camera: !!m.cam,
    labels: { mute: tx('call.mute', 'Mute'), unmute: tx('call.unmute', 'Unmute'), leave: tx('call.leave', 'Leave the call') },
  };
}
const refreshService = () => { if (current) updateCallService(serviceInfo()); };
let actionsBound = false;
function bindActions() {
  if (actionsBound) return;
  actionsBound = true;
  onCallAction(({ action, room }) => {
    // Decline on an incoming call's notification (round 50).
    if (action === 'decline' && room) {
      // eslint-disable-next-line global-require
      require('../server/roomSync').declineFromNotification(room);
      return;
    }
    if (!current) return;
    if (action === 'mute') setCallState(current.localRoomId, { mic: !callMedia().mic }).catch(() => {});
    if (action === 'leave') leaveCall(current.localRoomId).catch(() => {});
  });
}

/**
 * A host that went away (round 49): its calls are not shown as going on any
 * more — the call badge, the green phone, "Join again". If THIS phone was in
 * one, it keeps its media for a while (the host keeps it too, 45 s) and is
 * back in it on reconnecting; after that it has left.
 */
const downSince = new Map();
onStatusChange(() => {
  for (const [localRoomId] of activeCalls()) {
    const x = syncedRoom(localRoomId);
    if (!x) continue;
    const st = statusOf(x.instanceId)?.status;
    const down = ['offline', 'stopped', 'signedOut'].includes(st);
    if (!down) { downSince.delete(x.instanceId); continue; }
    if (!downSince.has(x.instanceId)) downSince.set(x.instanceId, Date.now());
    if (current?.localRoomId === localRoomId) {
      setTimeout(() => {
        if (current?.localRoomId === localRoomId && ['offline', 'stopped', 'signedOut'].includes(statusOf(x.instanceId)?.status)) {
          stopMedia(); stopCallService(); current = null; currentChanged(); setRoomCall(localRoomId, null);
        }
      }, 45000);
    } else setRoomCall(localRoomId, null);
  }
});

// On every connection to a host: back in the call this run is in (after a
// drop), and out of calls it is listed in but does not run (round 47 K1).
onServerEvent((instanceId, e) => {
  if (e?.t !== 'hello') return;
  if (current) {
    const x = syncedRoom(current.localRoomId);
    if (x?.instanceId === instanceId) x.conn.request('call.join', { room: x.roomId, ring: false }).catch(() => {});
  }
  const conn = connectionOf(instanceId);
  // Calls this phone shows for rooms on that host: as they are now.
  for (const [localRoomId] of activeCalls()) {
    const x = syncedRoom(localRoomId);
    if (x?.instanceId === instanceId) conn?.request('call.get', { room: x.roomId }).then(r => setRoomCall(localRoomId, r?.call || null)).catch(() => {});
  }
  // Someone rang you before you were here (round 49): the incoming call opens now.
  conn?.request('call.rungMe', {}).then((r) => {
    for (const roomId of r?.rooms || []) {
      // eslint-disable-next-line global-require
      require('../server/roomSync').openIncomingFor(instanceId, roomId);
    }
  }).catch(() => {});
  conn?.request('call.mine', {}).then((r) => {
    for (const roomId of r?.rooms || []) {
      const x = current && syncedRoom(current.localRoomId);
      if (x?.instanceId === instanceId && x.roomId === roomId) continue;
      conn.request('call.leave', { room: roomId }).catch(() => {});
    }
  }).catch(() => {});
});

/** Join (or start) the room's call. Microphone and camera start OFF. */
export async function joinCall(localRoomId, { title = null } = {}) {
  const x = need(localRoomId);
  if (current && current.localRoomId !== localRoomId) await leaveCall(current.localRoomId).catch(() => {});
  stopRinging();
  joining.add(localRoomId);
  let r;
  try { r = await x.conn.request('call.join', { room: x.roomId }); } finally { setTimeout(() => joining.delete(localRoomId), 3000); }
  const call = r?.call || null;
  // Round 137: you're in — a soft chime (and the other sounds ready).
  preloadCallSounds();
  playCallSound('join');
  current = { localRoomId, title: title || current?.title || null, iceServers: r?.iceServers || [] };
  setRoomCall(localRoomId, call);
  currentChanged();
  bindActions();
  const me = linkedInstance(x.instanceId);
  const mine = peopleIn(call).find(p => p.account === me?.accountId && p.device === me?.deviceId);
  if (mediaAvailable()) {
    await startMedia({
      roomId: localRoomId, me: me?.accountId, meDevice: me?.deviceId, joinedAt: mine?.joinedAt || new Date().toISOString(),
      iceServers: current.iceServers, call, send: send(localRoomId), report: report(localRoomId),
    });
  }
  // Keeps going with the app in the background or the screen locked.
  if (AppState.currentState === 'active') startCallService(serviceInfo());
  return call;
}

export async function leaveCall(localRoomId) {
  const x = syncedRoom(localRoomId);
  if (current?.localRoomId === localRoomId) {
    playCallSound('leave');
    stopMedia();
    stopCallService();
    current = null;
    currentChanged();
    hideCallPill();
  }
  // Round 80: this device is out at once here (left from the notification, the count stayed until
  // the host's next word) — and the host is told, again on reconnecting if the app was asleep.
  if (x) {
    const me = linkedInstance(x.instanceId);
    const call = roomCall(localRoomId);
    if (call && me) {
      const people = peopleIn(call).filter(p => !(p.account === me.accountId && (!p.device || p.device === me.deviceId)));
      setRoomCall(localRoomId, people.length ? { ...call, people } : null);
    }
    try { await x.conn.request('call.leave', { room: x.roomId }); }
    catch (e) {
      const off = onStatusChange(() => {
        if (statusOf(x.instanceId)?.status !== 'online') return;
        off?.();
        connectionOf(x.instanceId)?.request('call.leave', { room: x.roomId }).catch(() => {});
      });
      throw e;
    }
  }
}

/** { mic?, cam?, screen? } — the device first, then the host (others see it). */
export async function setCallState(localRoomId, patch) {
  const x = need(localRoomId);
  const out = { ...patch };
  if (mediaAvailable() && current?.localRoomId === localRoomId) {
    if ('mic' in patch) {
      const was = !!callMedia().mic;
      if (!(await setMic(patch.mic))) out.mic = false;
      // Round 137: your microphone off / on, heard (not when nothing changed).
      if (!!out.mic !== was) playCallSound(out.mic ? 'unmute' : 'mute');
    }
    // Round 139: the camera and the screen are independent — both can be on (each its own video slot).
    if ('cam' in patch) { const ok = await setCam(patch.cam, patch.deviceId || null); if (!ok && patch.cam) out.cam = false; }
    if ('screen' in patch) { const ok = await setScreen(patch.screen); if (!ok && patch.screen) out.screen = false; }
  }
  delete out.deviceId;
  await x.conn.request('call.state', { room: x.roomId, ...out });
  refreshService();
  return out;
}

// ── the call, minimized (round 48): a pill to come back to it ───────────
let pillId = null;
export function showCallPill() {
  if (!current) return;
  // eslint-disable-next-line global-require
  const { notify, dismiss } = require('../../ui/notifyStore');
  if (pillId) dismiss(pillId);
  // eslint-disable-next-line global-require
  const { navRef } = require('../../navigation/navRef');
  const roomId = current.localRoomId;
  pillId = notify({
    kind: 'info', icon: 'phone-call', sticky: true,
    text: tx('call.pill', 'In a call · {{room}}', { room: current.title || tx('call.title', 'Call') }),
    actions: [
      { label: tx('call.backToCall', 'Back to the call'), run: () => { pillId = null; if (navRef.isReady()) navRef.navigate('Call', { roomId }); } },
      { label: tx('call.leave', 'Leave the call'), run: () => { pillId = null; leaveCall(roomId).catch(() => {}); } },
    ],
  });
}
export function hideCallPill() {
  if (!pillId) return;
  // eslint-disable-next-line global-require
  require('../../ui/notifyStore').dismiss(pillId);
  pillId = null;
}

/**
 * A line written in the call's chat (round 48): into the room like any message
 * of yours (synced rooms send it to their host).
 */
export function sendRoomText(localRoomId, text, { userId = null, displayName = null } = {}) {
  // eslint-disable-next-line global-require
  const { messageStore } = require('../../db/store');
  // eslint-disable-next-line global-require
  const { generateLocalId } = require('../../utils/guestId');
  const id = generateLocalId();
  messageStore.add(localRoomId, { id, clientMessageId: id, userId, displayName, originalText: String(text).slice(0, 4000), role: 'user', isOwn: true, createdAt: new Date().toISOString() });
}

/** Mute someone in the call, or take them out of it (who may: MUTE_OTHERS / the room's owner). */
export async function moderate(localRoomId, accountId, action) {
  const x = need(localRoomId);
  await x.conn.request('call.moderate', { room: x.roomId, account: accountId, action });
}

/** Someone allowed to muted you, or took you out of the call. */
export function onModerated(localRoomId, action) {
  if (current?.localRoomId !== localRoomId) return;
  // eslint-disable-next-line global-require
  const { notify } = require('../../ui/notifyStore');
  if (action === 'mute') {
    setMic(false);
    refreshService();
    notify({ kind: 'info', icon: 'mic-off', text: tx('call.mutedByOther', 'You were muted') });
  } else if (action === 'remove') {
    stopMedia(); stopCallService();
    current = null; currentChanged();
    notify({ kind: 'info', icon: 'phone-off', text: tx('call.removed', 'You were taken out of the call') });
  }
}

/** Ring people into the call you are in (a server: needs "Ring other members"). */
export async function inviteToCall(localRoomId, accountIds) {
  const x = need(localRoomId);
  const r = await x.conn.request('call.invite', { room: x.roomId, accounts: accountIds });
  if (r?.call) setRoomCall(localRoomId, r.call);
  return r?.rung || [];
}

/** Being rung (a person) or an assistant's ring: say no. */
export async function declineRing(localRoomId) {
  stopRinging(localRoomId);
  const x = syncedRoom(localRoomId);
  if (x) await x.conn.request('call.decline', { room: x.roomId }).catch(() => {});
  const c = roomCall(localRoomId);
  if (c && !(c.people || []).length && !(c.ringing || []).length) setRoomCall(localRoomId, null);
}

/**
 * Call a person (their profile's phone button): their last 1:1 room, or a new
 * room synced with the host you share and them invited → its local id.
 */
export async function roomForCall(person, { rooms, dispatch }) {
  if (!person?.accountId || !person.instanceId) throw new Error(tx('call.noAccount', 'They have no account on a host you share'));
  const had = lastRoomWith(rooms, person.accountId, person.instanceId);
  if (had) return had.id;
  const room = { ...buildDirectRoom({ id: person.accountId, name: person.name || person.handle || 'Call', type: 'contact' }), draft: false, guestIds: [person.accountId] };
  dispatch(addRoom(room));
  await enableSync(room.id, person.instanceId);
  await inviteToRoom(room.id, person.accountId);
  return room.id;
}

// Round 50: an incoming call's Decline is heard from the start (not only once in a call),
// and the declines pressed while the app was closed are sent once it runs.
bindActions();
setTimeout(() => {
  for (const hostRoomId of takeDeclines()) {
    // eslint-disable-next-line global-require
    require('../server/roomSync').declineFromNotification(hostRoomId);
  }
}, 1500);
