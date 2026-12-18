/**
 * Forwarding a Notebook entry — the same entry, not a copy or a rewrite.
 *
 * To a CONVERSATION: a message carrying the entry's card appears there
 * ("↪ Forwarded: <title>"), and that conversation's assistant is given
 * access to it (features/notebook/access.js).
 * To an ASSISTANT without a conversation here: it is given access, so it can
 * find and read the entry wherever you talk to it.
 *
 * Used by the Forward sheet (you) and the forward_artifact tool (an
 * assistant passing its work to another). Later: contacts.
 */
import { messageStore } from '../../db/store';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { generateLocalId } from '../../utils/guestId';
import { withAccessFor } from './access';

export function mediaAttachment(a) {
  if (a.type === 'image' && a.uri) return { type: 'image', artifactId: a.id, uri: a.uri, mime: a.mime || 'image/jpeg', width: a.width || null, height: a.height || null, title: a.title || null };
  if (a.type === 'video' && a.uri) return { type: 'video', artifactId: a.id, uri: a.uri, thumbUri: a.thumbUri || null, mime: a.mime || 'video/mp4', width: a.width || null, height: a.height || null, durationMillis: a.durationMillis || null };
  return null;
}

/**
 * @param targets [{ kind: 'room', roomId, assistantId? } | { kind: 'assistant', assistantId }]
 * @param from    who forwards: { userId, displayName, avatarColor } or an assistant { assistantId, name }
 */
export function forwardArtifact({ artifact, targets, from = {}, dispatch }) {
  let access = artifact.access || null;
  const posted = [];
  for (const t of targets) {
    if (t.assistantId) access = withAccessFor({ ...artifact, access }, t.assistantId);
    if (t.kind !== 'room') continue;
    const id = generateLocalId();
    const byAssistant = !!from.assistantId;
    messageStore.add(t.roomId, {
      id, clientMessageId: id,
      userId: byAssistant ? from.assistantId : from.userId,
      displayName: byAssistant ? from.name : from.displayName,
      avatarColor: from.avatarColor || null,
      role: byAssistant ? 'assistant' : 'user',
      isOwn: !byAssistant,
      originalText: `↪ Forwarded: ${artifact.title || 'Library entry'}`,
      // A photo or a video arrives as itself (a thumbnail that opens the
      // viewer), like one sent from the gallery — not as a card.
      attachments: [mediaAttachment(artifact) || { type: 'artifact', artifactId: artifact.id, title: artifact.title || null }],
      forwarded: true,
      createdAt: new Date().toISOString(),
    });
    posted.push(t.roomId);
  }
  if (access !== artifact.access) dispatch(patchArtifact({ id: artifact.id, access }));
  return { posted, access };
}
