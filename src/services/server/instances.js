/**
 * Linked Vexyline servers: linking (pairing link or password), tokens,
 * one live connection each, their status — and unlinking.
 *
 *   linkWithPairing(link, { deviceName, platform, handle?, displayName?, password? })
 *   linkWithPassword(url, handle, password, { deviceName, platform })
 *   registerAt(url, { handle, displayName, email, password })   a new account there (Vexyline Cloud)
 *   joinWithInvite(link, { handle?, displayName?, password?, deviceName, platform })
 *                                   an invite to a server (vexyline://invite?…): on a server
 *                                   already linked, joins; otherwise the invite makes the account
 *   unlink(id)                      signs this device out there, forgets it here
 *   connectionOf(id)                the ServerConnection (request / send / follow)
 *   useServerStatus(id)             'connecting' | 'online' | 'offline' | 'signedOut' …
 *   configureServers(store)         at start: connects every linked server once the store is loaded
 *
 * Tokens live ONLY in the keychain (`vexy_server_<instance id>`): access
 * token (1 h), its expiry, refresh token (rotated on every use). The slice
 * (store/slices/instancesSlice) has the rest.
 *
 * The fingerprint from the pairing link must match the server's: a link
 * that leads somewhere else is refused before any code is sent.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { File, Paths } from 'expo-file-system';
import * as api from './api';
import { thisDeviceName } from './deviceName';
import { ServerConnection, STATUS } from './connection';
import { ServerError } from './protocol';
import { t as tx } from '../../i18n';
import { parsePairLink, parseInviteLink, normalizeUrl } from './pairLink';
import { upsertInstance, removeInstance } from '../../store/slices/instancesSlice';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { removeServer, removeContact } from '../../store/slices/contactsSlice';
import { removeArtifacts } from '../../store/slices/notebookSlice';
import { removeConnection } from '../../store/slices/connectionsSlice';
import { deleteRoom, updateRoomMeta } from '../../store/slices/roomsSlice';
import { messageStore } from '../../db/store';

let storeRef = null;
const connections = new Map();     // instance id → ServerConnection
const statuses = new Map();        // instance id → { status, detail }
const lastDown = new Map();        // host id → when it was last seen away (round 50)
const listeners = new Set();
const refreshing = new Map();      // instance id → Promise (one refresh at a time)
const eventListeners = new Set();

const emit = () => listeners.forEach(l => { try { l(); } catch { /* */ } });

// ── tokens (keychain) ───────────────────────────────────────────────────
const tokenKey = (id) => `vexy_server_${String(id).replace(/[^\w.-]/g, '_')}`;
export async function saveTokens(id, s) {
  await SecureStore.setItemAsync(tokenKey(id), JSON.stringify({ access: s.accessToken, accessExpiresAt: s.accessExpiresAt, refresh: s.refreshToken }), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}
export async function loadTokens(id) {
  try { const t = await SecureStore.getItemAsync(tokenKey(id)); return t ? JSON.parse(t) : null; } catch { return null; }
}
async function deleteTokens(id) { try { await SecureStore.deleteItemAsync(tokenKey(id)); } catch { /* gone */ } }

/** The app's language: the server writes its emails in it. */
const appLocale = () => storeRef?.getState().ui?.appLanguage || 'en';

const instanceOf = (id) => storeRef?.getState().instances?.list?.find(x => x.id === id) || null;

/** A valid access token, refreshed when it ends within a minute. */
export async function accessToken(id, { now = Date.now(), apiImpl = api } = {}) {
  const t = await loadTokens(id);
  if (!t) throw new ServerError('unauthorized', tx('servers.err.notSignedIn', 'Not signed in to this server.'));
  if (t.access && Date.parse(t.accessExpiresAt) - now > 60000) return t.access;
  if (!refreshing.has(id)) {
    const inst = instanceOf(id);
    refreshing.set(id, (async () => {
      try {
        const r = await apiImpl.refresh(inst?.url, t.refresh);
        await saveTokens(id, r.session);
        return r.session.accessToken;
      } finally { refreshing.delete(id); }
    })());
  }
  return refreshing.get(id);
}

// ── linking ─────────────────────────────────────────────────────────────
// A host's sync settings kept across signing out (round 83): signing in again turns Library sync back
// on as it was — the entries signing out took off this device came back only once you found the switch.
const KEPT_SYNC = 'vx.hostSync.v1';
/** What a host's sync was when you signed out (cloudServices turns it back on). */
export async function keptSync() { try { return JSON.parse((await AsyncStorage.getItem(KEPT_SYNC)) || '{}') || {}; } catch { return {}; } }
async function keepSync(list) {
  const all = await keptSync();
  for (const i of list) if (i?.id && (i.notebookSync !== undefined || i.syncScope !== undefined)) all[i.id] = { notebookSync: !!i.notebookSync, ...(i.syncScope !== undefined ? { syncScope: i.syncScope } : {}) };
  try { await AsyncStorage.setItem(KEPT_SYNC, JSON.stringify(all)); } catch { /* best effort */ }
}

function remember(info, url, session) {
  const entry = {
    id: info.id, url, name: info.name, fingerprint: info.fingerprint, mode: info.mode, features: info.features || [], version: info.version || null,
    accountId: session.account.id, handle: session.account.handle, displayName: session.account.displayName,
    isOwner: !!session.account.isOwner, deviceId: session.device.id, linkedAt: new Date().toISOString(),
  };
  storeRef?.dispatch(upsertInstance(entry));
  return entry;
}

async function checkInstance(url, fingerprint, apiImpl) {
  const info = await apiImpl.instanceInfo(url);
  if (fingerprint && info.fingerprint !== fingerprint) {
    throw new ServerError('forbidden', tx('servers.err.fingerprint', 'This link leads to a different server than the one that made it. Nothing was sent.'));
  }
  if (info.protocol !== 1) throw new ServerError('unsupported', tx('servers.err.protocolUpdate', 'This server speaks protocol v{{v}}; update the app.', { v: info.protocol }));
  return info;
}

/**
 * This app install's id (kept in the keychain, made once): sent when linking,
 * so linking the same host again signs this phone's device back in instead of
 * adding another one (round 33 H1).
 */
const INSTALL_KEY = 'vexyline.install';
let installCache = null;
export async function installId() {
  if (installCache) return installCache;
  try {
    let v = await SecureStore.getItemAsync(INSTALL_KEY);
    if (!v) {
      v = `inst_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
      await SecureStore.setItemAsync(INSTALL_KEY, v);
    }
    installCache = v;
  } catch { installCache = installCache || `inst_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; }
  return installCache;
}

export async function linkWithPairing(linkText, { deviceName = thisDeviceName(), platform = '', handle, displayName, password, apiImpl = api } = {}) {
  const link = typeof linkText === 'string' ? parsePairLink(linkText) : linkText;
  if (!link?.code) throw new ServerError('invalid', tx('servers.err.notLink', 'That is not a pairing link. It starts with vexyline://pair'));
  const info = await checkInstance(link.url, link.fingerprint, apiImpl);
  const r = await apiImpl.pair(link.url, { code: link.code, handle, displayName, password, deviceName, platform, locale: appLocale(), installId: await installId() });
  await saveTokens(info.id, r.session);
  const entry = remember(info, link.url, r.session);
  connect(entry.id);
  return entry;
}

export async function linkWithPassword(urlText, handle, password, { deviceName = thisDeviceName(), platform = '', apiImpl = api } = {}) {
  const url = normalizeUrl(urlText);
  if (!url) throw new ServerError('invalid', tx('servers.err.notAddress', 'That is not a server address (for example 192.168.1.20:7480).'));
  const info = await checkInstance(url, null, apiImpl);
  const r = await apiImpl.signIn(url, { handle, password, deviceName, platform, installId: await installId() });
  await saveTokens(info.id, r.session);
  const entry = remember(info, url, r.session);
  connect(entry.id);
  return entry;
}

/**
 * SIGNED OUT, SIGN IN AGAIN (round 77): the same host, the same account — its rooms, Library and
 * settings here stay as they are (unlinking and linking again forgot them). Only the password.
 */
export async function signInAgain(id, password, { deviceName = thisDeviceName(), platform = '', apiImpl = api } = {}) {
  const inst = instanceOf(id);
  if (!inst) throw new ServerError('not_found', tx('servers.err.notSignedIn', 'Not signed in to this server.'));
  const r = await apiImpl.signIn(inst.url, { handle: inst.handle, password, deviceName, platform, installId: await installId() });
  if (r.session?.account?.id && inst.accountId && r.session.account.id !== inst.accountId) {
    throw new ServerError('forbidden', tx('servers.err.otherAccount', 'That is a different account. Unlink this host to use it.'));
  }
  await saveTokens(id, r.session);
  storeRef?.dispatch(upsertInstance({ ...inst, deviceId: r.session.device?.id || inst.deviceId, signedOut: false }));
  const c = connections.get(id);
  if (c) { c.stop?.(); connections.delete(id); }
  connect(id);
  return instanceOf(id);
}

/**
 * A NEW account on a host that takes them (Vexyline Cloud, round 64): handle, display name, email
 * (required by the Cloud — codes and password resets), password. Links the host like a sign-in.
 */
export async function registerAt(urlText, { handle, displayName, email, password, deviceName = thisDeviceName(), platform = '', apiImpl = api } = {}) {
  const url = normalizeUrl(urlText);
  if (!url) throw new ServerError('invalid', tx('servers.err.notAddress', 'That is not a server address (for example 192.168.1.20:7480).'));
  const info = await checkInstance(url, null, apiImpl);
  const r = await apiImpl.register(url, { handle, displayName, email, password, deviceName, platform, locale: appLocale(), installId: await installId() });
  await saveTokens(info.id, r.session);
  const entry = remember(info, url, r.session);
  connect(entry.id);
  return { entry, account: r.session.account, mail: r.mail !== false };
}

/** Is this server already linked here (by its instance id)? */
export const linkedInstance = (id) => instanceOf(id);

export async function joinWithInvite(linkText, { deviceName = thisDeviceName(), platform = '', handle, displayName, password, apiImpl = api } = {}) {
  const link = typeof linkText === 'string' ? parseInviteLink(linkText) : linkText;
  if (!link?.code) throw new ServerError('invalid', tx('servers.err.notInvite', 'That is not an invite link. It starts with vexyline://invite'));
  const info = await checkInstance(link.url, link.fingerprint, apiImpl);
  const known = instanceOf(info.id);
  if (known && await loadTokens(info.id)) {
    const r = await apiImpl.acceptInvite(known.url, { code: link.code }, await accessToken(info.id, { apiImpl }));
    connect(info.id);
    return { entry: known, serverId: r.serverId, joinedExisting: true };
  }
  const r = await apiImpl.acceptInvite(link.url, { code: link.code, handle, displayName, password, deviceName, platform, locale: appLocale(), installId: await installId() });
  await saveTokens(info.id, r.session);
  const entry = remember(info, link.url, r.session);
  connect(entry.id);
  return { entry, serverId: r.serverId, joinedExisting: false };
}

export async function unlink(id, { apiImpl = api, forget = true } = {}) {
  const inst = instanceOf(id);
  // Round 116 ("after signing out or clearing the session we also need to remove Library entries that
  // were not created on this device and got there from syncing"): signing out of ONE host (Settings →
  // Sign out of Vexyline Cloud, Servers → Unlink) clears what came from it — rooms with their messages,
  // Library entries, people — as Sign out everywhere did; what was made here stays.
  const gone = forget ? leftovers(storeRef?.getState(), [id]) : null;
  const t = await loadTokens(id);
  connections.get(id)?.stop();
  connections.delete(id);
  // Unlinking signs THIS device out (not just the session): no leftover
  // device on the host. Best effort — offline is fine; relinking from this
  // install reuses the device anyway (installId).
  if (inst && t?.access) {
    const gone = inst.deviceId && apiImpl.revokeDevice ? await apiImpl.revokeDevice(inst.url, t.access, inst.deviceId).then(() => true).catch(() => false) : false;
    if (!gone) await apiImpl.signOut(inst.url, t.access).catch(() => {});
  }
  await deleteTokens(id);
  try { const f = syncFile(id); if (f.exists) f.delete(); } catch { /* gone */ }
  statuses.delete(id);
  // Its servers (and their rooms) were only reachable through it.
  const st = storeRef?.getState();
  for (const sv of st?.contacts?.servers || []) if (sv.instanceId === id) storeRef.dispatch(removeServer(sv.id));
  for (const r of st?.rooms?.rooms || []) if (r.sync?.instanceId === id && r.sync.serverId) storeRef.dispatch(deleteRoom(r.id));
  if (gone) forgetFrom(gone);
  storeRef?.dispatch(removeInstance(id));
  emit();
  return gone;
}

/**
 * What came from a host, to remove once you signed out (round 82): its rooms (yours kept in sync
 * too), its Library entries and its servers', its people, and the Cloud's model connections. Pure —
 * tested. Signing in again brings them back from the host.
 */
export function leftovers(st, ids) {
  const of = new Set(ids);
  const servers = new Set((st?.contacts?.servers || []).filter(sv => of.has(sv.instanceId)).map(sv => sv.id));
  const fromHost = (st?.rooms?.rooms || []).filter(r => of.has(r.sync?.instanceId) || (r.serverId && servers.has(r.serverId)));
  return {
    // Round 115 — "if we try to sign out the device how we can delete all of the rooms on signed off
    // device (if they weren't created on this device and just got into the memory by signing in?)":
    // the rooms that CAME with the account (adopted when signing in, someone's room you were in, a
    // server's) go, with their messages; a room made on this device stays here, no longer synced.
    rooms: fromHost.filter(r => !madeHere(r)).map(r => r.id),
    keep: fromHost.filter(madeHere).map(r => r.id),
    entries: (st?.notebook?.artifacts || []).filter(a => of.has(a.syncedFrom) || (a.serverId && servers.has(a.serverId))).map(a => a.id),
    contacts: (st?.contacts?.contacts || []).filter(c => !c.isBuiltIn && c.type !== 'assistant' && of.has(c.instanceId)).map(c => c.id),
    connections: (st?.connections?.connections || []).filter(c => c.managed === 'cloud').map(c => c.id),
  };
}

/** A room made on this device (not brought by a sign-in): its id is this device's. Pure — tested. */
export const madeHere = (r) => !!r && !String(r.id || '').startsWith('sync_') && !r.guestOf && !r.serverId;

/** What came from these hosts leaves this device; rooms made here stay, unsynced. */
function forgetFrom(gone) {
  const d = storeRef?.dispatch;
  if (!d) return;
  for (const id of gone.rooms) { try { messageStore.clear(id); } catch { /* its messages go with the next start */ } d(deleteRoom(id)); }
  for (const id of gone.keep || []) d(updateRoomMeta({ roomId: id, changes: { sync: null } }));
  if (gone.entries.length) d(removeArtifacts(gone.entries));
  for (const id of gone.contacts) d(removeContact(id));
  for (const id of gone.connections) d(removeConnection(id));
}

/**
 * Round 115: this device signed out FROM ANOTHER ONE (Devices → sign out), or its session ended:
 * the host is unlinked here and what came from it leaves, as with Settings → Sign out.
 */
export async function signedOutHere(id) {
  if (!instanceOf(id)) return null;
  const gone = leftovers(storeRef?.getState(), [id]);
  connections.get(id)?.stop();
  connections.delete(id);
  await deleteTokens(id).catch(() => {});
  try { const f = syncFile(id); if (f.exists) f.delete(); } catch { /* gone */ }
  statuses.delete(id);
  const st = storeRef?.getState();
  for (const sv of st?.contacts?.servers || []) if (sv.instanceId === id) storeRef.dispatch(removeServer(sv.id));
  forgetFrom(gone);
  storeRef?.dispatch(removeInstance(id));
  emit();
  return gone;
}

/**
 * Settings → Sign out (round 82): every host unlinked FIRST (no sync left to delete anything on the
 * host), then what came from them leaves this device. It stayed — rooms, entries and contacts of an
 * account you had signed out of.
 */
export async function signOutEverywhere({ apiImpl = api } = {}) {
  const ids = (storeRef?.getState().instances?.list || []).map(i => i.id);
  await keepSync(storeRef?.getState().instances?.list || []);
  const gone = leftovers(storeRef?.getState(), ids);
  for (const id of ids) { try { await unlink(id, { apiImpl, forget: false }); } catch { /* offline: it is unlinked here anyway */ } }
  forgetFrom(gone);
  return gone;
}

// ── connections ─────────────────────────────────────────────────────────
const syncFile = (id) => new File(Paths.document, `server-sync-${String(id).replace(/[^\w.-]/g, '_')}.json`);
function fileStore(id) {
  return {
    load: async () => { try { const f = syncFile(id); return f.exists ? JSON.parse(await f.text()) : null; } catch { return null; } },
    save: async (s) => { try { const f = syncFile(id); if (!f.exists) f.create(); f.write(JSON.stringify(s)); } catch { /* next save */ } },
  };
}

export function connect(id, { WebSocketImpl } = {}) {
  const inst = instanceOf(id);
  if (!inst) return null;
  let c = connections.get(id);
  if (c) { c.retryNow(); return c; }
  c = new ServerConnection({
    url: inst.url,
    getToken: () => accessToken(id),
    store: fileStore(id),
    onStatus: (status, detail, reason) => {
      // Remember a host that was away (round 50): while it is trying again, it is shown away AT ONCE.
      if (['offline', 'stopped', 'signedOut'].includes(status)) lastDown.set(id, Date.now());
      else if (status === 'online') lastDown.delete(id);
      statuses.set(id, { status, detail }); emit();
      // Round 115: the host says this device is signed out — what came from it leaves this device.
      if (status === 'signedOut' && reason === 'revoked') signedOutHere(id).catch(() => {});
    },
    onEvent: (e) => {
      // Your plan, known from the greeting (round 85): its mark shows at once wherever your name does.
      if (e?.t === 'hello' && e.d?.limits) {
        // eslint-disable-next-line global-require
        try { require('../../features/plans/usePlan').setPlanOf(id, e.d.limits.plan || null); } catch { /* */ }
      }
      // Round 91: what of yours is online on this host — entries know it from the start.
      if (e?.t === 'hello') {
        // eslint-disable-next-line global-require
        setTimeout(() => { try { require('./onlineState').refreshOnline(id).catch(() => {}); } catch { /* */ } }, 4000);
      }
      // Round 90: your plan's timeline (ends soon, grace, files kept, payment failed) — said here too.
      if (e?.t === 'plan.notice' && e.d?.text) {
        // eslint-disable-next-line global-require
        try { require('../../ui/notifyStore').notify({ kind: e.d.step === 'payment' || e.d.step === 'holdWarn' ? 'error' : 'info', icon: 'credit-card', text: e.d.text }); } catch { /* */ }
      }
      eventListeners.forEach(l => { try { l(id, e); } catch { /* */ } });
    },
    ...(WebSocketImpl ? { WebSocketImpl } : {}),
  });
  connections.set(id, c);
  c.start();
  return c;
}

export const instanceUrl = (id) => instanceOf(id)?.url || null;
export const connectionOf = (id) => connections.get(id) || null;
/** Round 101: the linked hosts that are online now, in the order they were linked (the wallet's relay). */
export const onlineConnections = () => [...connections.entries()].filter(([id]) => statusOf(id).status === STATUS.online).map(([, c]) => c);
/** Any host's connection status changed (round 49: calls on a host that went away end here). */
export function onStatusChange(l) { listeners.add(l); return () => listeners.delete(l); }
export const statusOf = (id) => statuses.get(id) || { status: STATUS.idle, detail: null };
/** Every event from every server: (instanceId, envelope) — the sync layer listens here. */
export function onServerEvent(l) { eventListeners.add(l); return () => eventListeners.delete(l); }

export function useServerStatus(id) {
  const sub = useCallback((l) => { listeners.add(l); return () => listeners.delete(l); }, []);
  return useSyncExternalStore(sub, () => statuses.get(id) || IDLE);
}
const IDLE = { status: STATUS.idle, detail: null };

/**
 * Is this host NOT reachable now (round 46 N1)? Straight from the socket:
 * offline / stopped / signed out at once; still "connecting" after 4 s too
 * (an unreachable host never gets past it). One answer for every red dot.
 */
/** Was this host away a moment ago (and not back since)? */
export const wasDown = (id) => lastDown.has(id);

export function useHostDown(id) {
  const st = useServerStatus(id || '');
  const down = ['offline', 'stopped', 'signedOut'].includes(st.status);
  const slow = st.status === STATUS.connecting || st.status === STATUS.idle;
  const knownAway = !!id && slow && lastDown.has(id);   // still away while it tries again — no wait for the dot
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!slow || !id) return undefined;
    const t = setTimeout(() => setLate(true), 2500);
    return () => clearTimeout(t);
  }, [slow, id, st.status]);
  return !!id && (down || knownAway || (slow && late));
}

/** Back in the foreground / network back: every connection tries now. */
export function retryAll() { connections.forEach(c => c.retryNow()); }
/** Back in front: every connection proves it is alive (or reconnects) at once. */
export function checkAll() { connections.forEach(c => { c.checkNow().catch(() => {}); }); }

export function configureServers(store) {
  storeRef = store;
  let started = false;
  const tryStart = () => {
    const st = store.getState();
    if (started || (st?._persist && !st._persist.rehydrated)) return;   // wait for the saved list
    started = true;
    unsubscribe?.();
    (st.instances?.list || []).forEach(x => connect(x.id));
  };
  const unsubscribe = store.subscribe?.(tryStart);
  tryStart();
  // The app's language changed: tell every linked server (its emails follow).
  let lang = store.getState()?.ui?.appLanguage;
  store.subscribe?.(() => {
    const next = store.getState()?.ui?.appLanguage;
    if (!next || next === lang) return;
    lang = next;
    for (const x of store.getState().instances?.list || []) {
      accessToken(x.id).then(tok => api.updateMe(x.url, tok, { locale: next })).catch(() => {});
    }
  });
  // Back in the foreground: reconnect at once instead of waiting for the backoff.
  try { AppState.addEventListener('change', (s) => { if (s === 'active') checkAll(); }); } catch { /* tests */ }
}
