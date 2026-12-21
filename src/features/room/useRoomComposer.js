import { noteMentions } from '../../services/chat/mentionRank';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { messageStore } from '../../db/store';
import { hasPending, takePendingForMessage } from './attachments';
import { store } from '../../store';
import { addArtifact } from '../../store/slices/notebookSlice';
import { generateLocalId } from '../../utils/guestId';
import { ownTargets } from '../servers/ownProvider';
import { answerWithOwnProvider } from '../../services/chat/assistantTurns';
import { Platform } from 'react-native';

/**
 * A keyboard and a mouse (a computer: the web app or the desktop app) — rooms open ready to type
 * (round 148). Phones, and a phone's browser, keep voice first. Pure but for `window`.
 */
export function typesFirst(os = Platform.OS, w = typeof window !== 'undefined' ? window : null) {
  if (os !== 'web') return false;
  try { return !!w?.matchMedia?.('(pointer: fine) and (hover: hover)')?.matches; } catch { return false; }
}

/**
 * Round 177: a computer with room for the chat (the desktop app, a wide browser window) opens a room
 * with the cursor already in the message field. Not a phone, nor a narrow window: a keyboard would
 * pop up, or the field would cover what you came to read. Pure but for `window`.
 */
export function focusesOnOpen(os = Platform.OS, w = typeof window !== 'undefined' ? window : null) {
  if (!typesFirst(os, w)) return false;
  return (Number(w?.innerWidth) || 0) >= 640;
}

/**
 * The input bar's state machine: text vs voice, editing, and "improve" mode
 * where typed text rewrites the pending utterance instead of becoming a
 * message.
 *
 * handleSend reads the draft through a ref. Naming `draft.text` in the dep
 * array rebuilt onSend on every keystroke, which re-rendered ChatInput on
 * every keystroke on top of the TextInput's own update.
 */
export function useRoomComposer({
  roomId, page, draft, liveStore, llm,
  isAssistantRoom, assistant, assistantChat, pipeline, spirit,
}) {
  const [inputMode, setInputMode] = useState(() => (isAssistantRoom || typesFirst() ? 'text' : 'voice'));
  const [improving, setImproving] = useState(false);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  const getDraft = useCallback(() => draftRef.current, []);

  // page.all, not page.data — the message being edited may have scrolled out
  // of the rendered window.
  const editingMessage = useMemo(
    () => (draft.editingId ? page.all.find(m => m.id === draft.editingId) : null),
    [draft.editingId, page.all]
  );

  // A deleted target leaves editingId pointing at nothing: the banner vanishes
  // but handleSend would still take the edit branch and discard the text.
  useEffect(() => {
    if (draft.editingId && !editingMessage) draftRef.current.setEditingId(null);
  }, [draft.editingId, editingMessage]);

  // ONE send per message. Taps queued during a freeze all arrived together
  // and each still read the old draft (it clears on the next render) — the
  // message went out three times. The text sent is remembered, and the same
  // text within a moment is ignored.
  const lastSent = useRef({ text: null, at: 0 });
  const handleSend = useCallback(async () => {
    const text = draftRef.current.text.trim();
    const now = Date.now();
    if (now - lastSent.current.at < 1500 && (lastSent.current.text === text || (!text && lastSent.current.text === ''))) return;
    // Round 57: any second press within 600 ms is the same press (a busy phone delivered taps late,
    // and a half-cleared box sent a piece of the text again).
    if (now - lastSent.current.at < 600) return;
    lastSent.current = { text, at: now };
    // Attachments alone (photos, a pasted text) are a message too — in any room.
    const toAssistant = isAssistantRoom && !!assistant;
    const photosOnly = !text && hasPending(roomId) && !improving && !draftRef.current.editingId;
    if (!text && !photosOnly) return;
    if (photosOnly) {
      if (toAssistant) await assistantChat.send('');
      else await pipeline.sendText('', { attachments: takePendingForMessage(roomId, { dispatch: store.dispatch, addArtifact, newId: generateLocalId }) });
      return;
    }

    if (improving) {
      const { text: pendingText } = liveStore.get();
      draftRef.current.setText('');
      setImproving(false);
      liveStore.setBusy(true);
      try {
        const out = await llm.rewrite?.(pendingText, text);
        liveStore.setPending((out || pendingText).trim());
      } catch {
        liveStore.setPending(pendingText);
      }
      return;
    }

    const editingId = draftRef.current.editingId;
    if (editingId) {
      messageStore.edit(roomId, editingId, text);
      draftRef.current.clear();
      return;
    }

    draftRef.current.setText('');
    // Round 116: who you mention here comes first next time ("@" suggestions — mentionRank).
    noteMentions(text, { roomId, serverId: store.getState().rooms?.rooms?.find(r => r.id === roomId)?.serverId || null });
    // A spirit was tapped: this message goes to it, privately, and not to the
    // conversation (features/room/spirits.js).
    if (spirit?.asking && spirit.assistant) { assistantChat.ask(spirit.assistant, text); return; }
    // A server assistant you ask with YOUR provider (round 39): your phone answers, the host stays quiet.
    const st = store.getState();
    const room = (st.rooms?.rooms || []).find(r => r.id === roomId);
    const server = room?.serverId ? (st.contacts?.servers || []).find(x => x.id === room.serverId) : null;
    const mine = server ? ownTargets(server, text, st.ui?.ownProviderFor || {}) : [];
    if (mine.length) {
      const id = await pipeline.sendText(text, { attachments: takePendingForMessage(roomId, { dispatch: store.dispatch, addArtifact, newId: generateLocalId }), extra: { selfAnswer: mine.map(x => x.id) } });
      for (const sa of mine) answerWithOwnProvider({ roomId, server, sa, text, messageId: id });
      return;
    }
    // "@Name …" goes to that assistant in any room, including one with a person.
    if ((isAssistantRoom && assistant) || assistantChat.mentions?.(text)) await assistantChat.send(text);
    // A room with only people (or only you): what's waiting goes with the text.
    else await pipeline.sendText(text, { attachments: takePendingForMessage(roomId, { dispatch: store.dispatch, addArtifact, newId: generateLocalId }) });
  }, [improving, liveStore, llm, roomId, isAssistantRoom, assistant, assistantChat, pipeline, spirit]);

  /** A finished voice message (round 38 V1): its text, with what waits in the tray (the recording). */
  const sendDirect = useCallback(async (text) => {
    const clean = String(text || '').trim();
    if ((isAssistantRoom && assistant) || (clean && assistantChat.mentions?.(clean))) await assistantChat.send(clean);
    else await pipeline.sendText(clean, { attachments: takePendingForMessage(roomId, { dispatch: store.dispatch, addArtifact, newId: generateLocalId }) });
  }, [roomId, isAssistantRoom, assistant, assistantChat, pipeline]);

  const cancelEdit = useCallback(() => {
    setImproving(false);
    draftRef.current.clear();
  }, []);

  const startImproving = useCallback(() => {
    setImproving(true);
    setInputMode('text');
  }, []);

  const editPending = useCallback((text) => {
    draftRef.current.setText(text);
    setInputMode('text');
  }, []);

  // The banner shows the pending utterance while improving, the target message
  // otherwise. Reading liveStore here is fine: improving only flips on a tap.
  const editing = improving
    ? { id: 'improve', originalText: liveStore.get().text }
    : editingMessage;

  return {
    inputMode, setInputMode,
    improving, startImproving, editPending,
    editing, handleSend, sendDirect, cancelEdit,
    draftRef,
    getDraft,
  };
}

export default useRoomComposer;
