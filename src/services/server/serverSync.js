/**
 * SERVERS (communities) on a linked Vexyline server — roadmap phase 2.
 *
 *   refreshServers(instanceId)          server.list → the Rooms entity bar (contacts.servers)
 *                                       and the rooms of each server as local rooms (followed)
 *   createServer(instanceId, name)      → the server (with a first room, "general")
 *   createServerRoom(server, title)     a room in a server (needs MANAGE_ROOMS) → the local room
 *   createInvite(server, opts)          → { link, invite } — vexyline://invite?… to share
 *   leaveServer(server)                 / members(server)
 *   can(server, 'MANAGE_ROOMS')         from the permissions the server reported
 *   configureServerSync(store)          at start: refresh on connect and on server.changed
 *
 * A server here is { id, name, type: 'server', instanceId, isOwner, perms, ownerId }
 * in contacts.servers; its rooms are local rooms `sync_<room id>` with
 * `serverId` and `sync { instanceId, roomId, serverId }` (roomSync carries the
 * messages). Who may do what is decided by the server; `perms` only shapes
 * the UI (hide what would be refused).
 */
import { isLocalFile } from '../../utils/localUri';
import { colorOfId } from '../../utils/idColor';
import { useSyncExternalStore } from 'react';
import { addServer, removeServer, updateServer, updateContact } from '../../store/slices/contactsSlice';
import { upsertInstance } from '../../store/slices/instancesSlice';
import { connectionOf, onServerEvent } from './instances';
import { ServerError } from './protocol';
import * as E2E from '../e2e/e2e';
import { rememberCard, cardOf } from '../../features/people/accountCards';
import { adoptServerRoom, dropServerRoom, rememberName } from './roomSync';
import { t as tx } from '../../i18n';
import { uploadFile, localFile, keepFile } from './blobs';

// A picture's type from its name (round 92: see-through PNG/WebP avatars were sent as JPEG — the
// hosts and other devices took them for JPEG). Pictures picked here are .png or .jpg.
const pictureMime = (uri) => {
  const m = /\.(png|webp|gif|jpe?g)(\?|#|$)/i.exec(String(uri || '')) || /^data:image\/(png|webp|gif|jpe?g)/i.exec(String(uri || ''));
  const x = (m?.[1] || 'jpg').toLowerCase();
  return x === 'jpg' || x === 'jpeg' ? 'image/jpeg' : `image/${x}`;
};

let storeRef = null;
const timers = new Map();
const retries = new Map();   // instance → refreshes in a row with a failed server (round 156)
const colorOf = colorOfId;   // one colour per id everywhere (round 60)

const servers = () => storeRef?.getState().contacts?.servers || [];
const rooms = () => storeRef?.getState().rooms?.rooms || [];

function conn(instanceId) {
  const c = connectionOf(instanceId);
  if (!c) throw new ServerError('network', tx('servers.err.notConnected', 'Not connected.'));
  return c;
}

const instance = (id) => storeRef?.getState().instances?.list?.find(x => x.id === id) || null;

/** The host can do servers (round 29+)? An older one refused with "Unknown request: server.create". */
export function hostSupportsServers(instanceId) {
  const f = instance(instanceId)?.features;
  return !Array.isArray(f) || f.includes('servers');   // unknown (not reconnected since): let the host answer
}
function needServers(instanceId) {
  if (hostSupportsServers(instanceId)) return;
  const inst = instance(instanceId);
  throw new ServerError('unsupported', tx('servers.err.hostOld', '{{name}} runs an older Vexyline (version {{v}}) without servers — update it and start it again.', { name: inst?.name || 'This host', v: inst?.version || '?' }));
}
/** A refusal of a request the host does not know → the same sentence. */
const oldHost = (instanceId, e) => (e?.key === 'server.error.unknownRequest'
  ? new ServerError('unsupported', tx('servers.err.hostOld', '{{name}} runs an older Vexyline (version {{v}}) without servers — update it and start it again.', { name: instance(instanceId)?.name || 'This host', v: instance(instanceId)?.version || '?' }))
  : e);

/** What the person may do in a server (UI only — the server checks again). */
export const can = (server, perm) => !!server && (server.isOwner || (server.perms || []).includes('ADMINISTRATOR') || (server.perms || []).includes(perm));

export async function refreshServers(instanceId) {
  if (!hostSupportsServers(instanceId)) return [];
  const c = conn(instanceId);
  const r = await c.request('server.list', {});
  const list = r.servers || [];
  const seen = new Set();
  const seenRooms = new Set();
  let failed = 0;
  for (const sv of list) {
    seen.add(sv.id);
    // Round 156: one server that fails here (a room, a picture) never keeps the others off the bar — the
    // refresh on connect swallowed the error and every server after it stayed away until the next refresh.
    try {
      const entry = {
        id: sv.id, name: sv.name, type: 'server', instanceId, ownerId: sv.ownerId,
        isOwner: !!sv.isOwner, perms: sv.perms || [], avatarColor: colorOf(sv.id), avatarIcon: 'hash',
        description: sv.description || null, spaces: sv.spaces || [], createdAt: sv.createdAt || null,
        avatar: sv.avatar || null, assistants: withAssistantPics(instanceId, sv.id, sv.assistants || []), everyone: sv.everyone || [],
        handle: sv.handle || null, open: !!sv.open, defaultAssistants: sv.defaultAssistants || [],
        banner: sv.banner || null,
        maturity: Number(sv.maturity) || 0,   // round 43 M2
      };
      const had = servers().find(x => x.id === sv.id);
      // The picture: the copy on the phone (documents, kept — round 41 S4);
      // fetchAvatar checks it is still there and downloads it once if not.
      if (!sv.avatar) entry.avatarUri = null;
      else fetchAvatar(instanceId, sv.id, sv.avatar, had?.avatar === sv.avatar ? had.avatarUri : null);
      if (servers().some(x => x.id === sv.id)) storeRef.dispatch(updateServer(entry));
      else storeRef.dispatch(addServer(entry));
      for (const room of sv.rooms || []) {
        seenRooms.add(room.id);
        try { adoptServerRoom(instanceId, sv.id, room); } catch (e) { failed += 1; console.warn('[servers] room', room?.id, e?.message); }
      }
      loadNames(instanceId, sv.id);
    } catch (e) { failed += 1; console.warn('[servers] server', sv?.id, e?.message); }
  }
  // What failed is tried again soon — three times, then at the next connect or change.
  const n = failed ? (retries.get(instanceId) || 0) + 1 : 0;
  retries.set(instanceId, n);
  if (failed && n <= 3) later(instanceId, 5000 * n);
  // Gone: servers left / kicked from, rooms deleted or now hidden.
  for (const sv of servers()) {
    if (sv.instanceId === instanceId && !seen.has(sv.id)) storeRef.dispatch(removeServer(sv.id));
  }
  for (const room of rooms()) {
    if (room.sync?.instanceId === instanceId && room.sync.serverId && !seenRooms.has(room.sync.roomId)) dropServerRoom(room.id);
  }
  return list;
}

// Members per server (the entity bar in server mode shows them).
const memberLists = new Map();   // server id → [{ id, handle, displayName, isOwner, roles }]
const memberSubs = new Set();
const roleLists = new Map();     // server id → [{ id, name, color, perms }]
const memberPics = new Map();   // avatar hash → local file uri
const keepMembers = (serverId, list, roles, instanceId = null) => {
  // Their pictures and colours (round 42 U2): the file once, then from here.
  const withPics = (list || []).map(m => (m.avatar && memberPics.has(m.avatar) ? { ...m, avatarUri: memberPics.get(m.avatar) } : m));
  memberLists.set(serverId, withPics);
  memberVersion += 1;
  if (roles) roleLists.set(serverId, roles);
  for (const m of list || []) rememberName(m.id, m.displayName || `@${m.handle}`);
  // Round 97 ("bio still doesn't change right after update"): the member list carries each bio — a
  // changed one replaces the card kept on this device at once (it waited for a 30-second refresh).
  if (instanceId) for (const m of list || []) if ('bio' in m && (cardOf(instanceId, m.id)?.bio || null) !== (m.bio || null)) rememberCard(instanceId, { id: m.id, bio: m.bio || null });
  memberSubs.forEach(l => { try { l(); } catch { /* */ } });
  const missing = instanceId ? (list || []).filter(m => m.avatar && !memberPics.has(m.avatar)) : [];
  if (missing.length) {
    Promise.all(missing.map(m => localFile(instanceId, { hash: m.avatar, mime: 'image/jpeg' }).then(u => { if (u) memberPics.set(m.avatar, u); }).catch(() => {})))
      .then(() => keepMembers(serverId, list, roles, null));
  }
};
let memberVersion = 0;
const EMPTY_MEMBERS = [];
/** Bumps whenever any server's members change (round 45 M3: people on a host). */
export function useMembersVersion() {
  return useSyncExternalStore((l) => { memberSubs.add(l); return () => memberSubs.delete(l); }, () => memberVersion);
}
/** Every member list of the servers on this host: [[serverName, members]]. */
export const memberListsOn = (instanceId) => servers().filter(sv => sv.instanceId === instanceId).map(sv => [sv.name, membersOf(sv.id)]);
export const membersOf = (serverId) => memberLists.get(serverId) || EMPTY_MEMBERS;
export function useServerMembers(serverId) {
  return useSyncExternalStore((l) => { memberSubs.add(l); return () => memberSubs.delete(l); }, () => membersOf(serverId));
}
export const rolesOf = (serverId) => roleLists.get(serverId) || EMPTY_MEMBERS;
export function useServerRoles(serverId) {
  return useSyncExternalStore((l) => { memberSubs.add(l); return () => memberSubs.delete(l); }, () => rolesOf(serverId));
}

/** Members' names, so their messages show who wrote them. */
async function loadNames(instanceId, serverId) {
  try {
    const r = await conn(instanceId).request('server.members', { server: serverId });
    keepMembers(serverId, r.members, r.roles, instanceId);
  } catch { /* next refresh */ }
}

export async function members(server) {
  const r = await conn(server.instanceId).request('server.members', { server: server.id });
  keepMembers(server.id, r.members, r.roles, server.instanceId);
  return r;
}

export async function createServer(instanceId, name) {
  needServers(instanceId);
  const r = await conn(instanceId).request('server.create', { name }).catch((e) => { throw oldHost(instanceId, e); });
  await refreshServers(instanceId);
  return servers().find(x => x.id === r.server.id) || r.server;
}

export async function createServerRoom(server, title, { spaceId = null, e2e = false, keySet = null } = {}) {
  const clientId = `${server.id}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  // Round 97: a server's room may be end-to-end encrypted — its first key made on this device.
  // Round 124: the keys come from the key sets here (made from Main when the host has none).
  if (e2e && !(await E2E.ensureEncryption(server.instanceId)).ok) {
    throw new ServerError('invalid', tx('e2e.needWords', 'Your encrypted rooms on this host open with 12 words that are not on this device — add them under Key sets.'));
  }
  const r = await conn(server.instanceId).request('room.create', { clientId, title, kind: e2e ? 'e2e' : 'text', server: server.id, ...(spaceId ? { space: spaceId } : {}) });
  if (e2e && keySet) await E2E.useKeySetIn(server.instanceId, r.room.id, keySet).catch(() => {});
  if (e2e) await E2E.prepareRoom(server.instanceId, r.room.id, { create: true });
  if (spaceId) r.room.spaceId = spaceId;
  adoptServerRoom(server.instanceId, server.id, r.room);
  return rooms().find(x => x.sync?.roomId === r.room.id) || null;
}

/** A space (a group of rooms) in a server — MANAGE_ROOMS. */
export async function createSpace(server, name) {
  const r = await conn(server.instanceId).request('space.create', { server: server.id, name });
  await refreshServers(server.instanceId);
  return r.space;
}
export async function deleteSpace(server, spaceId) {
  await conn(server.instanceId).request('space.delete', { server: server.id, space: spaceId });
  await refreshServers(server.instanceId);
}
/** Put a server room in a space (null: outside any). */
export async function moveServerRoom(server, roomId, spaceId) {
  await conn(server.instanceId).request('room.move', { server: server.id, room: roomId, space: spaceId || null });
  await refreshServers(server.instanceId);
}
/** Name / description of a server — MANAGE_SERVER. */
export async function updateServerInfo(server, { name, description, maturity } = {}) {
  await conn(server.instanceId).request('server.update', { server: server.id, ...(name != null ? { name } : {}), ...(description != null ? { description } : {}), ...(maturity != null ? { maturity } : {}) });
  await refreshServers(server.instanceId);
}

/** The server's picture, downloaded once (the blob cache keeps it). */
/**
 * Its assistants' avatars (round 44 R1/D3): the picture kept on the phone
 * once — every list (entity bar, participants, settings, sheets) shows it as
 * `avatarUri`. A new one downloads, then the server is updated with it.
 */
const assistantPics = new Map();   // hash → local uri
function withAssistantPics(instanceId, serverId, list) {
  let missing = false;
  const out = list.map((a) => {
    if (!a.avatar) return a;
    const uri = assistantPics.get(a.avatar);
    if (uri) return { ...a, avatarUri: uri };
    missing = true;
    return a;
  });
  if (missing) {
    Promise.all(list.filter(a => a.avatar && !assistantPics.has(a.avatar)).map(a => localFile(instanceId, { hash: a.avatar, mime: 'image/jpeg' })
      .then((u) => { if (u) assistantPics.set(a.avatar, u); }).catch(() => {})))
      .then(() => {
        const sv = servers().find(x => x.id === serverId);
        if (sv) storeRef.dispatch(updateServer({ id: serverId, assistants: (sv.assistants || []).map(a => (a.avatar && assistantPics.has(a.avatar) ? { ...a, avatarUri: assistantPics.get(a.avatar) } : a)) }));
      });
  }
  return out;
}

async function fetchAvatar(instanceId, serverId, hash, current = null) {
  try {
    const uri = await localFile(instanceId, { hash, mime: 'image/jpeg' });
    if (uri && uri !== current) storeRef.dispatch(updateServer({ id: serverId, avatarUri: uri }));
  } catch { /* next refresh */ }
}

/** A new picture for the server (a local image file) — MANAGE_SERVER. null clears it. */
export async function setServerAvatar(server, uri) {
  let hash = '';
  let kept = null;
  if (uri) { const blob = await uploadFile(server.instanceId, uri, pictureMime(uri)); hash = blob.hash; kept = keepFile(uri, blob); }
  await conn(server.instanceId).request('server.update', { server: server.id, avatar: hash });
  if (uri) storeRef.dispatch(updateServer({ id: server.id, avatar: hash, avatarUri: kept }));
  await refreshServers(server.instanceId);
}

/** The server's header picture (round 42 H1) — MANAGE_SERVER; null removes it. The file is already resized (prepareImage). */
export async function setServerBanner(server, uri) {
  let hash = '';
  if (uri) { const blob = await uploadFile(server.instanceId, uri, pictureMime(uri)); hash = blob.hash; keepFile(uri, blob); }
  await conn(server.instanceId).request('server.update', { server: server.id, banner: hash });
  await refreshServers(server.instanceId);
}

/** Your picture, colour and name on a host (round 42 U2). `avatarUri`: a resized local file, null removes, undefined keeps. */
/**
 * Round 102 — "my avatar in the user box in Settings is not displaying any more … in a server it is
 * visible": the phone's own copy of your picture was gone (a new install, signed out and in, a file
 * cleaned up) while your hosts still have it. Then it comes back from the first linked host that
 * has one. Nothing happens while the phone's copy is there.
 */
export async function restoreMyAvatar({ exists = defaultExists } = {}) {
  const st = storeRef?.getState();
  if (!st) return null;
  const have = st.ui?.myAvatarUri || null;
  if (have && await exists(have)) return have;
  for (const h of st.instances?.list || []) {
    if (!h.accountId || !connectionOf(h.id)) continue;
    try {
      const card = (await conn(h.id).request('account.get', { id: h.accountId }))?.account;
      if (!card?.avatar) continue;
      const uri = await localFile(h.id, { hash: card.avatar, mime: 'image/jpeg' });
      if (uri) {
        // eslint-disable-next-line global-require
        const { setMyProfile } = require('../../store/slices/uiSlice');
        storeRef.dispatch(setMyProfile({ avatarUri: uri }));
        return uri;
      }
    } catch { /* the next host */ }
  }
  return null;
}
async function defaultExists(uri) {
  if (!isLocalFile(uri)) return true;   // a web blob or a remote address: as it is
  try {
    // eslint-disable-next-line global-require
    const { File } = require('expo-file-system');
    return new File(uri).exists;
  } catch { return true; }
}

export async function updateMyAccount(instanceId, { avatarUri, color, displayName, bio } = {}) {
  const d = {};
  if (bio !== undefined) d.bio = bio || '';
  if (avatarUri !== undefined) d.avatar = avatarUri ? (await uploadFile(instanceId, avatarUri, pictureMime(avatarUri))).hash : '';
  if (color !== undefined) d.color = color || '';
  if (displayName) d.displayName = displayName;
  if (!Object.keys(d).length) return null;
  return (await conn(instanceId).request('account.update', d))?.account || null;
}

// ── roles (MANAGE_ROLES) ────────────────────────────────────────────────
export async function createRole(server, { name, perms = [], color = null }) {
  const r = await conn(server.instanceId).request('role.create', { server: server.id, name, perms, ...(color ? { color } : {}) });
  await members(server).catch(() => {});
  return r.role;
}
export async function updateRole(server, roleId, { name, perms, color } = {}) {
  const r = await conn(server.instanceId).request('role.update', { server: server.id, role: roleId, ...(name != null ? { name } : {}), ...(perms ? { perms } : {}), ...(color != null ? { color } : {}) });
  await members(server).catch(() => {});
  return r.role;
}
export async function deleteRole(server, roleId) {
  await conn(server.instanceId).request('role.delete', { server: server.id, role: roleId });
  await members(server).catch(() => {});
}
export async function assignRole(server, accountId, roleId, on) {
  await conn(server.instanceId).request('role.assign', { server: server.id, account: accountId, role: roleId, on: !!on });
  await members(server).catch(() => {});
}
/** @everyone's permissions — MANAGE_SERVER. */
export async function setEveryone(server, perms) {
  await conn(server.instanceId).request('server.update', { server: server.id, everyone: perms });
  await refreshServers(server.instanceId);
}

// ── invites and people ──────────────────────────────────────────────────
/** The permanent link (shown again), or a new one (fresh) — MANAGE_INVITES. */
export async function permanentInvite(server, { fresh = false } = {}) {
  return conn(server.instanceId).request('invite.permanent', { server: server.id, fresh: !!fresh });
}
/** Someone on the same host, added straight away — MANAGE_INVITES. */
export async function addMember(server, accountId) {
  const r = await conn(server.instanceId).request('member.add', { server: server.id, account: accountId });
  await members(server).catch(() => {});
  return r.added;
}
/**
 * What members see of one of your assistants (round 41 E1): what it helps
 * with, what it keeps notes on, its greeting, what it may do. Pure.
 */
export function serverProfileOf(a, bp = null) {
  const b = bp || {};
  return {
    goals: (b.goals || a.goals || []).slice(0, 6),
    tracks: (b.tracks || []).map(x => x.label || x).filter(Boolean).slice(0, 10),
    greeting: b.greeting || null,
    caps: { web: a.webSearch !== false, documents: a.documents !== false },
    // Its kind (round 43 S3): members see "Tutor", "Companion"… like you do.
    kind: b.kind || a.blueprint?.kind || 'assistant',
    // How its replies look (round 43 A1) — for a server that answers it without your settings.
    replyStyle: (a.replyStyle === 'work' || a.replyStyle === 'person') ? a.replyStyle : ((b.kind || a.blueprint?.kind) === 'companion' || (b.kind || a.blueprint?.kind) === 'character' ? 'person' : 'work'),
  };
}

const addPayload = async (server, a) => {
  let bp = null;
  try { bp = require('../../features/assistants/blueprint').blueprintOf(a); } catch { bp = null; }   // eslint-disable-line global-require
  return {
    server: server.id, id: a.id, name: a.name || 'Assistant',
    ...(a.avatarColor ? { color: a.avatarColor } : {}), ...(a.avatarIcon ? { icon: a.avatarIcon } : {}),
    ...((a.description || bp?.description) ? { description: String(a.description || bp.description).slice(0, 300) } : {}),
    profile: serverProfileOf(a, bp),
    // Its header picture (round 42 U3) — already resized on this phone.
    ...(a.bannerUri ? { banner: await uploadFile(server.instanceId, a.bannerUri, 'image/jpeg').then(b => b.hash).catch(() => undefined) } : { banner: '' }),
    // Its avatar (round 44 R1): every member — and anyone finding it public — sees it.
    ...(a.avatarUri && isLocalFile(a.avatarUri) ? { avatar: await uploadFile(server.instanceId, a.avatarUri, 'image/jpeg').then(b => b.hash).catch(() => undefined) } : { avatar: '' }),
  };
};

/**
 * Servers are HOST-FIRST (round 42 A1): the assistant's instructions and model
 * go to the server's host, which answers anyone there who asks it — whether
 * or not this phone is awake. Its key is sealed to that host from this phone
 * (features/assistants/hostConfig). An assistant whose first model runs on
 * this phone keeps answering from here. → true when the host answers it.
 */
async function hostFirst(instanceId, a) {
  try {
    // eslint-disable-next-line global-require
    const { hostSpecOf, pushHostConfig } = require('../../features/assistants/hostConfig');
    const connections = storeRef?.getState().connections?.connections || [];
    if (!hostSpecOf(a, connections)) return false;
    await pushHostConfig(instanceId, a, connections, { answersOn: 'host' });
    return true;
  } catch (e) { console.warn('[servers] host-first', e?.message); return false; }
}

/** One of your assistants into a server — ADD_ASSISTANTS; its host answers for it when it can. */
export async function addServerAssistant(server, a) {
  try {
    await conn(server.instanceId).request('assistant.add', await addPayload(server, a));
  } catch (e) {
    // Its picture was taken as already on this host (round 51): upload it again, once.
    if (!/blob\.unknown/.test(String(e?.key || e?.code || e?.message || ''))) throw e;
    // eslint-disable-next-line global-require
    require('./blobs').forgetUploads(server.instanceId);
    await conn(server.instanceId).request('assistant.add', await addPayload(server, a));
  }
  const onHost = await hostFirst(server.instanceId, a);
  if (onHost && !(a.answersOn === 'host' && a.hostInstance && a.hostInstance !== server.instanceId)) {
    storeRef?.dispatch(updateContact({ id: a.id, answersOn: 'host', hostInstance: a.hostInstance || server.instanceId }));
  }
  await refreshServers(server.instanceId);
  return { onHost };
}

/**
 * Your assistant changed (its name, colour, what it helps with…): every
 * server it is in gets its new profile (round 41 E1 — the other members'
 * phones showed what it was when added). Debounced; owners only.
 */
let lastContacts = null;
const profileTimers = new Map();
let lastSrv = null;
const backfilled = new Set();
export function watchAssistantProfiles(store) {
  const push = (sv, a) => {
    const k = `${sv.id}|${a.id}`;
    clearTimeout(profileTimers.get(k));
    profileTimers.set(k, setTimeout(() => {
      profileTimers.delete(k);
      const cur = (store.getState().contacts?.contacts || []).find(x => x.id === a.id);
      if (cur) addPayload(sv, cur).then(p => conn(sv.instanceId).request('assistant.add', p)).catch(() => {});
    }, 2000));
  };
  store.subscribe(() => {
    const st = store.getState();
    // Added before profiles existed: sent once, by its owner's phone.
    if (st.contacts?.servers !== lastSrv) {
      lastSrv = st.contacts?.servers;
      for (const sv of lastSrv || []) {
        const me = (st.instances?.list || []).find(x => x.id === sv.instanceId)?.accountId;
        for (const sa of sv.assistants || []) {
          if (sa.profile || !me || sa.ownerId !== me || backfilled.has(`${sv.id}|${sa.id}`)) continue;
          const a = (st.contacts?.contacts || []).find(x => x.id === sa.id && x.type === 'assistant');
          if (a) { backfilled.add(`${sv.id}|${sa.id}`); push(sv, a); }
        }
      }
    }
    const list = st.contacts?.contacts;
    if (list === lastContacts) return;
    const before = new Map((lastContacts || []).map(c => [c.id, c]));
    lastContacts = list;
    if (!before.size) return;
    for (const a of list || []) {
      if (a.type !== 'assistant' || a.serverRef || before.get(a.id) === a) continue;
      for (const sv of st.contacts?.servers || []) {
        const sa = (sv.assistants || []).find(x => x.id === a.id);
        const me = (st.instances?.list || []).find(x => x.id === sv.instanceId)?.accountId;
        if (!sa || !me || sa.ownerId !== me) continue;
        push(sv, a);
        // Its instructions / model changed: the server's host answers with the new ones (round 42 A1).
        const hk = `host|${sv.instanceId}|${a.id}`;
        clearTimeout(profileTimers.get(hk));
        profileTimers.set(hk, setTimeout(() => {
          profileTimers.delete(hk);
          const cur = (store.getState().contacts?.contacts || []).find(x => x.id === a.id);
          if (cur) hostFirst(sv.instanceId, cur);
        }, 2500));
      }
    }
  });
}
export async function removeServerAssistant(server, id) {
  await conn(server.instanceId).request('assistant.remove', { server: server.id, id });
  await refreshServers(server.instanceId);
}

// ── round 36: bans, handles, spaces, assistants' folders, people ─────────
/** Ban (and remove) a member — BAN. */
export async function banMember(server, accountId, reason = null) {
  await conn(server.instanceId).request('member.ban', { server: server.id, account: accountId, ...(reason ? { reason } : {}) });
  await members(server).catch(() => {});
}
export async function unbanMember(server, accountId) {
  await conn(server.instanceId).request('member.unban', { server: server.id, account: accountId });
}
export async function listBans(server) {
  return (await conn(server.instanceId).request('ban.list', { server: server.id })).bans || [];
}
/** The server's #handle, whether anyone on the host may join by it, its default assistants — MANAGE_SERVER. */
export async function updateServerIdentity(server, { handle, open, defaultAssistants } = {}) {
  await conn(server.instanceId).request('server.update', {
    server: server.id, ...(handle != null ? { handle } : {}), ...(open != null ? { open: !!open } : {}), ...(defaultAssistants ? { defaultAssistants } : {}),
  });
  await refreshServers(server.instanceId);
}
/** A #handle on a host → its preview ({ id, name, open, isMember, banned, … }). */
export async function lookupServer(instanceId, handle) {
  return (await conn(instanceId).request('server.lookup', { handle })).server;
}
/** Join an open server by its #handle. */
export async function joinByHandle(instanceId, handle) {
  const r = await conn(instanceId).request('server.join', { handle });
  await refreshServers(instanceId);
  return servers().find(x => x.id === r.server) || null;
}
/** Ask to join a PRIVATE server (round 48). */
export async function requestJoin(instanceId, handle, message = null) {
  await conn(instanceId).request('server.request', { handle, ...(message ? { message } : {}) });
}
/** Who asks to join a server (MANAGE_INVITES). */
export async function joinRequests(server) {
  return (await conn(server.instanceId).request('server.requests', { server: server.id }))?.requests || [];
}
export async function answerJoinRequest(server, accountId, accept) {
  await conn(server.instanceId).request('server.request.answer', { server: server.id, account: accountId, accept: !!accept });
  if (accept) refreshServers(server.instanceId).catch(() => {});
}
/** Private: nobody finds it in search but by its exact #handle, and joining is by request. */
export async function setServerPrivate(server, priv) {
  await conn(server.instanceId).request('server.update', { server: server.id, open: !priv });
  storeRef.dispatch(updateServer({ id: server.id, open: !priv }));
}
/** A space's name, description and default assistants — MANAGE_ROOMS. */
export async function updateSpace(server, spaceId, { name, description, defaultAssistants, icon, color } = {}) {
  const r = await conn(server.instanceId).request('space.update', {
    server: server.id, space: spaceId, ...(name != null ? { name } : {}), ...(description != null ? { description } : {}), ...(defaultAssistants ? { defaultAssistants } : {}),
    ...(icon != null ? { icon } : {}), ...(color != null ? { color } : {}),
  });
  await refreshServers(server.instanceId);
  return r.space;
}
/** Which Library folders a server assistant may use (null: all). */
export async function setAssistantFolders(server, id, folders) {
  await conn(server.instanceId).request('assistant.folders', { server: server.id, id, folders: folders || null });
  await refreshServers(server.instanceId);
}
/** Someone's handle and name on a host. */
export async function accountCard(instanceId, id) {
  return (await conn(instanceId).request('account.get', { id })).account;
}
/** The people who wrote in a server room, newest first, a page at a time. */
export async function roomPeople(instanceId, roomId, { offset = 0, limit = 20 } = {}) {
  return conn(instanceId).request('room.participants', { room: roomId, offset, limit });
}

/** Someone on a host by handle → { id, handle, displayName } | null. */
export async function findAccount(instanceId, handle) {
  const r = await conn(instanceId).request('account.find', { handle });
  return r.account || null;
}

/** Remove a member from a server — MANAGE_MEMBERS (never the owner). */
export async function kickMember(server, accountId) {
  await conn(server.instanceId).request('member.kick', { server: server.id, account: accountId });
  await members(server).catch(() => {});
}

export async function createInvite(server, { maxUses = null, hours = null } = {}) {
  return conn(server.instanceId).request('invite.create', { server: server.id, ...(maxUses ? { maxUses } : {}), ...(hours != null ? { hours } : {}) });
}

export async function leaveServer(server) {
  await conn(server.instanceId).request('server.leave', { server: server.id });
  await refreshServers(server.instanceId);
}

/** Delete a server you own (round 44 D1): `confirm` is its name, typed. */
export async function deleteServer(server, confirm) {
  await conn(server.instanceId).request('server.delete', { server: server.id, confirm });
  await refreshServers(server.instanceId);
}

/**
 * Remove a server from THIS phone only (round 66) — for a host that cannot be reached any more (gone,
 * moved, switched off for good): its rooms and its Library copies go; nothing is asked of the host.
 * If the host comes back and you still belong, the server appears again.
 */
export function forgetServer(server) {
  if (!server?.id) return;
  for (const room of rooms()) if (room.sync?.serverId === server.id) dropServerRoom(room.id);
  storeRef.dispatch(removeServer(server.id));
}

function later(instanceId, ms = 300) {
  clearTimeout(timers.get(instanceId));
  timers.set(instanceId, setTimeout(() => { timers.delete(instanceId); refreshServers(instanceId).catch(() => {}); }, ms));
}

export function configureServerSync(store) {
  lastContacts = store.getState().contacts?.contacts || null;
  watchAssistantProfiles(store);
  storeRef = store;
  onServerEvent((instanceId, e) => {
    // What the host can do (it may have been updated since it was linked).
    if (e.t === 'hello' && e.d?.instance) {
      const i = e.d.instance;
      storeRef.dispatch(upsertInstance({ id: instanceId, features: i.features || [], version: i.version || null, name: i.name || instance(instanceId)?.name }));
    }
    // Connected (again): the list may have changed while away.
    if (e.t === 'hello' || e.t === 'server.changed' || e.t === 'server.removed' || e.t === 'server.deleted') later(instanceId, e.t === 'hello' ? 50 : 300);
  });
}

/**
 * YOUR ACCOUNT'S OWN SETTINGS (round 92, asked for: "change password; change email, verified from the
 * old and the new address; the email shown masked — never expose the email in the app").
 *   accountSecurity(id)                    → { email: 'al•••@ex•••.com', emailVerified, password, pendingEmail, mail }
 *   changePassword(id, current, password)  → other devices sign in again
 *   startEmailChange(id, password, email)  → { both, old?, new }
 *   confirmEmailChange(id, oldCode, code)  → the new address, masked
 */
export async function accountSecurity(instanceId) { return conn(instanceId).request('account.security', {}); }
export async function changePassword(instanceId, current, password) { return conn(instanceId).request('account.password', { current, password }); }
export async function startEmailChange(instanceId, password, email) { return conn(instanceId).request('account.emailStart', { password, email: String(email || '').trim() }); }
/** Round 96: confirm the account's own address — a new code to it (masked back), then the code. */
export async function resendEmailCode(instanceId) { return (await conn(instanceId).request('account.emailResend', {}))?.email || null; }
export async function verifyEmailCode(instanceId, code) { return (await conn(instanceId).request('account.emailVerify', { code: String(code || '').trim() }))?.email || null; }
export async function confirmEmailChange(instanceId, oldCode, code) { return (await conn(instanceId).request('account.emailConfirm', { oldCode: String(oldCode || '').trim(), code: String(code || '').trim() }))?.email || null; }
