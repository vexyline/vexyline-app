import { useCallback, useMemo } from 'react';
import { instantBack } from '../navigation/instantBack';
import { useSelector } from 'react-redux';
import { Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { importDocument, importImage, importVideo, importAudio, isAudioFile } from '../../services/documents/importDocument';
import { importFromUrl } from '../../services/documents/importFromUrl';
import * as Clipboard from 'expo-clipboard';
import { t as tx } from '../../i18n';
import { SUPPORTED_MIME } from '../../services/documents/extract';
import { importWorkspaceZip } from '../../services/workspace/importZip';
import { addPending } from './attachments';
import { useDispatch } from 'react-redux';
import { updateRoomMeta, deleteRoom as deleteRoomAction } from '../../store/slices/roomsSlice';
import { messageStore } from '../../db/store';
import { store } from '../../store';
import { notify } from '../../ui/notifyStore';
import { shareText } from '../../services/media/shareText';

/** Leaving, room metadata, the actions sheet context, and the attach row. */
export function useRoomActions({
  roomId, activeRoom, code, isAssistantRoom, t, navigation,
  llm, pipeline, stopTTS, ask, sheets,
  assistantId = null, currentUserId = null, displayName = null, selectionStore = null,
}) {
  const dispatch = useDispatch();

  const leave = useCallback(() => {
    // stopTTS owns cancellation (run token + live sources); calling
    // speechService directly only stopped the expo-speech half.
    stopTTS();
    pipeline.cancel();
    // NOT clearActiveRoom() here: the screen stays mounted during the pop
    // animation, and clearing first made it re-render as "no room" — title
    // became the code, assistant bubbles lost their colour, and the list
    // re-rendered (lag). RoomScreen clears on unmount, for button and swipe alike.
  
    // Room can be the first route in the stack (deep link, notification,
    // Fast Refresh landing here), in which case there is nothing to pop.
    // Instant (no slide): features/navigation/instantBack.
    if (navigation.canGoBack()) instantBack(navigation);
    else navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
  }, [dispatch, navigation, pipeline, stopTTS]);

  /**
   * Put an assistant in this conversation (menu → Add an assistant). One
   * assistant answers per room, so this sets or replaces it; the messages
   * stay. An untitled room takes the assistant's name.
   */
  /**
   * INVITE an assistant: it joins the room's assistants (it used to REPLACE
   * the room's one assistant, so an invited one never appeared as an extra
   * participant). The first assistant stays the default responder; others
   * answer when mentioned (@Name) or handed a step.
   */
  // Several at once (the picker's multi-select): ONE update — calling the
  // single version in a loop read the same old room each time and kept only the last.
  const addAssistants = useCallback((list) => {
    const add = (list || []).filter(a => a?.id);
    if (!add.length) return;
    const ids = [...new Set([...(activeRoom?.assistantIds || (activeRoom?.assistantId ? [activeRoom.assistantId] : [])), ...add.map(a => a.id)])];
    const participantIds = [...new Set([...(activeRoom?.participantIds || []), ...add.map(a => a.id)])];
    dispatch(updateRoomMeta({
      roomId,
      changes: {
        assistantId: activeRoom?.assistantId || add[0].id,
        assistantIds: ids,
        participantIds,
        isAssistantRoom: true,
        ...(activeRoom?.title ? {} : { title: add.map(a => a.name).join(', ').slice(0, 60) }),
      },
    }));
  }, [dispatch, roomId, activeRoom?.title, activeRoom?.assistantId, activeRoom?.assistantIds, activeRoom?.participantIds]);
  const setAssistant = useCallback((assistant) => addAssistants([assistant]), [addAssistants]);

  const rename = useCallback((title) => {
    // titleAuto false: a name the user chose is never replaced automatically.
    dispatch(updateRoomMeta({ roomId, changes: { title, titleAuto: false } }));
  }, [dispatch, roomId]);

  const changeAvatar = useCallback(({ icon, color, photoUri }) => {
    dispatch(updateRoomMeta({
      roomId, changes: { avatarIcon: icon, avatarColor: color, avatarUri: photoUri },
    }));
  }, [dispatch, roomId]);

  // Attachments become Notebook artifacts through import JOBS, visible in the
  // room's dock and the Notebook's (services/documents/importDocument.js).
  const who = useMemo(
    () => ({ roomId, assistantId, dispatch, userId: currentUserId, displayName }),
    [roomId, assistantId, dispatch, currentUserId, displayName],
  );

  // The attach row stays open after picking (add several things in a row);
  // the + / x button closes it.
  const pickImage = useCallback(async () => {
    // quality 0.6: plenty for a model to read, and a fraction of the upload.
    // Several at once (it took only the first): each one is attached in order.
    // Photos AND videos, several at once, in the order picked.
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.6, exif: false, allowsMultipleSelection: true, selectionLimit: 10, orderedSelection: true });
    if (!r.canceled) {
      (r.assets || []).forEach(asset => (asset.type === 'video'
        ? importVideo({ asset, ...who, onSaved: att => addPending(roomId, att) })
        : importImage({ asset, ...who, onSaved: att => addPending(roomId, att) })));
    }
  }, [sheets, who, roomId]);

  const openCamera = useCallback(async () => {
    // Ask only when not granted yet: the request round-trip on every tap was
    // part of the wait before the camera appeared.
    let perm = await ImagePicker.getCameraPermissionsAsync().catch(() => null);
    if (!perm?.granted) perm = await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
    if (!perm?.granted) {
      // Blocked (round 49): say so — and offer to ask again, or Android's settings once it will not ask.
      const settings = perm?.canAskAgain === false;
      notify({ kind: 'error', icon: 'camera-off', ms: 8000,
        text: t('room.camera.blocked', 'The camera is blocked for Vexyline'),
        actions: [{ label: settings ? t('common.openSettings', 'Open settings') : t('common.askAgain', 'Allow the camera'),
          run: () => { if (settings) Linking.openSettings().catch(() => {}); else openCamera(); } }] });
      return;
    }
    // A photo or a video (hold the shutter / switch to video in the camera).
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.6, exif: false, videoMaxDuration: 300 });
    const asset = !r.canceled ? r.assets?.[0] : null;
    if (asset) (asset.type === 'video' ? importVideo : importImage)({ asset, ...who, onSaved: att => addPending(roomId, att) });
  }, [sheets, who, roomId]);

  // The same file picked again (round 38 M3): the entry already in the
  // Library is attached — no second copy, no second upload.
  const sameFile = useCallback((asset) => {
    const name = asset.name || asset.fileName;
    const size = asset.size || asset.fileSize;
    if (!name || !size) return null;
    const arts = store.getState().notebook?.artifacts || [];
    return arts.find(a => !a.serverId && a.fileName === name && a.size === size && (a.uri || a.fileUri)) || null;
  }, []);
  const attachExisting = useCallback((a) => {
    if (a.type === 'audio') addPending(roomId, { type: 'audio', artifactId: a.id, uri: a.uri, title: a.title, mime: a.mime || 'audio/mpeg', durationMillis: a.durationMillis || null });
    else addPending(roomId, { type: 'artifact', artifactId: a.id, title: a.title, fileName: a.fileName, pages: a.pages || null });
    notify({ kind: 'info', icon: 'paperclip', text: t('room.attach.reused', '"{{name}}" is already in your Library — attached it', { name: a.title }) });
  }, [roomId, t]);

  /** Files picked or DROPPED (round 80: drag and drop in the web app) → attached to the next message. */
  const attachAssets = useCallback((assets) => {
    (assets || []).forEach((asset) => {
      const isZip = /\.zip$/i.test(asset.name || '') || /zip/.test(asset.mimeType || '');
      const known = !isZip ? sameFile(asset) : null;
      if (known) { attachExisting(known); return; }
      const mime = String(asset.mimeType || '');
      if (isZip) importWorkspaceZip({ asset, ...who });
      else if (/^image\//.test(mime)) importImage({ asset: { ...asset, type: 'image', fileName: asset.name }, ...who, onSaved: att => addPending(roomId, att) });
      else if (/^video\//.test(mime)) importVideo({ asset: { ...asset, type: 'video', fileName: asset.name }, ...who, onSaved: att => addPending(roomId, att) });
      // Audio files ride with the next message (they play from it).
      else if (isAudioFile(asset)) importAudio({ asset, ...who, onSaved: att => addPending(roomId, att) });
      else importDocument({ asset, ...who, onSaved: att => addPending(roomId, att) });
    });
  }, [who, roomId, sameFile, attachExisting]);

  const pickFile = useCallback(async () => {
    const r = await DocumentPicker.getDocumentAsync({
      // A .zip is a PROJECT: unpacked into a workspace and mapped
      // (services/workspace/importZip) — everything else is a document.
      type: [...SUPPORTED_MIME, 'application/zip', 'application/x-zip-compressed', 'audio/*'],
      copyToCacheDirectory: true,   // the import job copies it somewhere durable
      multiple: true,
    });
    if (r.canceled) return;
    attachAssets(r.assets);
  }, [attachAssets]);

  // Audio files to send (several at once): attached to the next message.
  const pickAudio = useCallback(async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['audio/*'], copyToCacheDirectory: true, multiple: true });
    if (r.canceled) return;
    (r.assets || []).forEach((asset) => {
      const known = sameFile(asset);
      if (known) attachExisting(known); else importAudio({ asset, ...who, onSaved: att => addPending(roomId, att) });
    });
  }, [who, roomId, sameFile, attachExisting]);

  // From a link: the link you copied (a video, a photo or a document file on
  // the internet) is downloaded and attached like a picked one.
  const fromLink = useCallback(async () => {
    let text = '';
    try { text = String(await Clipboard.getStringAsync() || '').trim(); } catch { text = ''; }
    const url = (text.match(/https?:\/\/\S+/) || [])[0];
    if (!url) {
      ask({ title: tx('room.link.none', 'Copy a link first'), message: tx('room.link.noneBody', 'Copy the direct link to a video, photo or document, then tap Link again.'), confirmLabel: tx('common.ok', 'OK'), onConfirm: () => {} });
      return;
    }
    ask({
      title: tx('room.link.title', 'Add from this link?'),
      message: url.length > 140 ? `${url.slice(0, 140)}…` : url,
      confirmLabel: tx('room.link.add', 'Add'),
      onConfirm: () => {
        importFromUrl(url, { ...who, onSaved: att => addPending(roomId, att) }).catch((e) => {
          ask({ title: tx('room.link.failed', 'Could not add it'), message: e?.userMessage || e?.message || '', confirmLabel: tx('common.ok', 'OK'), onConfirm: () => {} });
        });
      },
    });
  }, [ask, who, roomId]);

  const attachContext = useMemo(() => ({
    attachAssets,
    pickImage,
    openCamera,
    pickFile,
    pickAudio,
    fromLink,
  }), [attachAssets, pickImage, openCamera, pickFile, pickAudio, fromLink]);

  /**
   * Remove an assistant from this room. The first remaining assistant becomes
   * the default responder; with none left it is a normal conversation again.
   * Messages stay.
   */
  const removeAssistant = useCallback((assistantId) => {
    const ids = (activeRoom?.assistantIds || (activeRoom?.assistantId ? [activeRoom.assistantId] : [])).filter(x => x !== assistantId);
    dispatch(updateRoomMeta({
      roomId,
      changes: {
        assistantIds: ids,
        assistantId: ids[0] || null,
        isAssistantRoom: ids.length > 0,
        participantIds: (activeRoom?.participantIds || []).filter(x => x !== assistantId),
      },
    }));
  }, [dispatch, roomId, activeRoom?.assistantIds, activeRoom?.assistantId, activeRoom?.participantIds]);

  const contactsAll = useSelector(st => st.contacts.contacts);
  // In a SERVER room only the server's assistants can be added (round 77: the ⋯ page offered all of
  // yours — picking one not on the server added it to the room anyway).
  const serverAssistantIds = useSelector(st => {
    const sid = activeRoom?.serverId;
    const sv = sid ? (st.contacts?.servers || []).find(x => x.id === sid) : null;
    return sid ? (sv?.assistants || []).map(a => a.id).join('|') : null;
  });
  const allAssistants = useMemo(() => {
    const mine = contactsAll.filter(c => c.type === 'assistant');
    if (serverAssistantIds == null) return mine;
    const ids = new Set(serverAssistantIds ? serverAssistantIds.split('|') : []);
    return mine.filter(c => ids.has(c.id));
  }, [contactsAll, serverAssistantIds]);

  const actionContext = useMemo(() => ({
    room: activeRoom, roomId, isAssistantRoom, code, t, dispatch, navigation,
    // For the "Add an assistant" page inside the actions sheet.
    assistants: allAssistants,
    pickAssistant: (id) => setAssistant(allAssistants.find(a => a.id === id)),
    removeAssistant,
    deleteRoom: () => {
      messageStore.clear(roomId);
      dispatch(deleteRoomAction(roomId));
      leave();
    },
    clearMessages: () => { messageStore.clear(roomId); llm.clearHistory(); },
    selectAllMessages: () => {
      // The messages loaded for this conversation (the store's window).
      const all = (messageStore.snapshot(roomId).data || []).map(m => m.id || m.clientMessageId).filter(Boolean);
      if (all.length) selectionStore?.selectAll(all);
    },
    ui: {
      openInfo: sheets.openInfo,
      openRename: sheets.openRename,
      openRoomSettings: sheets.openSettings,
      openAssistantPicker: sheets.openAssistantPicker,
      confirm: ask,
      share: (message) => shareText(message),
      close: sheets.closeActions,
    },
  }), [activeRoom, roomId, isAssistantRoom, code, t, dispatch, navigation,
       leave, llm, sheets, ask, allAssistants, setAssistant, removeAssistant, selectionStore]);

  return { leave, rename, setAssistant, addAssistants, removeAssistant, changeAvatar, attachContext, actionContext };
}

export default useRoomActions;
