/**
 * PEOPLE ON YOUR ACCOUNT (round 80): contacts and blocks made on one device are on all of them.
 *
 * Each host keeps, for your account there, the people you added as contacts and the people you
 * blocked (people.list / people.set; a removal is kept as a dated tombstone so a device that was
 * away removes it too). Here:
 *   - connected (hello) → the host's list is merged in, and what only this device has goes up;
 *   - a contact added / removed, a person blocked / unblocked here → sent at once;
 *   - people.changed from another device of yours → applied here.
 * Also who may reach you (reach: rooms / calls) — read with reachOf(instanceId), set with setReach.
 */
import { addContact, removeContact, updateContact } from '../../store/slices/contactsSlice';
import { connectionOf, onServerEvent } from './instances';
import { localFile, isHashCopy } from './blobs';
import { colorOfId } from '../../utils/idColor';
import { block, unblock, blockedList, onPeoplePrefs, personKey } from '../../features/people/peoplePrefs';

let storeRef = null;
let applying = false;
const reach = new Map();          // instanceId → { rooms, calls }
const reachSubs = new Set();
let lastContacts = new Map();     // contact id → contact (person contacts on a host)
let lastBlocked = new Set();      // person keys

const personContacts = () => (storeRef?.getState().contacts?.contacts || []).filter(c => c.type === 'person' && c.instanceId && c.accountId);
export const contactIdOf = (instanceId, accountId) => `person:${instanceId}:${accountId}`;

/** The host's rows merged into this device: what to add and what to remove. Pure — tested. */
export function mergePeople(rows, { contacts = [], blocked = [] }, instanceId) {
  const out = { addContacts: [], removeContacts: [], block: [], unblock: [], upload: [] };
  const latest = new Map();
  for (const r of rows || []) latest.set(`${r.kind}:${r.person}`, r);
  const haveContact = new Map(contacts.filter(c => c.instanceId === instanceId).map(c => [c.accountId, c]));
  const haveBlock = new Map(blocked.filter(b => b.instanceId === instanceId).map(b => [b.accountId, b]));
  for (const r of latest.values()) {
    if (r.kind === 'contact') {
      const here = haveContact.get(r.person);
      if (r.on && !here) out.addContacts.push(r);
      if (!r.on && here && (!here.createdAt || here.createdAt <= r.at)) out.removeContacts.push(here.id);
    } else if (r.kind === 'blocked') {
      const here = haveBlock.get(r.person);
      if (r.on && !here) out.block.push(r);
      if (!r.on && here && (!here.at || here.at <= r.at)) out.unblock.push(here.key || personKey(instanceId, r.person));
    }
  }
  for (const [accountId, c] of haveContact) if (!latest.has(`contact:${accountId}`)) out.upload.push({ person: accountId, kind: 'contact', on: true, name: c.name || null, handle: c.handle || null });
  for (const [accountId, b] of haveBlock) if (!latest.has(`blocked:${accountId}`)) out.upload.push({ person: accountId, kind: 'blocked', on: true, name: b.name || null, handle: b.handle || null });
  return out;
}

function apply(instanceId, plan) {
  applying = true;
  try {
    for (const r of plan.addContacts) {
      storeRef.dispatch(addContact({ id: contactIdOf(instanceId, r.person), type: 'person', name: r.name || (r.handle ? `@${r.handle}` : '…'), handle: r.handle || null,
        instanceId, accountId: r.person, avatarIcon: 'user', avatarColor: lookOf(r).avatarColor, createdAt: r.at || new Date().toISOString() }));
    }
    for (const id of plan.removeContacts) storeRef.dispatch(removeContact(id));
    for (const r of plan.block) block({ instanceId, accountId: r.person, name: r.name || null, handle: r.handle || null });
    for (const k of plan.unblock) unblock(k);
  } finally {
    applying = false;
    lastContacts = new Map(personContacts().map(c => [c.id, c]));
    lastBlocked = new Set(blockedList().map(b => b.key));
  }
}

/**
 * How a person looks (round 83): their own colour, else the one colour every screen gives their id —
 * the same as in a server's members or a room's people (contacts had another, or none). Pure — tested.
 */
export const lookOf = (r) => ({ avatarColor: r?.color || colorOfId(r?.person) });

/** A contact's picture, colour and name as they are now on the host (who they are changes). */
async function freshen(instanceId, rows) {
  for (const r of rows || []) {
    if (r.kind !== 'contact' || !r.on) continue;
    const id = contactIdOf(instanceId, r.person);
    const here = (storeRef.getState().contacts?.contacts || []).find(c => c.id === id);
    if (!here) continue;
    const patch = {};
    const { avatarColor } = lookOf(r);
    if (here.avatarColor !== avatarColor) patch.avatarColor = avatarColor;
    // Round 132: also when the picture kept is not the copy named by its hash (it could show another picture).
    if (r.avatar && (here.avatarHash !== r.avatar || !isHashCopy(here.avatarUri, r.avatar))) {
      const uri = await localFile(instanceId, { hash: r.avatar, mime: 'image/jpeg' }).catch(() => null);
      if (uri) { patch.avatarUri = uri; patch.avatarHash = r.avatar; }
    } else if (!r.avatar && here.avatarHash) { patch.avatarUri = null; patch.avatarHash = null; }
    if (Object.keys(patch).length) {
      applying = true;
      try { storeRef.dispatch(updateContact({ id, ...patch })); } finally { applying = false; }
    }
  }
}

async function pull(instanceId) {
  const c = connectionOf(instanceId);
  if (!c) return;
  const res = await c.request('people.list', {}).catch(() => null);
  if (!res) return;
  if (res.reach) setReachHere(instanceId, res.reach);
  const plan = mergePeople(res.people, { contacts: personContacts(), blocked: blockedList() }, instanceId);
  apply(instanceId, plan);
  freshen(instanceId, res.people).catch(() => {});
  for (const u of plan.upload) c.request('people.set', u).catch(() => {});
}

function onRemote(instanceId, e) {
  if (e.t === 'hello') { pull(instanceId).catch(() => {}); return; }
  if (e.t !== 'people.changed') return;
  if (e.d?.reach) { setReachHere(instanceId, e.d.reach); return; }
  if (e.d?.person) pull(instanceId).catch(() => {});
}

/** Local changes → the host of each person. */
let lastArr = null;
function onLocal() {
  if (applying || !storeRef) return;
  const arr = storeRef.getState().contacts?.contacts;
  if (arr === lastArr) return;
  lastArr = arr;
  const now = new Map(personContacts().map(c => [c.id, c]));
  for (const [id, c] of now) if (!lastContacts.has(id)) connectionOf(c.instanceId)?.request('people.set', { person: c.accountId, kind: 'contact', on: true, name: c.name || null, handle: c.handle || null }).catch(() => {});
  for (const [id, c] of lastContacts) if (!now.has(id)) connectionOf(c.instanceId)?.request('people.set', { person: c.accountId, kind: 'contact', on: false }).catch(() => {});
  lastContacts = now;
}
function onBlocks() {
  if (applying) return;
  const list = blockedList();
  const now = new Set(list.map(b => b.key));
  for (const b of list) if (!lastBlocked.has(b.key) && b.instanceId) connectionOf(b.instanceId)?.request('people.set', { person: b.accountId, kind: 'blocked', on: true, name: b.name || null, handle: b.handle || null }).catch(() => {});
  for (const k of lastBlocked) {
    if (now.has(k)) continue;
    const [, instanceId, accountId] = k.split(':');
    if (instanceId && instanceId !== '-') connectionOf(instanceId)?.request('people.set', { person: accountId, kind: 'blocked', on: false }).catch(() => {});
  }
  lastBlocked = now;
}

// ── who may reach you ──
function setReachHere(instanceId, r) { reach.set(instanceId, { rooms: r.rooms || 'everyone', calls: r.calls || 'everyone' }); reachSubs.forEach(f => { try { f(); } catch { /* */ } }); }
export const reachOf = (instanceId) => reach.get(instanceId) || null;
export const onReach = (f) => { reachSubs.add(f); return () => reachSubs.delete(f); };
export async function loadReach(instanceId) {
  const res = await connectionOf(instanceId)?.request('people.list', {}).catch(() => null);
  if (res?.reach) setReachHere(instanceId, res.reach);
  return reachOf(instanceId);
}
/**
 * Shown at once (round 84: choosing waited for the host's answer — a long delay), then sent; put
 * back as it was if the host refuses. Choices made quickly one after another go in order.
 */
let reachQueue = Promise.resolve();
export function setReach(instanceId, patch) {
  const before = reachOf(instanceId);
  setReachHere(instanceId, { ...(before || {}), ...patch });
  const run = reachQueue.then(async () => {
    const c = connectionOf(instanceId);
    if (!c) throw Object.assign(new Error('not connected'), { code: 'network' });
    const res = await c.request('reach.set', patch);
    if (res?.reach) setReachHere(instanceId, res.reach);
    return res?.reach;
  });
  reachQueue = run.catch(() => {});
  return run.catch((e) => { if (before) setReachHere(instanceId, before); throw e; });
}

export function configurePeopleSync(store) {
  storeRef = store;
  lastContacts = new Map(personContacts().map(c => [c.id, c]));
  lastBlocked = new Set(blockedList().map(b => b.key));
  onServerEvent(onRemote);
  store.subscribe?.(onLocal);
  onPeoplePrefs(onBlocks);
}
