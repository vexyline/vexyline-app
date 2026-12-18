/**
 * ASSISTANTS POSTING TO OTHER ROOMS (round 55).
 *
 * An assistant may post a message — text, Library entries (photos, documents), links — to
 * another room it is a member of. Never without you:
 *
 *   off      it cannot post anywhere else
 *   ask      (default) every post is a DRAFT card in the room you are in: destination, text,
 *            attachments; it goes only when you tap Approve
 *   trusted  it may send at once WHEN YOU ASK it to ("send it now"); otherwise still a draft
 *
 * Every post — sent, declined, expired — is kept (rooms.posts) with who decided, so a room's
 * info shows what assistants posted into it and from where. The posted message says which room
 * it came from; the entries it carries keep their access rules (only entries the assistant may
 * see can go, and the destination's assistants are given access as with a forward).
 */
import { messageStore } from '../../db/store';
import { generateLocalId } from '../../utils/guestId';
import { mediaAttachment } from '../notebook/forward';
import { withAccessFor } from '../notebook/access';

export const POSTING = ['off', 'ask', 'trusted'];
export const postingOf = (assistant) => (POSTING.includes(assistant?.roomPosting) ? assistant.roomPosting : 'ask');

const membersOf = (r) => [...new Set([...(r?.assistantIds || []), ...(r?.assistantId ? [r.assistantId] : [])])];

/** Rooms this assistant is in (not the one it speaks in now). Pure — tested. */
export function roomsOfAssistant(assistantId, rooms, exceptRoomId = null) {
  return (rooms || []).filter(r => r?.id && r.id !== exceptRoomId && membersOf(r).includes(assistantId));
}

/** A room by id or title among those, or { error } naming the choices. Pure — tested. */
export function resolveRoom(q, rooms) {
  const w = String(q || '').trim().toLowerCase();
  if (!w) return { error: 'Say which room (id or name).' };
  const hit = rooms.find(r => r.id.toLowerCase() === w) || rooms.filter(r => String(r.title || '').trim().toLowerCase() === w);
  if (hit && !Array.isArray(hit)) return { room: hit };
  if (Array.isArray(hit) && hit.length === 1) return { room: hit[0] };
  if (Array.isArray(hit) && hit.length > 1) return { error: `Several rooms are called "${q}": ${hit.map(r => r.id).join(', ')} — use the id.` };
  const near = rooms.filter(r => String(r.title || '').toLowerCase().includes(w));
  if (near.length === 1) return { room: near[0] };
  return { error: `ROOM_UNRESOLVED: you are not in a room "${q}". Your rooms: ${rooms.map(r => `${r.title || 'Conversation'} (${r.id})`).join(', ') || 'none besides this one'}.` };
}

/** The message as it will arrive. Pure — tested. */
export function composePost({ postId, from, to, assistant, text, entries = [], links = [] }) {
  const linkLines = (links || []).filter(u => /^https?:\/\//i.test(String(u))).map(u => String(u).trim());
  const body = [String(text || '').trim(), ...linkLines].filter(Boolean).join('\n');
  const id = generateLocalId();
  return {
    id, clientMessageId: id, role: 'assistant', isOwn: false,
    userId: assistant.id, assistantId: assistant.id, displayName: assistant.name || 'Assistant', avatarColor: assistant.avatarColor || null,
    originalText: body.slice(0, 8000),
    attachments: entries.map(a => mediaAttachment(a) || { type: 'artifact', artifactId: a.id, title: a.title || null }),
    postedFrom: { roomId: from.id, title: from.title || null, postId },
    createdAt: new Date().toISOString(),
  };
}

/** What the draft card says (destination, words, attachments). Pure — tested. */
export function draftDetail({ to, text, entries = [], links = [] }) {
  return [
    `To: ${to.title || 'Conversation'}`,
    '',
    String(text || '').trim().slice(0, 1200),
    ...(entries.length ? ['', `Attachments: ${entries.map(a => a.title || a.id).join(', ')}`] : []),
    ...(links.length ? ['', `Links: ${links.join(' ')}`] : []),
  ].join('\n');
}

/**
 * Put it in the room, give the destination's assistants access to the entries, log it.
 * deps: { dispatch, logRoomPost, patchArtifact }
 */
export function deliverPost({ post, record, entries, to, deps }) {
  messageStore.add(to.id, post);
  for (const a of entries) {
    let access = a.access || null;
    for (const asst of membersOf(to)) access = withAccessFor({ ...a, access }, asst);
    if (access !== a.access) deps.dispatch(deps.patchArtifact({ id: a.id, access }));
  }
  deps.dispatch(deps.logRoomPost({ ...record, status: 'sent', messageId: post.id, sentAt: new Date().toISOString() }));
  return post.id;
}

export const newPostId = () => `post_${generateLocalId()}`;
