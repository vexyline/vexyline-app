/**
 * ROOM SYNC — a room on this phone kept in step with a room on a Vexyline
 * server (roadmap step 1, docs/plans/server.md phase 1).
 *
 *   enableSync(localRoomId, instanceId)   the room goes to the server (made if
 *                                         needed — idempotent on the local id),
 *                                         its history is uploaded, then followed
 *   disableSync(localRoomId)              stop (the server keeps its copy)
 *   configureRoomSync(store)              at start: listen both ways
 *
 * OUT (this phone → server), from messageStore.onChange:
 *   a new or changed message → message.send (idempotent on its client id),
 *   then message.edit when its content changes (with the version the server
 *   gave — a stale one is re-read and retried once); removed → message.delete.
 *   Streaming replies are sent once finished (changes settle 800 ms first).
 *   A room renamed or deleted here → room.update / room.delete.
 * IN (server → this phone), from onServerEvent:
 *   message.created / updated → the local message (by its client id), placed
 *   at the time it was WRITTEN; message.deleted → removed; room.created on
 *   another device → a local room; room.updated / deleted → follow.
 *
 * SERVER ROOMS (rooms of a server — serverSync.js adds them): the same, with
 * other people's messages (isOwn by author account, their names), and a
 * room removed here stays on the server (it belongs to the server; it
 * comes back on the next list — deleting for everyone is a server action).
 *
 * What travels is the message's content (text, who, when, attachment
 * references) — never local file paths. Bookkeeping (server id, version,
 * content hash per local message) is in one JSON file.
 */
import { hostStepsOf, hostWorking } from './hostSteps';
import { t as tx } from '../../i18n';
import { File, Directory, Paths } from 'expo-file-system';
import { messageStore } from '../../db/store';
import { updateRoomMeta, addRoom, addRooms, deleteRoom, markRoomRead as markReadHere } from '../../store/slices/roomsSlice';
import { connectionOf, onServerEvent, statusOf } from './instances';
import { ServerError } from './protocol';
import { Platform } from 'react-native';
import { uploadFile, localFile } from './blobs';
import * as E2E from '../e2e/e2e';
import { entryOf, copyOf, entryHere } from './sharedEntry';
import { isLocalFile, localFileThere } from '../../utils/localUri';
import { isBlocked } from '../../features/people/peoplePrefs';
import { setTyping, stopTyping } from '../../features/room/typingStore';
import { alertMessage } from '../notify/messageAlerts';
import { setRoomCall, setRead, roomCall, currentCall } from '../calls/callStore';
import { onCallSignal, onCallChanged } from '../calls/callSignals';

const SETTLE_MS = 800;
let storeRef = null;
let book = { msgs: {} };          // localMessageId → { sid, v, h }
let applyingRemote = false;       // changes we make FROM the server are not sent back
const timers = new Map();
const firstSend = new Set();      // messages whose first send is on its way (never postponed)
const changedSince = new Set();   // …and changed meanwhile
let lastRooms = new Map();        // synced local room id → title (to notice renames / deletes)
let lastSync = new Map();         // synced local room id → its sync link

// ── bookkeeping ─────────────────────────────────────────────────────────
const bookFile = () => new File(Paths.document, 'room-sync.json');
async function loadBook() {
  try { const f = bookFile(); if (f.exists) book = { msgs: {}, ...JSON.parse(await f.text()) }; } catch { book = { msgs: {} }; }
}
let saveTimer = null;
/** Messages on their way to the host now (round 46 B2): a spinner, not the "not synced" cloud. */
const pushing = new Set();
const syncSubs = new Set();
const subscribeSync = (l) => { syncSubs.add(l); return () => syncSubs.delete(l); };
/**
 * A message's seq on the host, live (round 45 M7): its bubble re-renders only
 * when ITS value changes (null → a seq), not on every message synced.
 */
export function useHostSeq(localMsgId) {
  // eslint-disable-next-line global-require
  const { useSyncExternalStore } = require('react');
  return useSyncExternalStore(subscribeSync, () => (localMsgId ? hostSeqOf(localMsgId) : null));
}
/** The same, with 'sending' while it is on its way (the bubble's mark). */
export function useSendState(localMsgId) {
  // eslint-disable-next-line global-require
  const { useSyncExternalStore } = require('react');
  return useSyncExternalStore(subscribeSync, () => (localMsgId ? sendStateOf(localMsgId) : null));
}
// Batched (round 50): every bubble listens — one call per message change re-rendered them all, and
// a room writing to a host that was away froze.
let syncedTimer = null;
const syncedNow = () => {
  if (syncedTimer) return;
  syncedTimer = setTimeout(() => { syncedTimer = null; syncSubs.forEach((l) => { try { l(); } catch { /* */ } }); }, 60);
};
// Waiting in the connection's outbox for a host that is away: sent once it is back (round 50).
const queued = new Set();
function saveBook() {
  syncedNow();   // a "not synced" mark may go (round 45 M7)
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { const f = bookFile(); if (!f.exists) f.create(); f.write(JSON.stringify(book)); } catch { /* next time */ } }, 300);
}

/** JSON with sorted keys: the server stores bodies with sorted keys, so the
 *  same content must hash the same on both sides. */
export function canon(v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return JSON.stringify(v === undefined ? null : v);
}
const bodyHash = (b) => hashOf(canon(b || {}));

/** A short stable hash of a string (djb2) — "did the content change?". */
export function hashOf(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// ── mapping ─────────────────────────────────────────────────────────────
const rooms = () => storeRef?.getState().rooms?.rooms || [];
const localRoom = (id) => rooms().find(r => r.id === id) || null;
const instanceOf = (id) => storeRef?.getState().instances?.list?.find(x => x.id === id) || null;
export const roomForServer = (instanceId, serverRoomId) => rooms().find(r => r.sync?.instanceId === instanceId && r.sync?.roomId === serverRoomId) || null;

/** Attachments whose FILE travels (uploaded as a blob). */
export const MEDIA = new Set(['image', 'video', 'audio', 'file']);

/** What a message is, on the wire. References only — no device paths (files go as blobs). */
export function toBody(m, blobOf = () => null) {
  const attachments = (m.attachments || []).map((a) => {
    const blob = a.blob || (a.uri ? blobOf(a.uri) : null);
    return {
      type: a.type, artifactId: a.artifactId || null, title: a.title || null, mime: a.mime || null, ...(a.serverId ? { serverId: a.serverId } : {}),
      width: a.width || null, height: a.height || null, durationMillis: a.durationMillis || null,
      // A voice message (round 80): drawn as one line with its wave on every device.
      ...(a.voiceNote ? { voiceNote: true } : {}),
      // A file an assistant made (round 82): its name and place in the workspace — without them it
      // arrived on the other devices as a nameless file, and the room crashed on it.
      ...(a.type === 'file' ? { name: a.name || null, path: a.path || null } : {}),
      ...(blob ? { blob: { hash: blob.hash, size: blob.size, mime: blob.mime } } : {}),
      // An attached / forwarded entry's TEXT (round 51): the host's assistant and the room's other
      // members get what it says, not only its title.
      ...(a.excerpt ? { excerpt: String(a.excerpt).slice(0, 20000) } : {}),
      // The entry itself (round 120): its file (sealed in an encrypted room), so others can open it.
      ...(a.entry?.blob?.hash ? { entry: a.entry } : {}),
    };
  });
  return {
    text: m.originalText || '',
    role: m.role || 'user',
    userId: m.userId || null,
    displayName: m.displayName || null,
    assistantId: m.assistantId || null,
    avatarColor: m.avatarColor || null,
    sourceLang: m.sourceLang || null,
    createdAt: m.createdAt || null,
    ...(attachments.length ? { attachments } : {}),
    // Server assistants this sender's phone answers with their own provider (round 39).
    ...(Array.isArray(m.selfAnswer) && m.selfAnswer.length ? { selfAnswer: m.selfAnswer.slice(0, 5) } : {}),
    // Said in a call (round 92): written down by speech to text — which model, which language.
    ...(m.transcript && typeof m.transcript === 'object' ? { transcript: transcriptOf(m.transcript) } : {}),
    // Round 122: a goal's check line ("⏱ Test goal") — the host's assistants never answer it.
    ...(m.goalCheck ? { goalCheck: true } : {}),
  };
}

/** What a call's spoken line keeps about how it was written down. Pure. */
export function transcriptOf(t) {
  const s = (v, n = 80) => (typeof v === 'string' && v ? v.slice(0, n) : null);
  return { call: true, model: s(t.model), provider: s(t.provider), lang: s(t.lang, 12) };
}

/** Names of server accounts (serverSync fills it from server.members). */
const names = new Map();
export function rememberName(accountId, name) { if (accountId && name) names.set(accountId, name); }
export const nameOf = (accountId) => names.get(accountId) || null;

/**
 * A server message → the local message (its id is the writer's client id).
 * ctx.accountId: this phone's account there — a message by another account
 * is someone else's (their name, never "own"); without it (older callers)
 * every non-assistant message is own, as in a personal room.
 */
export function fromServer(m, roomId, ctx = {}) {
  const b = m.body || {};
  const id = m.clientMessageId;
  // A visitor of your app or website (round 91, "visitor bubbles for devs"): the host keeps it under
  // the key's owner, but it is THEIR message — their bubble and name, never yours.
  const visitor = b.api && typeof b.api === 'object' && b.role !== 'assistant';
  if (visitor) {
    const vid = `visitor:${b.api.key || 'key'}:${b.api.user || 'anon'}`;
    return {
      id, clientMessageId: id, roomId, role: 'user', isOwn: false, userId: vid, visitor: true,
      displayName: b.displayName || b.api.name || 'Visitor', assistantId: null, avatarColor: null, sourceLang: b.sourceLang || null,
      originalText: b.text || '', createdAt: b.createdAt || m.createdAt,
      attachments: Array.isArray(b.attachments) ? b.attachments : undefined, isTranslating: false, translations: {},
    };
  }
  const other = !!(ctx.accountId && m.authorId && m.authorId !== ctx.accountId);
  return {
    id, clientMessageId: id, roomId,
    role: b.role || 'user', isOwn: !other && b.role !== 'assistant',
    // Mine (round 78): my ACCOUNT, whatever device wrote it — the writing device's own local id made
    // my messages from another device (or from before signing in again) look like someone else's,
    // and the participants bar showed me several times.
    userId: other ? m.authorId : (b.role !== 'assistant' && ctx.accountId ? ctx.accountId : (b.userId || null)),
    // Someone else: the server's member list first (their account), then what the message says.
    displayName: (other && b.role !== 'assistant' ? names.get(m.authorId) : null) || b.displayName || (other ? names.get(m.authorId) || null : null),
    assistantId: b.assistantId || null,
    avatarColor: b.avatarColor || null, sourceLang: b.sourceLang || null,
    originalText: b.text || '', createdAt: b.createdAt || m.createdAt,
    ...(b.answeredOn ? { answeredOn: b.answeredOn } : {}),
    // A host reply (round 43 A1): its steps and info ("work"), or its words only ("person").
    ...(Array.isArray(b.steps) && b.style !== 'person' ? { steps: hostStepsOf(b.steps) } : {}),
    ...(b.info && b.style !== 'person' ? { hostInfo: b.info } : {}),
    // Entries the host reply made (round 45 C3): cards in the bubble, as on the phone.
    ...(Array.isArray(b.artifactIds) && b.artifactIds.length ? { artifactIds: b.artifactIds.map(String).slice(0, 12) } : {}),
    ...(b.style ? { hostStyle: b.style } : {}),
    // Still working, with steps: the bubble's live state (its last step spins).
    // From the first moment (round 44 H1): its bubble shows it working, like a phone reply.
    // …and cleared explicitly once it is done (round 45 C5): a merge kept the old spinner.
    ...(b.answeredOn === 'host' ? { activity: b.streaming === true && b.style === 'work' ? hostWorking() : null, streaming: b.streaming === true } : {}),
    attachments: Array.isArray(b.attachments) ? b.attachments : undefined,
    selfAnswer: Array.isArray(b.selfAnswer) ? b.selfAnswer : undefined,
    ...(b.transcript && typeof b.transcript === 'object' ? { transcript: transcriptOf(b.transcript) } : {}),
    isTranslating: false, translations: {},
  };
}

/** Not yet worth sending: a reply still being written, a side reply, nothing at all. */
const notFinal = (m) => !m || m.ephemeral || (m.role === 'assistant' && m.isTranslating && !m.originalText) || (!m.originalText && !m.attachments?.length);

// ── OUT ─────────────────────────────────────────────────────────────────
/** Attached / forwarded text entries with their text (round 51), at most 20 000 characters each. */
async function withExcerpts(list) {
  if (!Array.isArray(list) || !list.some(a => a?.type === 'artifact' && a.artifactId)) return list;
  const arts = storeRef?.getState().notebook?.artifacts || [];
  // eslint-disable-next-line global-require
  const { artifactPlainText } = require('../../features/notebook/plainText');
  return Promise.all(list.map(async (a) => {
    if (a?.type !== 'artifact' || !a.artifactId || a.excerpt) return a;
    const art = arts.find(x => x.id === a.artifactId);
    if (!art) return a;
    try { const { text } = await artifactPlainText(art, { colors: {} }); return text ? { ...a, excerpt: text.slice(0, 20000) } : a; } catch { return a; }
  }));
}

/**
 * A file for an ENCRYPTED room (round 96): its bytes sealed with a key of its own, the ciphertext
 * uploaded. → { hash, size, mime, seal: { k, n }, plainMime } — the seal goes inside the message.
 */
async function uploadSealed(instanceId, uri, mime) {
  // Round 120: once per file and host — it was sealed (new key, new bytes) and uploaded again on
  // every send of the message, which then changed and was edited each time.
  const ck = `${instanceId}|${uri}`;
  const kept = book.sealed?.[ck];
  if (kept?.hash && kept.seal) return { ...kept, plainMime: kept.plainMime || mime || null };
  let bytes;
  if (/^(blob|data):/i.test(uri)) bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer());
  else bytes = await new File(uri).bytes();
  const sealed = E2E.sealFileBytes(bytes);
  const tmp = new File(Paths.cache, `sealed-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
  tmp.create(); tmp.write(sealed.data);
  try {
    const blob = await uploadFile(instanceId, tmp.uri, 'application/octet-stream', { stamp: sealed.nonce });
    const out = { ...blob, seal: { k: sealed.key, n: sealed.nonce }, plainMime: mime || null };
    // Kept on this device only (like the opened file itself): the key never goes anywhere but inside the sealed message.
    book.sealed = { ...(book.sealed || {}), [ck]: out };
    saveBook();
    return out;
  } finally { try { tmp.delete(); } catch { /* cache */ } }
}

/** A sealed file from the host → opened here, kept under its hash (round 96). */
async function openSealed(instanceId, blob, mime) {
  const dir = new Directory(Paths.document, 'synced');
  if (!dir.exists) dir.create();
  const ext = String(mime || '').split('/')[1]?.replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin';
  const out = new File(dir, `${blob.hash}.open.${ext}`);
  if (out.exists) return out.uri;
  const cipherUri = await localFile(instanceId, { hash: blob.hash, size: blob.size, mime: 'application/octet-stream' });
  const data = await new File(cipherUri).bytes();
  out.create(); out.write(E2E.openFileBytes(data, blob.seal.k, blob.seal.n));
  try { new File(cipherUri).delete(); } catch { /* cache */ }
  return out.uri;
}

/**
 * A Library entry for a room (round 120): written entries as JSON, files as themselves; sealed in an
 * encrypted room. → { type, kind, blob: { hash, size, mime, seal? } } | null.
 */
async function uploadEntry(instanceId, art, secret) {
  const what = entryOf(art);
  if (!what) return null;
  let uri; let mime;
  if (what.kind === 'file') {
    uri = /^(file|content|blob|data|https?):/i.test(what.uri) ? what.uri : `file://${what.uri}`;
    if (/^https?:/i.test(uri) && !isLocalFile(uri)) return null;
    mime = what.mime || mimeFor(art.type);
  } else {
    const text = JSON.stringify(what.json);
    const dir = new Directory(Paths.cache, 'room-entries');
    if (!dir.exists) dir.create();
    const f = new File(dir, `${String(art.id).replace(/[^\w-]/g, '_')}-${hashOf(text)}.json`);
    if (!f.exists) { f.create(); f.write(text); }
    uri = f.uri; mime = 'application/json';
  }
  const b = secret ? await uploadSealed(instanceId, uri, mime) : await uploadFile(instanceId, uri, mime);
  return { type: art.type || 'document', kind: what.kind, blob: { hash: b.hash, size: b.size, mime: secret ? mime : (b.mime || mime), ...(b.seal ? { seal: b.seal } : {}) } };
}

/**
 * Open an entry someone sent in this room (round 120): it becomes an entry of your Library — a copy,
 * found again on the next tap. From an encrypted room it stays on this device. → its id here.
 */
export async function openSharedEntry(localRoomId, a, { newId } = {}) {
  const st = storeRef?.getState();
  const room = localRoom(localRoomId);
  const here = entryHere(st?.notebook?.artifacts, localRoomId, a);
  if (here) return here.id;
  const instanceId = room?.sync?.instanceId;
  let json = null; let uri = null;
  if (a?.entry?.blob?.hash && instanceId) {
    const blob = a.entry.blob;
    const file = blob.seal ? await openSealed(instanceId, blob, blob.mime) : await localFile(instanceId, blob);
    if (a.entry.kind === 'json') json = JSON.parse(await new File(file).text());
    else uri = file;
  }
  // eslint-disable-next-line global-require
  const { addArtifact } = require('../../store/slices/notebookSlice');
  const id = newId ? newId() : `shared_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  storeRef.dispatch(addArtifact(copyOf(a, { json, uri }, { id, roomId: localRoomId, e2e: room?.e2e === true })));
  return id;
}

// history (round 122): the room's past going up as it starts syncing — the host answers none of it.
async function push(localRoomId, msgId, { history = false } = {}) {
  const room = localRoom(localRoomId);
  const c = room?.sync && connectionOf(room.sync.instanceId);
  if (!c) return;
  const m = await messageStore.get(localRoomId, msgId);
  if (notFinal(m)) return;
  // Round 96 — an ENCRYPTED room: its key here first; every file goes sealed with its own key.
  const secret = room.e2e === true;
  if (secret && !E2E.roomReady(room.sync.instanceId, room.sync.roomId)) {
    try { await E2E.prepareRoom(room.sync.instanceId, room.sync.roomId); } catch { /* below */ }
    if (!E2E.roomReady(room.sync.instanceId, room.sync.roomId)) return;   // no key yet: waits (not sent)
  }
  // Files first: each one up once (cached), so the message can name it.
  const blobs = {};
  for (const a of m.attachments || []) {
    // Any file on this device (file://, content://, a bare path) — round 64: a forwarded Library
    // picture is not always a file:// path.
    // A photo picked IN THE BROWSER is a blob: / data: address (round 87: it was skipped, so the host's
    // assistant "had no photos" and other devices got none) — the web's upload reads those too.
    // Round 88: the web app's own files are https://<site>/__vxfs/… addresses — uploaded like a phone's files.
    if (!MEDIA.has(a.type) || !a.uri || a.blob || (/^https?:/i.test(a.uri) && !isLocalFile(a.uri)) || (Platform.OS !== 'web' && /^(data|blob):/i.test(a.uri))) continue;
    const uri = a.uri.startsWith('/') ? `file://${a.uri}` : a.uri;
    try { blobs[a.uri] = secret ? await uploadSealed(room.sync.instanceId, uri, a.mime || mimeFor(a.type)) : await uploadFile(room.sync.instanceId, uri, a.mime || mimeFor(a.type)); }
    catch (e) {
      // Round 64: never send a picture without its file (the others saw a black square for good).
      // It stays "not sent" and goes with its file on the next try (tap the cloud, or reconnect).
      console.warn('[sync] file', e?.message);
      return;
    }
  }
  // Entries going with it: their text, read here (the host has no copy of this phone's Library) —
  // and a Library PICTURE goes with its file (round 87: the host's assistant could not look at it).
  const arts = storeRef?.getState().notebook?.artifacts || [];
  const withFiles = await Promise.all((m.attachments || []).map(async (a) => {
    if (a?.type !== 'artifact' || a.blob || secret) return a;   // encrypted: an entry goes as its text only
    const art = arts.find(x => x.id === a.artifactId);
    if (!art || art.type !== 'image' || !art.uri || (/^https?:/i.test(art.uri) && !isLocalFile(art.uri))) return a;
    try { return { ...a, mime: a.mime || art.mime || 'image/jpeg', blob: await uploadFile(room.sync.instanceId, art.uri.startsWith('/') ? `file://${art.uri}` : art.uri, art.mime || 'image/jpeg') }; }
    catch { return a; }
  }));
  // Round 120: the entry itself goes too — others had only its excerpt ("Document deleted" on their side).
  const withEntries = await Promise.all(withFiles.map(async (a) => {
    if (a?.type !== 'artifact' || !a.artifactId || a.serverId || a.entry) return a;
    const art = arts.find(x => x.id === a.artifactId);
    try { const entry = art ? await uploadEntry(room.sync.instanceId, art, secret) : null; return entry ? { ...a, entry } : a; }
    catch (e) { console.warn('[sync] entry', e?.message); return a; }
  }));
  const withText = { ...m, attachments: await withExcerpts(withEntries) };
  const body = toBody(withText, (uri) => blobs[uri] || null);
  if (history) body.history = true;
  if (secret && body.attachments) {
    // Each sealed file's key travels INSIDE the encrypted message.
    body.attachments = body.attachments.map((a) => {
      const sealed = Object.values(blobs).find(b => b?.hash && b.hash === a.blob?.hash && b.seal);
      return sealed ? { ...a, mime: a.mime || sealed.plainMime || null, blob: { ...a.blob, seal: sealed.seal } } : a;
    });
  }
  if (body.role === 'user') {
    // Others see who wrote it: your ACCOUNT on that host — never this phone's
    // local name ("Guest" when not signed in to the app) — round 38 B11.
    const inst = instanceOf(room.sync.instanceId);
    const name = inst?.displayName || (inst?.handle ? `@${inst.handle}` : null);
    if (name) body.displayName = name;
  }
  const h = bodyHash(body);
  const rec = book.msgs[m.id];
  if (rec && rec.h === h) return;
  // What goes to the host: the body itself, or (encrypted) its ciphertext. The bookkeeping keeps
  // the hash of what it SAYS, so the same words are not sent again.
  let wire = secret ? E2E.sealBody(room.sync.instanceId, room.sync.roomId, body) : body;
  if (!wire) return;
  try {
    if (!rec) {
      // Already on its way (or waiting for the host): not a second time.
      if (pushing.has(m.id) || queued.has(m.id)) return;
      // The host is away (round 50): no spinner for minutes — it waits in the outbox, marked
      // "not sent" (tap it to try again), and goes the moment the host is back.
      const away = statusOf(room.sync.instanceId)?.status !== 'online';
      (away ? queued : pushing).add(m.id); syncedNow();
      let s;
      try {
        try { s = await c.send(room.sync.roomId, m.clientMessageId || m.id, wire); }
        catch (e) {
          // Round 97: the room's key changed, or someone left and a new key is due — the keys are
          // read again (the new one made here when needed) and the message is sealed again, once.
          if (!secret || !E2E.needsNewKey(e)) throw e;
          await E2E.prepareRoom(room.sync.instanceId, room.sync.roomId);
          wire = E2E.sealBody(room.sync.instanceId, room.sync.roomId, body);
          if (!wire) throw e;
          s = await c.send(room.sync.roomId, m.clientMessageId || m.id, wire);
        }
      } finally { pushing.delete(m.id); queued.delete(m.id); }
      book.msgs[m.id] = { sid: s.id, v: s.version, q: s.seq, h: secret ? bodyHash(E2E.openBody(room.sync.instanceId, room.sync.roomId, s.body) || body) : bodyHash(s.body) };
      saveBook();
      if (book.msgs[m.id].h !== h) await push(localRoomId, msgId);   // it changed while waiting (or a replay of an older text)
      return;
    }
    await edit(c, room, m.id, rec, wire, h);
  } catch (e) { if (!(e instanceof ServerError && e.code === 'network')) console.warn('[sync] out', e?.message); }
}

async function edit(c, room, localId, rec, body, h, retried = false) {
  try {
    const r = await c.request('message.edit', { room: room.sync.roomId, message: rec.sid, body, version: rec.v });
    book.msgs[localId] = { sid: r.message.id, v: r.message.version, q: r.message.seq, h };
    saveBook();
  } catch (e) {
    // Changed elsewhere since: take the current version and try once more (this device's text wins — it is the newest act).
    if (e?.code === 'conflict' && !retried && e.params?.current) {
      await edit(c, room, localId, { ...rec, v: Number(e.params.current) }, body, h, true);
    } else throw e;
  }
}

async function pushRemove(localRoomId, ids) {
  const room = localRoom(localRoomId);
  const c = room?.sync && connectionOf(room.sync.instanceId);
  for (const id of ids) {
    const rec = book.msgs[id];
    if (!rec) continue;
    delete book.msgs[id];
    saveBook();
    if (c) c.request('message.delete', { room: room.sync.roomId, message: rec.sid }).catch(() => {});
  }
}

function onLocalChange(kind, roomId, ids) {
  if (applyingRemote || !localRoom(roomId)?.sync) return;
  if (kind === 'remove') { pushRemove(roomId, ids); return; }
  for (const id of ids) {
    const key = `${roomId}|${id}`;
    // A NEW message goes at once (round 59). Its first changes — the translation starting,
    // a patch a moment after it was added — used to restart the wait at 800 ms each time, so
    // others got a message only after its translation had finished (seconds). The first send
    // is never postponed; later changes follow as edits once they settle.
    if (kind !== 'add' && firstSend.has(key)) { changedSince.add(key); continue; }
    clearTimeout(timers.get(key));
    if (kind === 'add') firstSend.add(key);
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      const first = firstSend.delete(key);
      const again = changedSince.delete(key);
      const sent = push(roomId, id);
      // What changed while the first send waited goes after it has settled.
      if (first && again) Promise.resolve(sent).finally(() => onLocalChange('update', roomId, [id]));
    }, kind === 'add' ? 30 : SETTLE_MS));
  }
}

/** A server room's look as the room list draws it (round 43 U4). */
export const lookOf = (r) => ({ avatarIcon: r?.icon || null, avatarColor: r?.color || null });
/** When the room's assistants answer, as its host says (round 85): 'mention' | 'all' | null. */
export const listenOf = (r) => (r?.listen === 'mention' || r?.listen === 'all' ? r.listen : null);
const lookKey = (l) => `${l.avatarIcon || ''}|${l.avatarColor || ''}`;
const lastLook = new Map();

/** Rooms renamed or deleted on this phone. */
const lastAssistants = new Map();

// ── a room's assistants, from its host (round 190) ──────────────────────
// "I click on assistant entities in the entity bar and it shows 0 rooms for each assistant even though
// there are rooms where this assistant is present": a room that came from another device (the web app,
// a new phone) had no assistants of its own — the host kept them (room.assistants) but never said.
// Now the host sends them with the room (absent: never set; [] taken off) and on every change.
const idsOf = (room) => room?.assistantIds || (room?.assistantId ? [room.assistantId] : []);
/** Rooms whose list of assistants did not reach the host yet (offline): theirs wins at the next connect. */
const assistantsPending = new Set();
/**
 * What a local room becomes when its host names its assistants — as adding / removing them here does
 * (useRoomActions). null: nothing changes (the same ones, in any order). Pure — tested.
 */
export function assistantChanges(room, hostIds) {
  if (!Array.isArray(hostIds)) return null;
  const ids = [...new Set(hostIds.filter(x => typeof x === 'string' && x))];
  const had = idsOf(room);
  if (had.length === ids.length && had.every(x => ids.includes(x))) return null;
  const gone = new Set(had.filter(x => !ids.includes(x)));
  return {
    assistantIds: ids,
    assistantId: room?.assistantId && ids.includes(room.assistantId) ? room.assistantId : (ids[0] || null),
    isAssistantRoom: ids.length > 0,
    participantIds: [...new Set([...(room?.participantIds || []).filter(x => !gone.has(x)), ...ids])],
  };
}
/** The host's word on a room's assistants (a room list, room.updated, a server's rooms). */
function hostAssistants(room, r) {
  // Encrypted: its assistants are this device's (round 96). Someone else's room: theirs, not yours.
  if (!room || room.e2e || room.guestOf || !r) return;
  if (r.assistants == null) {
    // Never told (made by an older app, or before round 190): a device that has them tells the host.
    if (idsOf(room).length && (!room.serverId || manages(room.serverId))) syncRoomAssistants(room.id);
    return;
  }
  if (assistantsPending.has(room.id)) { syncRoomAssistants(room.id); return; }
  const changes = assistantChanges(room, r.assistants);
  if (!changes) return;
  lastAssistants.set(room.id, changes.assistantIds.join(','));
  remote(() => storeRef.dispatch(updateRoomMeta({ roomId: room.id, changes })));
}
/** A new local room from the host: its assistants with it (nothing to send back). */
function withHostAssistants(localId, r, { guest = false } = {}) {
  if (guest || r?.kind === 'e2e' || !Array.isArray(r?.assistants) || !r.assistants.length) return {};
  const changes = assistantChanges({}, r.assistants);
  if (!changes) return {};
  lastAssistants.set(localId, changes.assistantIds.join(','));
  return changes;
}

// Round 190: an assistant that WRITES in a room counts as one of its own in the Rooms list's filter, on
// every device (RoomScreen kept them only for a room opened on that device). Local only — the host's
// list (who answers there) does not change.
const seenSoon = new Map();   // local room → assistant ids
let seenTimer = null;
function noteAssistant(room, local) {
  const aid = local?.role === 'assistant' ? local.assistantId : null;
  if (!aid || idsOf(room).includes(aid) || (room.seenAssistantIds || []).includes(aid)) return;
  if (!seenSoon.has(room.id)) seenSoon.set(room.id, new Set());
  seenSoon.get(room.id).add(aid);
  if (!seenTimer) seenTimer = setTimeout(flushSeen, 400);
}
function flushSeen() {
  seenTimer = null;
  const all = [...seenSoon]; seenSoon.clear();
  remote(() => {
    for (const [id, add] of all) {
      const had = localRoom(id)?.seenAssistantIds || [];
      const more = [...add].filter(x => !had.includes(x));
      if (more.length) storeRef.dispatch(updateRoomMeta({ roomId: id, changes: { seenAssistantIds: [...had, ...more].slice(-20) } }));
    }
  });
}
const manages = (serverId) => {
  const sv = (storeRef?.getState().contacts?.servers || []).find(x => x.id === serverId);
  return !!sv && (sv.isOwner || (sv.perms || []).includes('ADMINISTRATOR') || (sv.perms || []).includes('MANAGE_ROOMS'));
};
function onStoreChange() {
  if (applyingRemote) return;
  const now = new Map(rooms().filter(r => r.sync).map(r => [r.id, r]));
  for (const [id, title] of lastRooms) {
    const r = now.get(id);
    const was = lastSync.get(id);
    // Deleted here: a personal room goes on the host too; a server's room only with the right to
    // manage rooms — then for every member (the host tells them). Otherwise it is only hidden here.
    if (!r && was && (!was.serverId || manages(was.serverId))) connectionOf(was.instanceId)?.request('room.delete', { room: was.roomId }).catch(() => {});
    else if (r && r.title !== title && r.e2e && !r.sync.serverId) {
      // Encrypted: the name goes sealed — the host never sees it.
      const sealed = E2E.sealMeta(r.sync.instanceId, r.sync.roomId, { title: r.title || '' });
      if (sealed) connectionOf(r.sync.instanceId)?.request('room.meta', { room: r.sync.roomId, sealed }).catch(() => {});
    } else if (r && r.title !== title) connectionOf(r.sync.instanceId)?.request('room.update', { room: r.sync.roomId, title: r.title }).catch(() => {});
  }
  // A server room's icon / colour changed here → every member sees it (with the right to manage rooms).
  for (const [id, r] of now) {
    if (!r.serverId) continue;
    const k = lookKey({ avatarIcon: r.avatarIcon, avatarColor: /^#[0-9a-f]{6}$/i.test(r.avatarColor || '') ? r.avatarColor : null });
    if (lastLook.has(id) && lastLook.get(id) !== k && manages(r.serverId)) {
      const [icon, color] = k.split('|');
      connectionOf(r.sync.instanceId)?.request('room.update', { room: r.sync.roomId, icon, color }).catch(() => {});
    }
    lastLook.set(id, k);
  }
  lastRooms = new Map([...now].map(([id, r]) => [id, r.title]));
  lastSync = new Map([...now].map(([id, r]) => [id, r.sync]));
  // The room's assistants changed → its host knows (a host assistant answers unasked when alone there).
  for (const [id, r] of now) {
    const ids = (r.assistantIds || (r.assistantId ? [r.assistantId] : [])).join(',');
    if (lastAssistants.get(id) !== ids) {
      if (lastAssistants.has(id) || ids) syncRoomAssistants(id);
      lastAssistants.set(id, ids);
    }
  }
}

// ── IN ──────────────────────────────────────────────────────────────────
// A burst of messages (a busy room, a reconnect) lands in ONE frame — one
// render of the list instead of one per message (round 38 B12).
let receiveQueue = [];
let receiveFrame = null;
const nextFrame = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16));
/**
 * Where a message from the host goes: its own time, but after every message here that the host
 * numbered before it (hostSeqOf(localId) → its host seq). Pure — tested.
 */
export function afterEarlier(loaded, hostSeqOf, hostSeq, at) {
  let floor = -Infinity;
  for (const x of loaded || []) {
    const q = hostSeqOf(x.id);
    if (q != null && Number(q) < Number(hostSeq) && x.seq > floor) floor = x.seq;
  }
  return floor >= at ? floor + 1 : at;
}

function queueReceive(roomId, local, at) {
  receiveQueue.push([roomId, local, at]);
  if (receiveFrame) return;
  receiveFrame = nextFrame(() => {
    const list = receiveQueue;
    receiveQueue = [];
    receiveFrame = null;
    remote(() => { for (const [r, m, seq] of list) messageStore.receive(r, m, { seq }); });
  });
}
const reloadTimers = new Map();
const newestAt = new Map();   // room → the newest message time seen here
const alerted = new Set();
// Who answers a server room's @mention of one of YOUR assistants that answers on
// this phone (round 38 A1) — set by services/chat/assistantTurns (no import cycle).
let mentionResponder = null;
export function setMentionResponder(fn) { mentionResponder = fn; }
function remote(fn) {
  applyingRemote = true;
  try { fn(); } finally { applyingRemote = false; }
}

// Round 115: while a sign-in's room list is read, its rooms are gathered and added in one change.
let adding = null;
function addRoomSoon(room) {
  if (adding) adding.push(room);
  else remote(() => storeRef.dispatch(addRoom(room)));
}
/** Rooms newest first (by their last activity). Pure — tested. */
export const newestFirst = (list) => [...list].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

export function onRemote(instanceId, e) {
  // Connected: rooms you were invited into while away (round 48).
  if (e.t === 'hello') {
    const c = connectionOf(instanceId);
    c?.request('room.invitedTo', {}).then((res) => {
      for (const it of res?.rooms || []) onRemote(instanceId, { t: 'room.created', d: it });
    }).catch(() => {})
      // Round 80: your OWN rooms too — a conversation started on your phone (a direct message to a
      // contact) appears on the web app and every other device of yours.
      .then(() => c?.request('room.list', {}))
      .then((res) => {
        const me = instanceOf(instanceId)?.accountId;
        // Round 115: added to the list in one change, not one per room.
        adding = [];
        try {
          for (const r of res?.rooms || []) {
            if (r.deletedAt) continue;
            // Someone else's room you are in: adopted as theirs (named after them), as an invitation would.
            const theirs = r.owner && me && r.owner !== me;
            const ownerName = theirs ? (r.people || []).find(p => p.id === r.owner)?.displayName : null;
            onRemote(instanceId, { t: 'room.created', d: { room: r, ...(theirs ? { invitedBy: r.owner, invitedByName: ownerName || '' } : {}) } });
          }
        } finally {
          const list = adding; adding = null;
          if (list.length) remote(() => storeRef.dispatch(addRooms(newestFirst(list))));
        }
        for (const r of res?.rooms || []) if (!r.deletedAt) adoptPeople(instanceId, r, me);
      })
      .catch(() => {});
    healEmptyRooms(instanceId).catch(() => {});
    // Round 80: what you read on another device is read here (once the catch-up has arrived).
    c?.request('room.myReads', {}).then((res) => {
      const reads = res?.reads || [];
      for (const ms of [3000, 12000]) setTimeout(() => { for (const it of reads) applyMyRead(instanceId, it.room, Number(it.seq) || 0); }, ms);
    }).catch(() => {});
    return;
  }
  if (e.t === 'room.created') {
    const r = e.d?.room;
    if (!r) return;
    const known = roomForServer(instanceId, r.id);
    if (known) { hostAssistants(known, r); return; }
    // Round 96: an encrypted room comes only to a device that holds the keys (after the recovery
    // phrase it comes — see adoptLockedRooms).
    if (r.kind === 'e2e') {
      if (!E2E.hasIdentity(instanceId)) { E2E.loadIdentity(instanceId).then((id) => { if (id) onRemote(instanceId, e); }).catch(() => {}); return; }
      const now0 = new Date().toISOString();
      const localId = `sync_${r.id}`;
      addRoomSoon(({
        id: localId, title: e.d?.invitedByName || tx('e2e.roomTitle', 'Encrypted room'), isLocal: true, mode: 'live', aiMode: 'silent', e2e: true,
        createdAt: r.createdAt || now0, updatedAt: r.updatedAt || r.createdAt || now0, sync: { instanceId, roomId: r.id },
        ...(e.d?.invitedBy ? { guestOf: e.d.invitedBy } : {}),
      }));
      lastRooms.set(localId, e.d?.invitedByName || tx('e2e.roomTitle', 'Encrypted room'));
      lastSync.set(localId, { instanceId, roomId: r.id });
      E2E.prepareRoom(instanceId, r.id).then(() => {
        const meta = E2E.openMeta(instanceId, r.id, r.sealedMeta);
        if (meta?.title) { lastRooms.set(localId, meta.title); remote(() => storeRef.dispatch(updateRoomMeta({ roomId: localId, changes: { title: meta.title } }))); }
      }).catch(() => {}).finally(() => { followFromStart(instanceId, r.id, localId)?.catch(() => {}); });
      return;
    }
    // Invited into someone's room: it is named after THEM here (it carried your own name).
    if (e.d?.invitedBy) {
      const myName = instanceOf(instanceId)?.displayName;
      if (e.d.invitedByName && (!r.title || r.title === myName)) r.title = e.d.invitedByName;
      rememberName(e.d.invitedBy, e.d.invitedByName || '');
    }
    const now = new Date().toISOString();
    addRoomSoon(({
      id: `sync_${r.id}`, title: r.title, isLocal: true, mode: 'live', aiMode: 'active',
      // Its place in the list from the start (round 91): when it last had a message — "now" put every
      // adopted room on top, then each catch-up moved it down again.
      createdAt: r.createdAt || now, updatedAt: r.updatedAt || r.createdAt || now, sync: { instanceId, roomId: r.id },
      // Someone's room you were invited into (round 45 M3): theirs, you write in it.
      ...(e.d?.invitedBy ? { guestOf: e.d.invitedBy, ...lookOf(r) } : {}),
      // Round 190: its assistants, as the host keeps them.
      ...withHostAssistants(`sync_${r.id}`, r, { guest: !!e.d?.invitedBy }),
    }));
    lastRooms.set(`sync_${r.id}`, r.title);
    lastSync.set(`sync_${r.id}`, { instanceId, roomId: r.id });
    followFromStart(instanceId, r.id, `sync_${r.id}`)?.catch(() => {});
    return;
  }
  const room = e.room && roomForServer(instanceId, e.room);
  if (!room) return;
  // Calls (round 45 V1): who is in the room's call; signalling for this phone.
  if (e.t === 'call.updated') {
    const had = roomCall(room.id);
    setRoomCall(room.id, e.d?.call || null);
    // Round 137: someone joined or left the call you're in — a chime.
    if (currentCall()?.localRoomId === room.id) {
      const inst = instanceOf(instanceId);
      // eslint-disable-next-line global-require
      require('../calls/callSounds').onRosterChange(had, e.d?.call || null, inst?.accountId, inst?.deviceId);
    }
    onCallChanged(room.id, e.d?.call || null);
    // The call ended: its captions go.
    // eslint-disable-next-line global-require
    if (!e.d?.call) { try { require('../calls/captions').clearCaptions(room.id); } catch { /* */ } }
    staleCheck(room.id, e.d?.call || null);
    // An assistant rings (round 45 V2): pick up from here, wherever you are in the app.
    const ring = e.d?.call?.ring;
    if (ring && ring.at !== had?.ring?.at) ringHere(room, ring);
    // A person rings YOU (round 46 K3): pick up or decline from wherever you are.
    const me = instanceOf(instanceId)?.accountId;
    const mine = (e.d?.call?.ringing || []).find(r => r.account === me);
    const before = (had?.ringing || []).find(r => r.account === me);
    if (mine && mine.at !== before?.at) {
      const by = (e.d.call.people || []).find(p => p.account === mine.by);
      personRings(room, by?.name || names.get(mine.by) || '');
    }
    // It stopped ringing (picked up, declined, timed out, the caller left): the ringtone stops.
    if (!mine && !ring) ringtone().stopRinging(room.id);
    return;
  }
  if (e.t === 'call.signal') { onCallSignal(room.id, e.d); return; }
  // Live captions (round 86): a line of someone else's words in this call.
  if (e.t === 'call.caption') {
    // eslint-disable-next-line global-require
    try { require('../calls/captions').onCaption(room.id, e.d); } catch { /* */ }
    return;
  }
  // Muted / taken out of the call by someone allowed to (round 48 C4).
  if (e.t === 'call.moderated') {
    // eslint-disable-next-line global-require
    try { require('../calls/calls').onModerated(room.id, e.d?.action); } catch { /* */ }
    return;
  }
  // Read marks (round 45 M7).
  if (e.t === 'room.read') {
    // Round 80: read on another device of YOURS → read here too.
    if (e.d?.account && e.d.account === instanceOf(instanceId)?.accountId) { applyMyRead(instanceId, e.room, Number(e.d.seq) || 0); return; }
    if (e.d?.account) setRead(room.id, e.d.account, Number(e.d.seq) || 0);
    return;
  }
  if (e.t === 'room.typing') {
    if (e.d?.account && !isBlocked(instanceId, e.d.account)) setTyping(room.id, e.d.account, e.d.name || (e.d.handle ? `@${e.d.handle}` : '…'));
    return;
  }
  if (e.t === 'room.updated') {
    if (room.e2e) {
      const meta = E2E.openMeta(instanceId, e.room, e.d.room.sealedMeta);
      if (meta?.title && meta.title !== room.title) { lastRooms.set(room.id, meta.title); remote(() => storeRef.dispatch(updateRoomMeta({ roomId: room.id, changes: { title: meta.title } }))); }
      else lastRooms.set(room.id, room.title);
      return;
    }
    lastRooms.set(room.id, e.d.room.title);
    const look = room.serverId ? lookOf(e.d.room) : {};
    if (room.serverId) lastLook.set(room.id, lookKey(look));
    remote(() => storeRef.dispatch(updateRoomMeta({ roomId: room.id, changes: { title: e.d.room.title, ...look, listen: listenOf(e.d.room) } })));
    // Round 190: its assistants changed on another device.
    if (e.d.room.assistants != null) hostAssistants(localRoom(room.id) || room, e.d.room);
    return;
  }
  if (e.t === 'room.deleted') {
    lastRooms.delete(room.id); lastSync.delete(room.id);
    remote(() => { messageStore.forget(room.id); storeRef.dispatch(deleteRoom(room.id)); });
    return;
  }
  // Round 96: a member's device gave keys out (someone joined, or a new key) — read them, and the
  // messages that waited for them.
  if (e.t === 'room.keys') {
    if (room.e2e) E2E.prepareRoom(instanceId, e.room).then(() => { if (locked.delete(room.id)) followFromStart(instanceId, e.room, room.id)?.catch(() => {}); }).catch(() => {});
    return;
  }
  let m = e.d?.message;
  if (!m) return;
  // An encrypted room: opened here — or kept for when its key arrives.
  if (room.e2e && m.body?.e2e) {
    const opened = E2E.openBody(instanceId, e.room, m.body);
    if (!opened) {
      locked.add(room.id);
      // No key for that message's epoch here yet (a new device, keys made again, a newer key):
      // the keys are read again — at most every 10 s per room — and the room read again if they came.
      if (E2E.lookAgain(instanceId, e.room)) E2E.prepareRoom(instanceId, e.room).then(() => { if (E2E.hasEpoch(instanceId, e.room, m.body.e2e.ep) && locked.delete(room.id)) followFromStart(instanceId, e.room, room.id)?.catch(() => {}); }).catch(() => {});
      return;
    }
    m = { ...m, body: opened };
  }
  const local = fromServer(m, room.id, { accountId: instanceOf(instanceId)?.accountId });
  if (e.t !== 'message.deleted') noteAssistant(room, local);
  if (e.t === 'message.deleted') {
    delete book.msgs[local.id];
    saveBook();
    remote(() => messageStore.remove(room.id, [local.id]));
    return;
  }
  if (e.t === 'message.created' || e.t === 'message.updated') {
    // Read again after this device lost it (round 77): history — nothing rings, no assistant is asked.
    const again = rebuilding.has(room.id);
    const mine = book.msgs[local.id];
    // Known here already — unless the room is being read from its start (it may be missing here).
    if (mine && mine.sid === m.id && mine.v >= m.version && !again && !replaying.has(room.id)) return;
    // Blocked on this phone: their messages are not shown (round 36 S6).
    if (!local.isOwn && local.role !== 'assistant' && isBlocked(instanceId, m.authorId)) return;
    if (m.authorId) stopTyping(room.id, m.authorId);
    // A reply the HOST is still writing rings once, when it is finished (round 37).
    const streaming = m.body?.streaming === true;
    const hostDone = e.t === 'message.updated' && m.body?.answeredOn === 'host' && m.body?.streaming === false && !alerted.has(m.id);
    // Read on another device already (a catch-up): arrives read, and does not ring (round 90).
    const seen = readElsewhere(room.id, m.seq);
    if (seen && e.t === 'message.created') storeRef?.dispatch(markReadHere({ roomId: room.id, at: local.createdAt }));
    if (!again && !seen && ((e.t === 'message.created' && !mine && !streaming) || hostDone)) { alerted.add(m.id); alertMessage({ room, message: local, instanceId }); }
    if (!again && e.t === 'message.created' && !mine && room.serverId && local.role !== 'assistant' && Date.now() - (Date.parse(local.createdAt) || 0) < 120000) {
      setTimeout(() => { try { mentionResponder?.({ room, message: local, instanceId }); } catch { /* */ } }, 300);
    }
    book.msgs[local.id] = { sid: m.id, v: m.version, q: m.seq, h: bodyHash(m.body) };
    saveBook();
    // Round 122: never before a message the host numbered earlier — a host reply was placed ABOVE the
    // question it answers when this device's clock ran ahead of the host's (its time came first).
    const at = afterEarlier(messageStore.peek?.(room.id)?.data, (id) => book.msgs[id]?.q, m.seq, Date.parse(local.createdAt) || Date.now());
    queueReceive(room.id, local, at);
    fetchFiles(instanceId, room.id, local, at);
    // Arrived OUT OF TIME ORDER (history from another device): re-read the room once the batch
    // settles. A new message — the usual case — just lands at the bottom (round 38 B12).
    if (!newestAt.has(room.id)) {
      const top = messageStore.peek?.(room.id)?.data?.[0];
      newestAt.set(room.id, Date.parse(top?.createdAt || '') || 0);
    }
    const newest = newestAt.get(room.id) || 0;
    if (at < newest - 1000) {
      clearTimeout(reloadTimers.get(room.id));
      reloadTimers.set(room.id, setTimeout(() => { reloadTimers.delete(room.id); messageStore.reload(room.id); }, 400));
    }
    if (at > newest) newestAt.set(room.id, at);
  }
}

/**
 * SYNCED ROOMS THAT LOST THEIR MESSAGES HERE (round 77). The web app's storage could come back older
 * than the database, or the database empty (site data cleared): the room was there, how far it had
 * been read was remembered, and so it stayed EMPTY — even new messages seemed to go nowhere. On each
 * connect, a followed room with nothing stored here is read again from its start; those messages are
 * history, so nothing rings and no assistant is asked.
 */
const rebuilding = new Set();
/** Encrypted rooms with messages that waited for their key (round 96): read again once it arrives. */
const locked = new Set();
/** Followed from the start for the first time here (a room adopted again after unlinking): what the
 *  bookkeeping says was seen may be missing from this database, so it is stored again. */
const replaying = new Set();
// Round 115: the rooms a sign-in adopts are followed together — one subscribe the next tick.
const followSoon = new Map();   // instanceId → { ids: Set, done: Promise }
function followFromStart(instanceId, hostRoomId, localId) {
  const c = connectionOf(instanceId);
  if (!c) return undefined;
  if (c?.state?.seqs && c.state.seqs[hostRoomId] == null) {
    replaying.add(localId);
    setTimeout(() => replaying.delete(localId), 60000);
  }
  if (typeof c.followMany !== 'function') return c.follow(hostRoomId, 0);
  let p = followSoon.get(instanceId);
  if (!p) {
    p = { ids: new Set() };
    p.done = new Promise((res, rej) => setTimeout(() => { followSoon.delete(instanceId); c.followMany([...p.ids]).then(res, rej); }, 30));
    followSoon.set(instanceId, p);
  }
  p.ids.add(hostRoomId);
  return p.done;
}
export async function healEmptyRooms(instanceId, { connection = connectionOf(instanceId), withMessages = null } = {}) {
  if (!connection?.state?.seqs) return [];
  const have = withMessages || await (await import('../../db/messages')).roomsWithMessages();
  const empty = [];
  for (const r of rooms()) {
    if (r.sync?.instanceId !== instanceId || !r.sync.roomId) continue;
    if ((connection.state.seqs[r.sync.roomId] || 0) > 0 && !have.has(r.id)) { empty.push(r.sync.roomId); rebuilding.add(r.id); }
  }
  if (empty.length) await connection.rewind(empty);
  setTimeout(() => { for (const r of rooms()) if (r.sync?.instanceId === instanceId) rebuilding.delete(r.id); }, 60000);
  return empty;
}

const mimeFor = (type) => ({ image: 'image/jpeg', video: 'video/mp4', audio: 'audio/mp4' }[type] || 'application/octet-stream');

/**
 * A picture whose file did not arrive (round 64): the bubble asks again when it is shown —
 * a download that failed once (offline, the host busy) no longer leaves a black square for good.
 */
const refetching = new Set();
export async function refetchFiles(localRoomId, msgId) {
  const room = localRoom(localRoomId);
  if (!room?.sync || refetching.has(msgId)) return;
  refetching.add(msgId);
  try {
    const m = await messageStore.get(localRoomId, msgId);
    if (m) await fetchFiles(room.sync.instanceId, localRoomId, m, m.seq);
  } finally { setTimeout(() => refetching.delete(msgId), 15000); }
}

/** The files of a message from another device: downloaded, then shown (local uri). */
/**
 * Is this local file there (round 83)? A message kept its file's address after the file was gone (an
 * entry removed — signing out did that — or the cache cleared): it was never downloaded again, and the
 * voice message would not play. Web addresses and blob: ones count as there. Pure enough — tested.
 */
/** Is the file an attachment points to here? (round 88: the web app's own files too — see utils/localUri.) */
export function fileThere(uri) { return localFileThere(uri); }

export const needsFile = (a) => !!a?.blob?.hash && (!a.uri || !fileThere(a.uri));

async function fetchFiles(instanceId, roomId, local, seq) {
  const list = local.attachments || [];
  if (!list.some(needsFile)) return;
  const next = [];
  for (const a of list) {
    if (needsFile(a)) {
      try {
        const uri = a.blob.seal ? await openSealed(instanceId, a.blob, a.mime) : await localFile(instanceId, a.blob);
        next.push({ ...a, uri, mime: a.mime || a.blob.mime }); continue;
      } catch (e) { console.warn('[sync] download', e?.message); }
    }
    next.push(a);
  }
  remote(() => messageStore.receive(roomId, { ...local, attachments: next }, { seq }));
}

// ── typing ──────────────────────────────────────────────────────────────
const typedAt = new Map();
/** This person is typing in a synced room: told at most every 2.5 s (round 36 B5). */
export function sendTyping(localRoomId) {
  const room = localRoom(localRoomId);
  if (!room?.sync) return;
  const now = Date.now();
  if (now - (typedAt.get(localRoomId) || 0) < 2500) return;
  typedAt.set(localRoomId, now);
  connectionOf(room.sync.instanceId)?.request('room.typing', { room: room.sync.roomId }).catch(() => {});
}

/** A call this run of the app is not in, though the host lists this phone in it (round 47 K1). */
function staleCheck(localRoomId, call) {
  if (!call) return;
  // eslint-disable-next-line global-require
  try { require('../calls/calls').checkStale(localRoomId, call); } catch { /* */ }
}

/** An assistant rings (round 49: only the incoming screen — no pill behind it). */
function ringHere(room, ring) { openIncoming(room, ring?.name || ''); }

// eslint-disable-next-line global-require
const ringtone = () => require('../calls/ringtone');

let incomingWatch = null;

/** The incoming call, full screen, ringing (round 47 K5) — when the app is open. */
function openIncoming(room, caller = '') {
  // eslint-disable-next-line global-require
  const { navRef } = require('../../navigation/navRef');
  ringtone().startRinging(room.id, { hostRoomId: room.sync?.roomId || null, caller: caller || room.title || '', text: room.title || '' });
  // eslint-disable-next-line global-require
  const { AppState } = require('react-native');
  if (AppState.currentState === 'active') {
    // Just opened (round 49): the navigator may not be up yet — try again for a few seconds.
    const go = (left) => {
      if (ringtone().ringingRoom() !== room.id) return;
      if (!navRef.isReady()) { if (left > 0) setTimeout(() => go(left - 1), 400); return; }
      if (navRef.getCurrentRoute()?.name !== 'Call') navRef.navigate('Call', { roomId: room.id });
    };
    go(15);
    return;
  }
  // In the background: the screen opens when the app comes back while it still rings.
  if (!incomingWatch) {
    incomingWatch = AppState.addEventListener('change', (st) => {
      const id = ringtone().ringingRoom();
      if (st !== 'active' || !id || !navRef.isReady() || navRef.getCurrentRoute()?.name === 'Call') return;
      navRef.navigate('Call', { roomId: id });
    });
  }
}

/** Rung before the app was open (round 49): the room's call fetched, then the incoming screen. */
export function openIncomingFor(instanceId, hostRoomId, tries = 25) {
  const room = roomForServer(instanceId, hostRoomId);
  const c = connectionOf(instanceId);
  // Just started (round 50): the saved rooms may not be loaded yet — wait for them.
  if (!room || !c) { if (tries > 0) setTimeout(() => openIncomingFor(instanceId, hostRoomId, tries - 1), 400); return; }
  c.request('call.get', { room: hostRoomId }).then((r) => {
    if (!r?.call) return;
    setRoomCall(room.id, r.call);
    const me = instanceOf(instanceId)?.accountId;
    const mine = (r.call.ringing || []).find(x => x.account === me);
    if (!mine && !r.call.ring) return;
    const by = (r.call.people || []).find(p => p.account === mine?.by);
    openIncoming(room, by?.name || r.call.ring?.name || '');
  }).catch(() => {});
}

/**
 * An incoming call's notification was tapped, answered or opened full screen
 * (round 50) — `vexyline://call?room=<host room>&answer=1|ring=1`, maybe as
 * the app starts: the call screen at once (it says "connecting" until the
 * call is known), answering by itself when Answer was pressed.
 */
export function openCallLink(hostRoomId, { answer = false } = {}, tries = 30) {
  // eslint-disable-next-line global-require
  const { navRef } = require('../../navigation/navRef');
  const room = rooms().find(r => r.sync?.roomId === hostRoomId) || null;
  if (!room || !navRef.isReady()) { if (tries > 0) setTimeout(() => openCallLink(hostRoomId, { answer }, tries - 1), 300); return; }
  ringtone().silenceRinging();
  navRef.navigate('Call', { roomId: room.id, incoming: true, ...(answer ? { answer: Date.now() } : {}) });
  openIncomingFor(room.sync.instanceId, hostRoomId);
}

/** Decline pressed on the notification (round 50): now, or the ones kept while the app was closed. */
export function declineFromNotification(hostRoomId, tries = 25) {
  const room = rooms().find(r => r.sync?.roomId === hostRoomId) || null;
  const c = room && connectionOf(room.sync.instanceId);
  if (!room || !c) { if (tries > 0) setTimeout(() => declineFromNotification(hostRoomId, tries - 1), 400); return; }
  ringtone().stopRinging(room.id);
  c.request('call.decline', { room: hostRoomId }).catch(() => {});
}

/** Someone calls you: it rings, the incoming screen opens, and a pill with Pick up / Decline. */
/** A person calls you (round 49: only the incoming screen; the pill stays out). */
function personRings(room, name) { openIncoming(room, name); }

// ── people in your rooms (round 45 M3) and read marks (M7) ─────────────
/**
 * Where a message of yours stands on the host (round 45 M7): null = not
 * there yet (not synced), else its seq — read marks compare against it.
 */
export const roomIsSynced = (localRoomId) => lastSync.has(localRoomId);
/** After the recovery phrase (round 96): the encrypted rooms of this account come to this device. */
export function adoptLockedRooms(instanceId) {
  onRemote(instanceId, { t: 'hello' });
  // Round 97: encrypted rooms already here (a server's) are read again with the keys now here.
  for (const r of rooms()) {
    if (!r.e2e || r.sync?.instanceId !== instanceId) continue;
    E2E.prepareRoom(instanceId, r.sync.roomId).then(() => { locked.delete(r.id); followFromStart(instanceId, r.sync.roomId, r.id)?.catch(() => {}); }).catch(() => {});
  }
}
/** The host a synced room lives on (no store lookup — bubbles ask this). */
export const syncInstanceOf = (localRoomId) => lastSync.get(localRoomId)?.instanceId || null;
/** Where a message of yours is: its seq on the host, 'sending', or null (not there). */
export function sendStateOf(localMsgId) {
  const q = hostSeqOf(localMsgId);
  if (q != null) return q;
  return pushing.has(localMsgId) ? 'sending' : null;
}

/**
 * Send a message that did not get through again (round 46 B2 — tap its
 * cloud): out of the queue, and in again as a NEW message at the bottom.
 * Not connected: it stays as it is (the caller says so).
 */
export function retryMessage(localRoomId, msgId) {
  const room = localRoom(localRoomId);
  const c = room?.sync && connectionOf(room.sync.instanceId);
  if (!c || statusOf(room.sync.instanceId)?.status !== 'online') return false;
  if (book.msgs[msgId]) return true;   // it got there meanwhile
  const old = messageStore.peek?.(localRoomId)?.data?.find(x => x.id === msgId);
  if (!old) return false;
  const key = old.clientMessageId || old.id;
  c.state.outbox = c.state.outbox.filter(x => !(x.room === room.sync.roomId && x.clientMessageId === key));
  queued.delete(old.id);
  c.persist?.();
  const id = `${old.id.split('_r')[0]}_r${Date.now().toString(36)}`;
  messageStore.remove(localRoomId, [old.id]);
  messageStore.add(localRoomId, { ...old, id, clientMessageId: id, createdAt: new Date().toISOString() });
  return true;
}
/** A host reply's instructions, when you may see them (round 46 B3) → text | null. */
export async function replyInstructions(localRoomId, localMsgId) {
  const room = localRoom(localRoomId);
  const c = room?.sync && connectionOf(room.sync.instanceId);
  const sid = book.msgs[localMsgId]?.sid;
  if (!c || !sid) return null;
  const r = await c.request('reply.instructions', { room: room.sync.roomId, message: sid }).catch(() => null);
  return r?.instructions || null;
}
export function hostSeqOf(localMsgId) {
  const rec = book.msgs[localMsgId];
  return rec?.sid ? (rec.q || -1) : null;
}
const roomConn = (localRoomId) => {
  const room = localRoom(localRoomId);
  const c = room?.sync && connectionOf(room.sync.instanceId);
  return c ? { c, room } : null;
};
/** What the HOST's replies gathered in a synced room (round 59) → [] when there is none / no host. */
export async function hostMaterial(localRoomId) {
  const x = roomConn(localRoomId);
  if (!x) return [];
  try { return (await x.c.request('room.material', { room: x.room.sync.roomId }))?.items || []; } catch { return []; }
}
export async function clearHostMaterial(localRoomId) {
  const x = roomConn(localRoomId);
  if (x) await x.c.request('room.material.clear', { room: x.room.sync.roomId }).catch(() => {});
}
/**
 * Who is in a personal room, from the host's list (round 83): a room adopted on another device (or
 * after signing in again) had nobody in it — its info listed no one, the contact's rooms left it out.
 * Your own room: its guests; someone else's: its owner (guestOf). Names are remembered.
 */
export function peopleChanges(r, me, room) {
  const people = Array.isArray(r?.people) ? r.people : [];
  if (!room || !people.length) return null;
  const others = people.filter(p => p.id && p.id !== me);
  if (r.owner && me && r.owner !== me) return room.guestOf === r.owner ? null : { guestOf: r.owner };
  const ids = others.map(p => p.id).sort();
  const have = [...(room.guestIds || [])].sort();
  return ids.join(',') === have.join(',') ? null : { guestIds: ids };
}
function adoptPeople(instanceId, r, me) {
  for (const p of r?.people || []) rememberName(p.id, p.displayName || (p.handle ? `@${p.handle}` : ''));
  const room = roomForServer(instanceId, r?.id);
  const changes = peopleChanges(r, me, room);
  if (changes) remote(() => storeRef.dispatch(updateRoomMeta({ roomId: room.id, changes })));
}

/** Invite someone you share a server with into this (synced) room → its guests. */
export async function inviteToRoom(localRoomId, accountId) {
  const x = roomConn(localRoomId);
  if (!x) throw new Error(tx('room.invite.notSynced', 'Sync this room with a host first'));
  const r = await x.c.request('room.invite', { room: x.room.sync.roomId, account: accountId });
  const guests = r?.guests || [];
  // Who is in it besides you: a room with one guest is your 1:1 with them (calls use it).
  storeRef.dispatch(updateRoomMeta({ roomId: localRoomId, changes: { guestIds: guests.filter(g => !g.owner).map(g => g.id) } }));
  return guests;
}
export async function roomGuests(localRoomId) {
  const x = roomConn(localRoomId);
  // Round 91: not connected yet → no answer (it used to answer "nobody", which was kept: invited
  // people saw only themselves in the participants bar and the room's info).
  if (!x) throw Object.assign(new Error('offline'), { code: 'offline' });
  const r = await x.c.request('room.guests', { room: x.room.sync.roomId });
  return r?.guests || [];
}
/** Leave a room you were invited into (the host forgets you there). */
export async function leaveRoom(localRoomId) {
  const x = roomConn(localRoomId);
  if (x) await x.c.request('room.leave', { room: x.room.sync.roomId });
}
/**
 * You read a host room up to `seq` on another device (round 80): when that is as far as this device
 * has the room, it counts as read here (its newest message's time; never backwards).
 */
const readSent = new Map();
/** How far you read each room on ANY device (host seq) — messages up to it arrive here already read. */
const myRead = new Map();
export function applyMyRead(instanceId, hostRoomId, seq) {
  const room = roomForServer(instanceId, hostRoomId);
  if (!room || !seq) return false;
  myRead.set(room.id, Math.max(myRead.get(room.id) || 0, seq));
  readSent.set(room.id, Math.max(readSent.get(room.id) || 0, seq));
  const have = connectionOf(instanceId)?.state?.seqs?.[hostRoomId] || 0;
  if (have && seq < have) {
    // Round 90: newer messages are here than you read elsewhere — read up to the last one you saw
    // (it used to stay all unread: "web sessions show rooms as unread but I have read them").
    const at = readTimeOf(room.id, seq);
    if (at) storeRef?.dispatch(markReadHere({ roomId: room.id, at }));
    return !!at;
  }
  const p = messageStore.preview(room.id);
  storeRef?.dispatch(markReadHere({ roomId: room.id, at: p?.createdAt || new Date().toISOString() }));
  return true;
}
/** The time of the newest message here at or before host seq `seq` (null when none is known). */
function readTimeOf(localRoomId, seq) {
  const data = messageStore.peek?.(localRoomId)?.data || [];
  let at = null;
  for (const m of data) {
    const q = book.msgs[m.id]?.q;
    if (q && q <= seq && (!at || (m.createdAt || '') > at)) at = m.createdAt;
  }
  return at;
}
/** Is a message at host seq `q` already read on another of your devices? Pure on the map — tested. */
export function readElsewhere(localRoomId, q, reads = myRead) {
  const r = reads.get(localRoomId) || 0;
  return !!q && r >= q;
}
/** You read this room up to its newest message: told at most every 2 s, never backwards. */
export function markRoomRead(localRoomId, seq) {
  const x = roomConn(localRoomId);
  if (!x || !seq || (readSent.get(localRoomId) || 0) >= seq) return;
  readSent.set(localRoomId, seq);
  x.c.request('room.read', { room: x.room.sync.roomId, seq }).catch(() => readSent.delete(localRoomId));
}
/** How far the others have read (on opening a room). */
export async function loadReads(localRoomId) {
  const x = roomConn(localRoomId);
  if (!x) return;
  const r = await x.c.request('room.reads', { room: x.room.sync.roomId }).catch(() => null);
  for (const it of r?.reads || []) setRead(localRoomId, it.account, Number(it.seq) || 0);
  const call = await x.c.request('call.get', { room: x.room.sync.roomId }).catch(() => null);
  if (call) { setRoomCall(localRoomId, call.call || null); staleCheck(localRoomId, call.call || null); }
}
/** The connection and host room id of a local room (calls use it). */
export const syncedRoom = (localRoomId) => {
  const x = roomConn(localRoomId);
  return x ? { conn: x.c, roomId: x.room.sync.roomId, instanceId: x.room.sync.instanceId } : null;
};

// ── assistants answering on the host (round 37 H2) ──────────────────────
/** Is the room on a host that is connected right now? */
export function roomHostOnline(localRoomId) {
  const room = localRoom(localRoomId);
  return !!room?.sync && statusOf(room.sync.instanceId)?.status === 'online';
}

/** The host's id of a local message once it is there (it is sent within ~50 ms). */
async function serverIdOf(localRoomId, msgId, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const sid = book.msgs[msgId]?.sid;
    if (sid) return sid;
    await new Promise(r => setTimeout(r, 120));
  }
  return null;
}

/**
 * One of YOUR assistants answers this message ON THE HOST. The same key as the
 * host's own trigger (reply:<message>:<assistant>), so it never answers twice.
 * → the job, or null (not on a host / not sent).
 */
export async function answerOnHost(localRoomId, msgId, assistantId, { handoff = false, turn = null } = {}) {
  const room = localRoom(localRoomId);
  const c = room?.sync && connectionOf(room.sync.instanceId);
  if (!c) return null;
  const sid = await serverIdOf(localRoomId, msgId);
  if (!sid) return null;
  const r = await c.request('job.start', { room: room.sync.roomId, assistant: assistantId, idem: `reply:${sid}:${assistantId}`, message: sid, ...(handoff ? { handoff: true, ...(turn ? { turn: { ...turn, message: sid } } : {}) } : {}) });
  return r?.job || null;
}

/** The room's assistants, told to its host (a host assistant answers there unasked when it is the only one). */
export function syncRoomAssistants(localRoomId) {
  const room = localRoom(localRoomId);
  if (!room?.sync || room.e2e) return;   // round 96: an encrypted room's assistants are this device's, never the host's
  const c = connectionOf(room.sync.instanceId);
  const ids = idsOf(room);
  // Round 190: not sent (offline) → sent at the next connect, and the host's older list does not win.
  if (!c) { assistantsPending.add(localRoomId); return; }
  assistantsPending.add(localRoomId);
  c.request('room.assistants', { room: room.sync.roomId, assistants: ids })
    .then(() => { if (idsOf(localRoom(localRoomId)).join(',') === ids.join(',')) assistantsPending.delete(localRoomId); })
    .catch((e) => { if (e?.code !== 'network' && e?.code !== 'timeout') assistantsPending.delete(localRoomId); });
}

// ── server rooms (serverSync) ───────────────────────────────────────────
/** A room of a server, here: made or updated (title), then followed. */
export function adoptServerRoom(instanceId, serverId, r) {
  const sync = { instanceId, roomId: r.id, serverId };
  const have = roomForServer(instanceId, r.id);
  const spaceId = r.spaceId || null;   // the server space it sits in (round 33 S3)
  // Its own look (round 43 U4): every member's list shows the same icon and colour.
  const look = lookOf(r);
  if (have) {
    if (have.title !== r.title || have.serverId !== serverId || (have.spaceId || null) !== spaceId || !!have.e2e !== (r.kind === 'e2e')
      || (have.avatarIcon || null) !== look.avatarIcon || (have.avatarColor || null) !== look.avatarColor || (have.listen || null) !== listenOf(r)) {
      lastRooms.set(have.id, r.title);
      lastLook.set(have.id, lookKey(look));
      remote(() => storeRef.dispatch(updateRoomMeta({ roomId: have.id, changes: { title: r.title, serverId, sync, spaceId, ...look, listen: listenOf(r), e2e: r.kind === 'e2e' } })));
    }
    // Round 190: the server room's assistants (a server assistant's "rooms" counted none on the web).
    hostAssistants(localRoom(have.id) || have, r);
  } else {
    const now = new Date().toISOString();
    const id = `sync_${r.id}`;
    remote(() => storeRef.dispatch(addRoom({
      id, title: r.title, isLocal: true, mode: 'live', aiMode: 'silent', serverId, spaceId, ...look, listen: listenOf(r),
      // Round 97: a server's encrypted room (its name readable, its messages only with the keys).
      ...(r.kind === 'e2e' ? { e2e: true } : {}),
      createdAt: r.createdAt || now, updatedAt: r.updatedAt || r.createdAt || now, sync,
      ...withHostAssistants(id, r),
    })));
    lastRooms.set(id, r.title);
    lastSync.set(id, sync);
    lastLook.set(id, lookKey(look));
  }
  followFromStart(instanceId, r.id, roomForServer(instanceId, r.id)?.id || `sync_${r.id}`)?.catch(() => {});
}

/** A server room gone for this phone (deleted, hidden by permissions, left the server). */
export function dropServerRoom(localId) {
  const sync = localRoom(localId)?.sync;
  if (sync) connectionOf(sync.instanceId)?.unfollow?.(sync.roomId);
  lastRooms.delete(localId); lastSync.delete(localId);
  remote(() => { messageStore.forget(localId); storeRef.dispatch(deleteRoom(localId)); });
}

// ── turning it on and off ───────────────────────────────────────────────
export async function enableSync(localRoomId, instanceId, { maxHistory = 2000, e2e = false, keySet = null } = {}) {
  const room = localRoom(localRoomId);
  const c = connectionOf(instanceId);
  if (!room || !c) throw new ServerError('network', 'Not connected.');
  // Round 96: an encrypted room — the host gets no name, and the room's first key is made here.
  const secret = e2e || room.e2e === true;
  const r = await c.request('room.create', secret ? { clientId: room.id, title: ' ', kind: 'e2e' } : { clientId: room.id, title: room.title || 'Room' });
  const sync = { instanceId, roomId: r.room.id };
  storeRef.dispatch(updateRoomMeta({ roomId: room.id, changes: { sync, ...(secret ? { e2e: true } : {}) } }));
  if (secret) {
    // Round 124: keys from the key sets here; the room on the key set picked (Main unless another).
    if (!(await E2E.ensureEncryption(instanceId)).ok) throw new ServerError('invalid', tx('e2e.needWords', 'Your encrypted rooms on this host open with 12 words that are not on this device — add them under Key sets.'));
    if (keySet) await E2E.useKeySetIn(instanceId, r.room.id, keySet).catch(() => {});
    const ok = await E2E.prepareRoom(instanceId, r.room.id, { create: true });
    if (!ok) throw new ServerError('invalid', tx('e2e.needWords', 'Your encrypted rooms on this host open with 12 words that are not on this device — add them under Key sets.'));
    const sealed = E2E.sealMeta(instanceId, r.room.id, { title: room.title || '' });
    if (sealed) await c.request('room.meta', { room: r.room.id, sealed }).catch(() => {});
  }
  lastRooms.set(room.id, room.title); lastSync.set(room.id, sync);
  await c.follow(r.room.id, 0);
  // The history goes up, oldest first (each send is idempotent: a second run is harmless).
  const repo = await import('../../db/messages');
  let before = null; const all = [];
  for (;;) {
    const rows = (await repo.listMessages(room.id, { before, limit: 200 })) || [];
    if (!rows.length) break;
    all.push(...rows);
    if (all.length >= maxHistory || rows.length < 200) break;
    const last = rows[rows.length - 1];
    before = { seq: last.seq, id: last.id };
  }
  const list = all.slice(0, maxHistory).reverse();
  for (const m of list) await push(room.id, m.id, { history: true });
  // Round 122: its goals and reminders kept on this phone move to the host with it (they ran on
  // both, unseen by the host's assistant: "the goal you pinged isn't in my list"). Encrypted rooms
  // keep theirs here. One the host refuses (a plan limit) stays on this phone.
  const moved = secret ? 0 : await moveDeviceGoals(room.id, c, r.room.id).catch(() => 0);
  return { roomId: r.room.id, uploaded: list.length, goalsMoved: moved };
}

/** The same, for a room that synced before round 122 (deviceGoals asks on its tick). */
export async function moveGoalsToHost(localRoomId) {
  const room = localRoom(localRoomId);
  const c = room?.sync && !room.e2e ? connectionOf(room.sync.instanceId) : null;
  return c ? moveDeviceGoals(localRoomId, c, room.sync.roomId) : 0;
}

/** A synced room's goals from this phone to its host (round 122). → how many moved. */
async function moveDeviceGoals(localRoomId, c, hostRoomId) {
  const D = await import('../goals/deviceGoals');
  const { tzOffsetMin } = await import('../../features/goals/goals');
  let n = 0;
  for (const g of await D.listDeviceGoals(localRoomId)) {
    if (g.state === 'done') { await D.deleteDeviceGoal(g.id); continue; }
    if (g.schedule?.startsWith('at:') && new Date(g.schedule.slice(3)).getTime() < Date.now()) { await D.deleteDeviceGoal(g.id); continue; }
    try {
      await c.request('goal.save', { assistant: g.assistantId, room: hostRoomId, title: g.title, instruction: g.instruction, schedule: g.schedule, tzOffsetMin: tzOffsetMin(), state: g.state === 'paused' ? 'paused' : 'active',
        ...(g.action === 'notify' ? { action: 'notify', text: g.text || g.instruction } : {}) });
      await D.deleteDeviceGoal(g.id);
      n += 1;
    } catch (e) { console.warn('[sync] goal', e?.message); }
  }
  return n;
}

export function disableSync(localRoomId) {
  lastRooms.delete(localRoomId); lastSync.delete(localRoomId);
  storeRef.dispatch(updateRoomMeta({ roomId: localRoomId, changes: { sync: null } }));
}

export function configureRoomSync(store) {
  storeRef = store;
  loadBook();
  messageStore.onChange(onLocalChange);
  onServerEvent(onRemote);
  const snap = () => {
    const now = rooms().filter(r => r.sync);
    lastRooms = new Map(now.map(r => [r.id, r.title]));
    lastSync = new Map(now.map(r => [r.id, r.sync]));
  };
  snap();
  store.subscribe?.(onStoreChange);
}

/** Tests: the bookkeeping as it is. */
export const _book = () => book;

/** Tell the room's host when its assistants answer (round 85). → the room from the host. */
export async function setRoomListen(room, listen) {
  const c = room?.sync ? connectionOf(room.sync.instanceId) : null;
  if (!c) throw Object.assign(new Error('not connected'), { code: 'network' });
  return (await c.request('room.update', { room: room.sync.roomId, listen: listen || '' }))?.room;
}
