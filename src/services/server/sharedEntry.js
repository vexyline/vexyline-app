/**
 * A LIBRARY ENTRY SENT IN A ROOM (round 120 — "what happens with those documents when they are
 * artifacts?"). Until now only its id, title and a text excerpt travelled: the other members had no
 * such entry, so the card said "Document deleted". Now the entry itself goes with the message:
 *
 *   · a written entry (document, note, code, table, workflow…) as a small JSON file;
 *   · a picture, video, recording, file or 3D model as its own file;
 *   · in an ENCRYPTED room that file is sealed with a key of its own, and the key travels inside the
 *     encrypted message — the host stores bytes it cannot read, as for photos.
 *
 * On another device the card shows the title and the start of the text; a tap opens it as an entry
 * of that person's Library (a copy, marked as from that room — from an encrypted room it never goes
 * to a host's Library: notebookSync.privateEntry). Projects and apps (many files) still go as their
 * text only.
 *
 * Everything here is pure — tested (round120.test.mjs).
 */

export const ENTRY_FILE_TYPES = new Set(['image', 'video', 'audio', 'file', 'model3d']);
const NOT_SENT = new Set(['workspace', 'app', 'folder']);
/** The fields a copy keeps (no ids, places on this device, hosts or links). */
const KEEP = ['title', 'format', 'lang', 'summary', 'mime', 'fileName', 'words', 'cues', 'transcript', 'width', 'height', 'durationMillis', 'videoRatio'];
export const ENTRY_MAX_TEXT = 4 * 1024 * 1024;   // a written entry up to 4 MB of text

/** What of this entry travels: { kind: 'json', json } | { kind: 'file', uri, mime } | null. */
export function entryOf(art) {
  if (!art || art.writing || art.previewing || NOT_SENT.has(art.type)) return null;
  if (ENTRY_FILE_TYPES.has(art.type) && art.uri) return { kind: 'file', uri: art.uri, mime: art.mime || null };
  if (typeof art.content !== 'string' || !art.content || art.content.length > ENTRY_MAX_TEXT) return null;
  const json = { v: 1, type: art.type || 'document' };
  for (const k of KEEP) if (art[k] !== undefined && art[k] !== null) json[k] = art[k];
  json.content = art.content;
  return { kind: 'json', json };
}

/** The same entry sent again in the same room is one copy here: `${localRoomId}|${artifactId}`. */
export const sharedKeyOf = (roomId, artifactId) => `${roomId}|${artifactId}`;

/** The entry here for an attachment: the sender's own (same id) or the copy opened before. */
export function entryHere(artifacts, roomId, a) {
  if (!a?.artifactId) return null;
  const list = artifacts || [];
  const own = list.find(x => x.id === a.artifactId);
  if (own) return own;
  const k = sharedKeyOf(roomId, a.artifactId);
  return list.find(x => x.sharedKey === k) || null;
}

/** Can this attachment become an entry here? (its whole entry came, or at least its text). */
export const openable = (a) => !!(a && (a.entry?.blob?.hash || (typeof a.excerpt === 'string' && a.excerpt.trim())));

/**
 * The copy made here from what arrived. `json`: the parsed JSON of a written entry; `uri`: the
 * opened file of a picture / file; neither → the excerpt as a document (an older message).
 */
export function copyOf(a, { json = null, uri = null } = {}, { id, roomId, now = new Date().toISOString(), e2e = false } = {}) {
  const base = {
    id, roomId, origin: 'shared', sharedKey: sharedKeyOf(roomId, a.artifactId), createdAt: now, assistantId: null,
    ...(e2e ? { e2e: true } : {}),
  };
  if (json && typeof json === 'object' && typeof json.content === 'string') {
    const out = { ...base, type: String(json.type || 'document'), content: json.content };
    for (const k of KEEP) if (json[k] !== undefined && json[k] !== null) out[k] = json[k];
    if (!out.title) out.title = a.title || 'Document';
    return out;
  }
  if (uri) {
    const type = ENTRY_FILE_TYPES.has(a.entry?.type) ? a.entry.type : 'file';
    return { ...base, type, title: a.title || a.entry?.title || 'File', uri, mime: a.entry?.blob?.mime || a.mime || null };
  }
  const text = String(a.excerpt || '');
  return { ...base, type: 'document', title: a.title || 'Document', content: text, words: text.split(/\s+/).filter(Boolean).length };
}

/** The first lines of the text, for the card. */
export const previewOf = (a, n = 180) => String(a?.excerpt || '').replace(/\s+/g, ' ').trim().slice(0, n);
