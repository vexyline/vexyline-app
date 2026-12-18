import { useCallback, useEffect, useRef } from 'react';
import { sendAssistantMessage, stopRoom } from '../../services/chat/assistantTurns';
import { takePendingForMessage } from './attachments';
import { useSelector, useDispatch, shallowEqual } from 'react-redux';
import { addArtifact } from '../../store/slices/notebookSlice';
import { generateLocalId } from '../../utils/guestId';
import { resolveMention } from '../../services/chat/mentions';

/**
 * The room's send/stop for an assistant. The reply itself runs as a job in
 * services/chat/assistantTurns.js, so it keeps going after the room closes
 * and appears in the Notebook's dock. Only auto-speak is tied to this screen:
 * a reply that finishes after the user left is not read aloud.
 */
export function useAssistantChat({
  roomId, assistant, currentUserId, displayName,
  myAvatarColor = null,
  ttsEnabled, speak,
}) {
  const dispatch = useDispatch();
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const speakRef = useRef({ ttsEnabled, speak });
  speakRef.current = { ttsEnabled, speak };

  /** Ask a spirit: the question and the answer are visible only to this user. */
  const ask = useCallback((spirit, text) => {
    if (!spirit || !text?.trim()) return;
    sendAssistantMessage({
      roomId,
      assistant: spirit,
      text,
      userId: currentUserId,
      displayName,
      avatarColor: myAvatarColor,
      ephemeral: true,
    });
  }, [roomId, currentUserId, displayName, myAvatarColor]);

  // "@Name …" sends the message to that assistant instead, visibly in the room.
  // In a SERVER's room only that server's assistants can be asked (round 42 A2).
  const assistants = useSelector((st) => {
    const all = st.contacts.contacts.filter(c => c.type === 'assistant');
    const room = (st.rooms?.rooms || []).find(r => r.id === roomId);
    if (!room?.serverId) return all;
    const ids = new Set(((st.contacts.servers || []).find(x => x.id === room.serverId)?.assistants || []).map(a => a.id));
    return all.filter(c => ids.has(c.id));
  }, shallowEqual);

  const send = useCallback(async (rawText) => {
    const mention = resolveMention(rawText, assistants);
    const target = mention?.assistant || assistant;
    if (!target) return;
    // The message keeps its @handle (round 42 A3: it vanished on send) — the
    // room, the host and other members see who was asked.
    const text = rawText;
    // Photos waiting in the tray go out with this message; pasted text
    // becomes a Notebook entry NOW (at send), attached to the message.
    const attachments = takePendingForMessage(roomId, { dispatch, addArtifact, newId: generateLocalId, assistantId: target.id });
    if (!text?.trim() && !attachments.length) return;
    sendAssistantMessage({
      attachments,
      roomId,
      assistant: target,
      text,
      userId: currentUserId,
      displayName,
      avatarColor: myAvatarColor,
      onFinished: (finalText) => {
        const { ttsEnabled: on, speak: say } = speakRef.current;
        if (mounted.current && on && finalText) say?.(finalText);   // language detected from the text
      },
    });
  }, [assistant, assistants, currentUserId, displayName, myAvatarColor, roomId, dispatch]);

  const stop = useCallback(() => stopRoom(roomId), [roomId]);

  // For the composer: is this message addressed to an assistant by name?
  const mentions = useCallback((t) => !!resolveMention(t, assistants), [assistants]);

  return { send, ask, stop, mentions };
}

export default useAssistantChat;
