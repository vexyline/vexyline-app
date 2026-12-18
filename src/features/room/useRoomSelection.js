import { useCallback, useMemo } from 'react';
import { Dimensions } from 'react-native';
import { messageStore } from '../../db/store';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { deleteArtifacts } from '../notebook/deleteArtifacts';
import { store } from '../../store';
import * as Clipboard from 'expo-clipboard';

const SCREEN_H = Dimensions.get('window').height;

/**
 * Tap/long-press routing and bulk delete.
 *
 * Every handler reads the selection store imperatively, so none of them
 * depends on selection state and none changes identity while the room is
 * open — which is the only reason the memoised cells survive a tap.
 */
/**
 * The Library entries a deletion could take with it (round 39 R8): files on
 * YOUR messages (photos, audio, documents) — never someone else's. Pure (tested).
 */
export function ownAttachmentIds(messages, ids, currentUserId) {
  const want = new Set(ids);
  const out = new Set();
  for (const m of messages) {
    if (!(want.has(m.id) || want.has(m.clientMessageId))) continue;
    if (!(m.isOwn || (currentUserId && m.userId === currentUserId))) continue;
    for (const a of m.attachments || []) if (a?.artifactId) out.add(a.artifactId);
  }
  return [...out];
}

export function useRoomSelection({ roomId, selectionStore, menuStore, sheets, ask, t, currentUserId = null }) {
  // TAP opens the message menu; LONG-PRESS belongs to the text, so the system
  // text selection starts and part of a message can be copied (the bubble
  // only claims long-press while selecting messages — see MessageBubble).
  // Picking several messages starts from the menu's "Select".
  const onPress = useCallback((message, e) => {
    if (selectionStore.isActive()) { selectionStore.toggle(message.id); return; }
    const { pageX, pageY } = e?.nativeEvent || {};
    menuStore.openFor('message', message, { x: pageX, y: pageY ?? SCREEN_H / 2 });
  }, [selectionStore, menuStore]);

  // Long-press starts SELECTING TEXT. Markdown renders as separate blocks and
  // the system can't select across them, so this opens the message as one
  // selectable block (components/room/SelectTextSheet.js).
  const onLongPress = useCallback((message) => {
    if (selectionStore.isActive()) { selectionStore.toggle(message.id); return; }
    menuStore.close();
    sheets?.openSelect?.(message);
  }, [selectionStore, menuStore, sheets]);

  const removeMessages = useCallback((ids) => {
    if (!ids?.length) return;
    const files = ownAttachmentIds(messageStore.snapshot(roomId).data || [], ids, currentUserId);
    ConfirmDialogService.show({
      title: ids.length > 1
        ? t('room.message.deleteManyTitle', 'Delete {{length}} messages?', { length: ids.length })
        : t('room.message.deleteTitle', 'Delete message?'),
      message: t('room.message.deleteBody', 'This cannot be undone.'),
      confirmLabel: t('common.delete', 'Delete'),
      destructive: true,
      // Your files on them can go from the Library too (round 39 R8).
      ...(files.length ? { checkbox: { label: t('room.message.deleteFiles', 'Also delete its file(s) from the Library ({{n}})', { n: files.length }), initial: false } } : {}),
      onConfirm: (alsoFiles) => {
        messageStore.remove(roomId, ids);
        selectionStore.clear();
        if (alsoFiles === true && files.length) store.dispatch(deleteArtifacts(files));
      },
    });
  }, [roomId, t, selectionStore, currentUserId]);

const copySelection = useCallback(async () => {
  const ids = new Set(selectionStore.ids());   // ids() returns a fresh array
  if (!ids.size) return;

  const { data } = messageStore.snapshot(roomId);
  const text = data
    .filter(m => ids.has(m.id) || ids.has(m.clientMessageId))
    .slice()
    .reverse()                                 // the window is newest-first
    .map((m) => {
      const who = m.role === 'assistant'
        ? (m.displayName || t('room.assistant', 'Assistant'))
        : (m.displayName || '');
      const body = (m.originalText || '').trim();
      return who ? `${who}: ${body}` : body;
    })
    .filter(Boolean)
    .join('\n\n');

  if (!text) return;
  try {
    await Clipboard.setStringAsync(text);
  } catch (e) {
    console.warn('[selection] copy', e);
    return;
  }
  selectionStore.clear();
}, [roomId, selectionStore, t]);

  const clearSelection = useCallback(() => selectionStore.clear(), [selectionStore]);
  const deleteSelection = useCallback(
    () => removeMessages(selectionStore.ids()),
    [removeMessages, selectionStore]
  );

return useMemo(() => ({
    onPress, onLongPress, removeMessages, clearSelection, deleteSelection, copySelection
  }), [onPress, onLongPress, removeMessages, clearSelection, deleteSelection, copySelection]);
}

export default useRoomSelection;
