/**
 * NOTIFICATIONS THROUGH YOUR HOSTS (round 37 N1–N3).
 *
 * - Every linked host gets this phone's PUSH TOKEN (push.register) when it
 *   connects, so it can reach the phone while the app is closed — new
 *   messages, an assistant's reply, an assistant's notify, a finished job.
 * - What you muted, whom you blocked, "only when mentioned" and "no message
 *   text" are MIRRORED to each host (notify.set) — it never pushes those.
 *   `hostPrefsFor` is the pure mapping (tested).
 * - `notify.show` from a host (an assistant's notify, a job done) while the app
 *   is connected → a local notification.
 * - Tapping any notification opens its room (local id, or the host's room id).
 */
import { can } from '../../platform/capabilities';
import { Platform, AppState } from 'react-native';
import { onServerEvent, connectionOf, statusOf } from '../server/instances';
import { setHostLimits, setHostSealing } from '../server/hostRuns';
import { onPeoplePrefs, peoplePrefsState, FOREVER } from '../../features/people/peoplePrefs';
import { notify as notifyInApp } from '../../ui/notifyStore';
import { t as tx } from '../../i18n';
import { showIncomingCall } from '../../../modules/vexy-call';
import { refreshApprovals, decideApproval } from '../../features/approvals/approvals';

let N = null;
try { N = require('expo-notifications'); } catch { N = null; }   // eslint-disable-line global-require

let storeRef = null;
let tokenP = null;
let syncTimer = null;
// Why there is no token, when there is none (round 44 N1): 'no-module' | 'denied' | an error text.
let tokenProblem = null;
const registered = new Set();   // hosts that have this phone's token

/** This phone's Expo push token (null when there is none: no permission, an old build, a simulator). */
export function pushToken({ again = false } = {}) {
  if (!N) { tokenProblem = 'no-module'; return Promise.resolve(null); }
  // The web has no push to a closed browser (round 65): no token, and no permission prompt for one.
  if (!can('pushNotifications')) { tokenProblem = 'no-module'; return Promise.resolve(null); }
  if (again) tokenP = null;
  if (!tokenP) {
    tokenP = (async () => {
      try {
        const perm = await N.getPermissionsAsync();
        if (!perm.granted) {
          if (perm.canAskAgain === false) { tokenProblem = 'denied'; return null; }
          if (!(await N.requestPermissionsAsync()).granted) { tokenProblem = 'denied'; return null; }
        }
        let projectId = null;
        try { const C = require('expo-constants').default; projectId = C?.expoConfig?.extra?.eas?.projectId || C?.easConfig?.projectId || null; } catch { projectId = null; }   // eslint-disable-line global-require
        const r = await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
        tokenProblem = r?.data ? null : 'empty';
        return r?.data || null;
      } catch (e) {
        // On Android this is almost always a build without Firebase (google-services.json).
        tokenProblem = String(e?.message || e || 'failed');
        tokenP = null;   // try again next time
        return null;
      }
    })();
  }
  return tokenP;
}

/** Did this host get our token (so it pushes while the app is closed)? */
export const hostPushReady = (instanceId) => registered.has(instanceId);

/**
 * Everything about notifications while the app is closed (round 44 N1), for
 * Settings → Notifications: permission, token (or why not), and per host what
 * it knows (its last refusal from the push service). → { permission, token, problem, hosts: [{ id, name, ok, error, checkedAt }] }
 */
/** A promise, or `fallback` after `ms` (round 50: the Notifications page waited forever on one that never settled). */
export function within(p, ms, fallback) {
  let timer;
  return Promise.race([
    Promise.resolve(p).finally(() => clearTimeout(timer)),
    new Promise((resolve) => { timer = setTimeout(() => resolve(typeof fallback === 'function' ? fallback() : fallback), ms); }),
  ]);
}

export async function pushDiagnostics() {
  let permission = 'unknown';
  try { permission = N ? ((await within(N.getPermissionsAsync(), 4000, { granted: false, timedOut: true })).granted ? 'granted' : 'denied') : 'no-module'; } catch { permission = 'unknown'; }
  // Getting a push address asks Google (Firebase) and Expo: it can hang with a wrong Firebase set-up.
  const token = await within(pushToken({ again: !tokenP }), 12000, () => { tokenProblem = tokenProblem || 'TokenTimeout'; return null; });
  // Every host at once, each with its own limit (a host that does not answer waited for ever).
  const hosts = await Promise.all((storeRef?.getState().instances?.list || []).map(async (h) => {
    const c = connectionOf(h.id);
    if (!c || statusOf(h.id)?.status !== 'online') return { id: h.id, name: h.name, ok: false, error: 'offline' };
    try {
      if (token) await within(c.request('push.register', { token, kind: 'expo' }), 6000, null);
      const st = await within(c.request('push.status', {}), 6000, { timedOut: true });
      if (st?.timedOut) return { id: h.id, name: h.name, ok: false, error: 'HostTimeout' };
      return { id: h.id, name: h.name, ok: !!st?.token && !st?.error && st?.push !== false, error: st?.push === false ? 'PushOff' : (st?.error || (st?.token ? null : 'NoToken')), checkedAt: st?.checkedAt || null };
    } catch (e) { return { id: h.id, name: h.name, ok: false, error: e?.message || 'failed' }; }
  }));
  return { permission, token: !!token, problem: token ? null : tokenProblem, hosts };
}

/** A test notification from a host to this phone, and what its push service said. */
export async function testPush(instanceId, { title, body } = {}) {
  const c = connectionOf(instanceId);
  if (!c) throw new Error(tx('errors.hostOffline', 'This host is not connected right now.'));
  const token = await pushToken();
  if (token) await c.request('push.register', { token, kind: 'expo' });
  return c.request('push.test', { title, body });
}

/** What a push problem means, in words (round 44 N1). Pure — tested. */
export function pushProblemText(code) {
  const c = String(code || '');
  if (!c) return null;
  if (c === 'denied') return tx('notify.diag.denied', 'Notifications are off for Vexyline — turn them on in Android settings → Apps → Vexyline → Notifications.');
  if (c === 'no-module') return tx('notify.diag.noModule', 'This build has no notifications module — install a newer build.');
  if (c === 'offline') return tx('notify.diag.offline', 'Not connected to this host right now.');
  if (c === 'PushOff') return tx('notify.diag.pushOff', 'This host sends no notifications (it runs with --push off).');
  if (c === 'TokenTimeout') return tx('notify.diag.tokenTimeout', 'Asking Google for this phone\'s push address got no answer. Check that google-services.json in the build is from the Firebase project with package com.vexyline.app, then reinstall the app.');
  if (c === 'HostTimeout') return tx('notify.diag.hostTimeout', 'The host did not answer in time.');
  if (/projectId/i.test(c)) return tx('notify.diag.projectId', 'The build has no Expo project id (extra.eas.projectId) — build it with EAS.');
  if (c === 'NoToken') return tx('notify.diag.noToken', 'The host has no push address for this phone yet.');
  if (/InvalidCredentials|MismatchSenderId/i.test(c)) return tx('notify.diag.credentials2', 'The phone and host are fine — Expo has no Firebase key for this app. In Firebase console → Project settings → Service accounts → Generate new private key (a .json). Then expo.dev → your project → Credentials → Android → FCM V1 service account key → upload it (or run: eas credentials). No new build is needed; send a test again.');
  if (/DeviceNotRegistered/i.test(c)) return tx('notify.diag.notRegistered', 'This phone\'s push address is no longer valid — open the app once more and try again.');
  if (/MessageRateExceeded|TooManyRequests/i.test(c)) return tx('notify.diag.rate', 'Too many notifications at once — try again in a minute.');
  if (/FirebaseApp|google-services|FCM|fcm/i.test(c)) return tx('notify.diag.firebase', 'This build has no Firebase set up (google-services.json), so Android cannot give it a push address. See docs: Notifications while the app is closed.');
  return c;
}

/**
 * What a host should know of your notification choices → { hostKey: untilIso | null }.
 * state: peoplePrefs state; rooms: local rooms; servers: contacts.servers.
 */
export function hostPrefsFor(instanceId, state, rooms = [], servers = [], now = Date.now()) {
  const out = {};
  const until = (u) => (u === FOREVER ? null : new Date(u).toISOString());
  for (const [key, u] of Object.entries(state?.mutes || {})) {
    if (u !== FOREVER && !(u > now)) continue;
    const [kind, ...rest] = key.split(':');
    if (kind === 'person') {
      const [inst, acct] = [rest[0], rest.slice(1).join(':')];
      if (inst === instanceId && acct) out[`person:${acct}`] = until(u);
    } else if (kind === 'room') {
      const r = rooms.find(x => x.id === rest.join(':'));
      if (r?.sync?.instanceId === instanceId && r.sync.roomId) out[`room:${r.sync.roomId}`] = until(u);
    } else if (kind === 'server' || kind === 'mentions') {
      const s = servers.find(x => x.id === rest.join(':'));
      if (s?.instanceId === instanceId) out[`${kind}:${s.id}`] = until(u);
    } else if (kind === 'preview' && rest.join(':') === instanceId) {
      out['preview:off'] = null;
    }
  }
  for (const b of Object.values(state?.blocked || {})) {
    if (b?.instanceId === instanceId && b.accountId) out[`block:${b.accountId}`] = null;
  }
  return out;
}

async function syncPrefs(instanceId) {
  const c = connectionOf(instanceId);
  if (!c || !storeRef) return;
  const st = storeRef.getState();
  const want = hostPrefsFor(instanceId, peoplePrefsState(), st.rooms?.rooms || [], st.contacts?.servers || []);
  let have = [];
  try { have = (await c.request('notify.list', {}))?.prefs || []; } catch { return; }   // an older host
  const now = new Map(have.map(p => [p.key, p.until || null]));
  for (const [key, until] of Object.entries(want)) {
    if (now.get(key) === until && now.has(key)) continue;
    c.request('notify.set', { key, on: true, ...(until ? { until } : {}) }).catch(() => {});
  }
  for (const key of now.keys()) if (!(key in want)) c.request('notify.set', { key, on: false }).catch(() => {});
}

/** Every linked host. */
function allHosts() { return (storeRef?.getState().instances?.list || []).map(h => h.id); }

function allInstances() {
  const st = storeRef?.getState();
  const ids = new Set();
  for (const r of st?.rooms?.rooms || []) if (r.sync?.instanceId) ids.add(r.sync.instanceId);
  for (const s of st?.contacts?.servers || []) if (s.instanceId) ids.add(s.instanceId);
  return [...ids];
}

/** The room a notification is about, here. */
export function localRoomFor(data, rooms = []) {
  if (!data) return null;
  if (data.roomId && rooms.some(r => r.id === data.roomId)) return data.roomId;
  if (data.room) return rooms.find(r => r.sync?.roomId === data.room)?.id || null;
  return null;
}

export function configureHostNotify(store, { onOpenRoom, onOpenJobs, onOpenApprovals } = {}) {
  storeRef = store;
  onServerEvent((instanceId, e) => {
    if (e?.t === 'hello') {
      setHostLimits(instanceId, e.d?.limits || null);
      setHostSealing(instanceId, e.d?.sealKey || null, e.d?.account?.id || null);
      pushToken().then((token) => { if (token) connectionOf(instanceId)?.request('push.register', { token, kind: 'expo' })
        // Counted as pushing only while its push service has not refused this phone.
        .then(() => connectionOf(instanceId)?.request('push.status', {}).catch(() => null))
        .then((st) => { if (!st?.error && st?.push !== false) registered.add(instanceId); else registered.delete(instanceId); }).catch(() => {}); });
      // Connected while in the background (a reconnect from a background task): say so.
      if (AppState.currentState !== 'active') connectionOf(instanceId)?.request('device.state', { foreground: false }).catch(() => {});
      setTimeout(() => syncPrefs(instanceId), 1500);
      setTimeout(() => refreshApprovals(), 2500);   // round 121: what waits for your OK on this host
      return;
    }
    // An @mentioned assistant answers from its owner's phone, which is offline (round 41 S1).
    if (e?.t === 'assistant.away') {
      const d = e.d || {};
      notifyInApp({ kind: 'info', icon: 'moon', text: tx('servers.assistantAway', '{{name}} answers from its owner\'s phone, which is offline now — it replies when they open Vexyline, or ask them to let it answer on the host', { name: d.name || tx('room.assistant', 'Assistant') }) });
      return;
    }
    // Round 121: an approval asked or answered anywhere — the list and the count follow.
    if (e?.t === 'approval.changed') { refreshApprovals(); return; }
    if (e?.t === 'notify.show' && e.d?.data?.kind === 'approval' && AppState.currentState === 'active') {
      const d = e.d || {};
      notifyInApp({ kind: 'info', icon: 'check-square', text: String(d.title || ''), detail: String(d.body || ''), ms: 9000,
        actions: [{ label: tx('approvals.open', 'Review'), run: () => onOpenApprovals?.() }] });
      return;
    }
    if (e?.t === 'notify.show' && N) {
      const d = e.d || {};
      if (d.data?.kind === 'message') return;   // room events alert by themselves
      // A call (round 50): in the app, its own incoming screen shows it — no notification on top.
      // Away from the app (still connected): the incoming call notification, ringing, Answer / Decline.
      if (String(d.data?.kind || '').startsWith('call')) {
        if (AppState.currentState === 'active' || d.data?.ringing === false || !d.data?.room) return;
        showIncomingCall({ room: d.data.room, caller: String(d.title || ''), text: String(d.body || ''), loud: true,
          labels: { answer: tx('call.pickUp', 'Pick up'), decline: tx('call.decline', 'Decline') } });
        return;
      }
      N.scheduleNotificationAsync({
        content: { title: String(d.title || ''), body: String(d.body || '').slice(0, 300), data: { ...(d.data || {}), instanceId },
          ...(d.data?.kind === 'approval' ? { categoryIdentifier: 'approval' } : {}) },
        trigger: Platform.OS === 'android' ? { channelId: 'messages' } : null,
      }).catch(() => {});
    }
  });
  onPeoplePrefs(() => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => allInstances().forEach(id => syncPrefs(id)), 1200);
  });
  // In front or behind (round 44 N1): every host hears it — behind, it PUSHES (a
  // socket can live on while the app sleeps, and then nothing showed).
  AppState.addEventListener('change', (st) => {
    if (st !== 'active' && st !== 'background') return;
    for (const id of allHosts()) connectionOf(id)?.request('device.state', { foreground: st === 'active' }).catch(() => {});
  });
  if (!N) return;
  const open = (r) => {
    const data = r?.notification?.request?.content?.data || {};
    if (data.kind === 'job' || data.kind === 'budget') { onOpenJobs?.(); return; }
    // Round 121: Approve / Reject right on the notification — or a tap: the Approvals screen.
    if (data.kind === 'approval') {
      const act = r?.actionIdentifier;
      if ((act === 'approve' || act === 'reject') && data.approval) {
        decideApproval({ id: data.approval, approve: act === 'approve', instanceId: data.instanceId || null })
          .then((a) => notifyInApp({ kind: 'ok', icon: act === 'approve' ? 'check' : 'x', text: act === 'approve' ? tx('approvals.doneApproved', 'Approved: {{title}}', { title: a?.title || '' }) : tx('approvals.doneRejected', 'Rejected: {{title}}', { title: a?.title || '' }) }))
          .catch(() => onOpenApprovals?.());
        N.dismissNotificationAsync?.(r?.notification?.request?.identifier).catch?.(() => {});
        return;
      }
      onOpenApprovals?.();
      return;
    }
    const id = localRoomFor(data, storeRef.getState().rooms?.rooms || []);
    // A call (round 45 V1/V2): straight to it — an assistant ringing answers there.
    if (id && String(data.kind || '').startsWith('call')) {
      // eslint-disable-next-line global-require
      const { navRef } = require('../../navigation/navRef');
      // Straight to the call screen (round 49) — the room is one swipe down from it.
      const go = (left) => { if (navRef.isReady()) navRef.navigate('Call', { roomId: id }); else if (left > 0) setTimeout(() => go(left - 1), 300); };
      go(20);
      return;
    }
    if (id && !data.roomId) onOpenRoom?.(id);   // messageAlerts opens those with a local roomId
  };
  try {
    // Round 121: the buttons of an approval's notification (the host sends it with categoryId "approval").
    N.setNotificationCategoryAsync?.('approval', [
      { identifier: 'approve', buttonTitle: tx('approvals.approve', 'Approve'), options: { opensAppToForeground: true } },
      { identifier: 'reject', buttonTitle: tx('approvals.reject', 'Reject'), options: { opensAppToForeground: true, isDestructive: true } },
    ])?.catch?.(() => {});
    N.addNotificationResponseReceivedListener?.(open);
    // A new push address (Firebase rotates them): every host gets it.
    N.addPushTokenListener?.(() => {
      pushToken({ again: true }).then((token) => { if (token) for (const id of allHosts()) connectionOf(id)?.request('push.register', { token, kind: 'expo' }).catch(() => {}); });
    });
    // Opened BY tapping a notification while the app was closed: the room, once it is loaded.
    N.getLastNotificationResponseAsync?.().then((r) => { if (r) setTimeout(() => open(r), 1200); }).catch(() => {});
  } catch { /* an old build */ }
}
