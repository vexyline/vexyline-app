/**
 * RoomScreen — wiring only. Every conversation type goes through here,
 * branching on activeRoom.isAssistantRoom.
 *
 * Hook order is load-bearing:
 *   stores → settings → draft → page → engines → recording → actions → view
 * The recording hook's callbacks close over `pipeline`, so the pipeline must
 * exist first. Nothing below the engines block may be reordered above it.
 *
 * Three rules keep entry fast:
 *
 *  - Insets come from useSafeAreaInsets, not SafeAreaView. SafeAreaView
 *    measures and then pads on a second pass, so the header renders at y=0 for
 *    one frame and drops — that is the jump.
 *  - Sheets and the menu host mount after the navigation transition
 *    (useDeferredReady) and only once opened (sheets.mounted).
 *  - Messages are never awaited. useMessagePage paints whatever the in-memory
 *    window holds — instantly for a warm room, empty for a cold one — and rows
 *    arrive a frame later.
 */
import { useRoomIdParam } from '../../features/room/roomIdParam';
import { useReadWhileFocused } from '../../features/rooms/useRoomUnread';
import { can } from '../../platform/capabilities';
import { colorOfId } from '../../utils/idColor';
import { useServerMembers } from '../../services/server/serverSync';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePendingAttachments, addPendingText } from '../../features/room/attachments';
import { MediaViewerContext } from '../../features/room/roomMedia';
import RoomMediaViewer from '../../components/room/RoomMediaViewer';
import { View, Text, Dimensions, Keyboard, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import Animated from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSelector, useStore } from 'react-redux';
import { clearActiveRoom, deleteRoom, setActiveRoom, updateRoomMeta } from '../../store/slices/roomsSlice';
import { openAssistantSettings, assistantSettingsAccess } from '../../features/servers/openAssistantSettings';
import VisitorSheet from '../../components/room/VisitorSheet';

import audioService from '../../services/audioService';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

import { useTTS } from '../../hooks/useTTS';
import { useLLM } from '../../hooks/useLLM';
import { useMessageAudio } from '../../hooks/useMessageAudio';
import { useTranslationPipeline } from '../../hooks/useTranslationPipeline';
import { useAssistantChat } from '../../features/room/useAssistantChat';
import { useRoomDraft } from '../../features/room/useRoomDraft';
import { useRoomSettings } from '../../features/room/useRoomSettings';
import { useMessagePage } from '../../features/room/useMessagePage';

import { useCollapsibleParticipants } from '../../features/room/useCollapsibleParticipants';
import { openDirectRoom, isDirectWith } from '../../features/rooms/directRoom';
import { useRoomStores } from '../../features/room/useRoomStores';
import { useConfirm } from '../../features/room/useConfirm';
import { useDeferredReady } from '../../features/room/useDeferredReady';
import { useRoomSheets } from '../../features/room/useRoomSheets';
import { transcriptionConnection } from '../../services/llm/transcribe';
import { setOpenRoom } from '../../services/e2e/privacy';
import { useRoomRecording } from '../../features/room/useRoomRecording';
import { useRoomTranslation } from '../../features/room/useRoomTranslation';
import { useVoiceNote } from '../../features/room/useVoiceNote';
import { useRoomComposer, focusesOnOpen } from '../../features/room/useRoomComposer';
import { useRoomSelection } from '../../features/room/useRoomSelection';
import { useMessageActions } from '../../features/room/useMessageActions';
import { useRoomActions } from '../../features/room/useRoomActions';

import { SelectionContext } from '../../features/room/selectionStore';
import { LiveTranscriptContext } from '../../features/room/liveTranscriptStore';
import { MenuContext } from '../../features/room/menuStore';

import { translationHints } from '../../constants/roomSettings';
import { LANGUAGES } from '../../constants/languages';

import KeyboardShell, { KeyboardPinned } from '../../components/chat/KeyboardShell';
const st0 = { pinTop: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5 } };
import MessageSkeleton from '../../components/room/MessageSkeleton';
import RoomTopBar from '../../components/room/RoomTopBar';
import HideWhileSelecting from '../../components/room/HideWhileSelecting';
import RoomSheets from '../../components/room/RoomSheets';
import MessageInfoSheet from '../../components/room/MessageInfoSheet';
import { roomStyles } from '../../components/room/roomStyles';
import ChatInput from '../../components/chat/ChatInput';
import MessageList from '../../components/room/MessageList';
import ParticipantBar from '../../components/room/ParticipantBar';
import LiveTranscriptBubble from '../../components/room/bubble/LiveTranscriptBubble';
import MenuHost from '../../components/chat/MenuHost';
import useRoomEmptyHint from '../../features/room/useRoomEmptyHint';
import DockedPlayerBar from '../../components/audio/DockedPlayerBar';
import RoomJobsDock from '../../components/room/RoomJobsDock';
import { cancelJob } from '../../services/jobs/jobs';
import { openJob as openJobTarget, openOver } from '../../features/jobs/openJob';
import AttachmentTray from '../../components/room/AttachmentTray';
import AssistantPickerSheet from '../../components/rooms/AssistantPickerSheet';
import EntityProfileSheet from '../../components/rooms/EntityProfileSheet';
import SpiritBanner from '../../components/room/SpiritBanner';
import SelectTextSheet from '../../components/room/SelectTextSheet';
import MentionSuggestions, { completeMention } from '../../components/chat/MentionSuggestions';
import TypingLine from '../../components/room/TypingLine';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { notify } from '../../ui/notifyStore';
import ServerAssistantSheet from '../../components/servers/ServerAssistantSheet';
import UserProfileSheet from '../../components/people/UserProfileSheet';
import { answersUnmentioned } from '../../features/room/listen';
import { splitThinking } from '../../features/room/thinking';
import ThinkingLine from '../../components/room/ThinkingLine';
import { useMentionPools, setMentionHandler, assistantHandle, mentionPool } from '../../features/people/mentions';
import { openTag } from '../../features/people/openTag';
import { useTyping } from '../../features/room/typingStore';
import { sendTyping, loadReads, markRoomRead, useHostSeq, roomGuests } from '../../services/server/roomSync';
import { peopleFromMessages } from '../../features/rooms/roomPeople';
import { useRoomPeopleList, withoutLocalSelf } from '../../features/rooms/participantsStore';
import { picFromMembers } from '../../features/people/accountPic';
import { useRoomCall, amIn } from '../../services/calls/callStore';
import { joinCall } from '../../services/calls/calls';
import { connectionOf, linkedInstance, useHostDown, useServerStatus } from '../../services/server/instances';
import { findAccount, roomPeople } from '../../services/server/serverSync';
import { useSpirit, setSpirit, toggleAsking, stopAsking } from '../../features/room/spirits';
import { useWebDrop } from '../../features/room/useWebDrop';

// Chat replies are hidden here: the streaming bubble already shows them. They
// appear in the Notebook's dock, where they can be cancelled from elsewhere.
const ROOM_DOCK_HIDDEN = ['tts', 'chat'];

const LANG_OPTIONS = LANGUAGES.map(l => ({
  id: l.code, label: l.nativeName || l.name, name: l.name, flag: l.flag,
}));
const SCREEN_H = Dimensions.get('window').height;

export default function RoomScreen({ route, navigation }) {
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const s = roomStyles(theme);

  const { roomCode } = route.params || {};
  const roomId = useRoomIdParam(route.params?.roomId);   // round 133: a link from another device
  // Opened to show one message (Message info → Go to message): jump once.

  // Tapping a participant: an assistant shows its profile; a person has no
  // screen yet (guests have nothing to show).
  // The participants row works EXACTLY like the entity bar on Conversations
  // (the same hook): it SLIDES (a transform) over the top of the
  // conversation, clipped at the header's edge, so it hides completely; the
  // list reserves a CONSTANT space for it. Scrolling hides it, scrolling back
  // shows it, a drag down on the header opens it. (Earlier versions changed a
  // HEIGHT: that resized the list, moved its scroll, and fired the collapse
  // again — the bar jumped or wouldn't open.)
  const pbar = useCollapsibleParticipants();
  // Photos waiting in the tray: the send button works without text.
  const pendingPhotos = usePendingAttachments(roomId).length;
  // The media viewer (photos and videos of this conversation).
  const [mediaStart, setMediaStart] = useState(null);
  const openMedia = useCallback((id) => setMediaStart(id), []);
  const closeMedia = useCallback(() => setMediaStart(null), []);
  const [barH, setBarH] = useState(0);
  const [profileFor, setProfileFor] = useState(null);
  const returnToInfo = useRef(false);
  const pendingParticipant = useRef(null);
  const contacts = useSelector(st => st.contacts.contacts);   // before its first use (scripts/check-tdz.js)
  // A person (a server room's participant, a mention): their profile (round 36 S6).
  const [personFor, setPersonFor] = useState(null);
  const [visitorFor, setVisitorFor] = useState(null);
  // A participant (the bar over the room, the room's info) → their sheet,
  // people included (round 40 H5) — the same as tapping their message's avatar.
  const openParticipant = useCallback((p) => {
    if (p?.person) { setPersonFor(p.person); return; }
    if (!p?.userId) return;
    // Round 133: you → your own profile (your picture and colour), not "Contact" with a colour from an id.
    if (p.isMe) { openSelfRef.current?.(); return; }
    openAvatarRef.current?.(p.isAssistant ? { role: 'assistant', assistantId: p.userId } : { role: 'user', userId: p.userId, displayName: p.displayName });
  }, []);
  const openAvatarRef = useRef(null);
  const openSelfRef = useRef(null);


  const clearFocus = useCallback(() => navigation.setParams({ focusMessageId: undefined }), [navigation]);

  // Inviting an assistant into this conversation (roomActions → Add an
  // assistant). One assistant answers per room, so this sets or replaces it.
  // The full records: the picker shows each assistant's avatar and line.
  // In a SERVER room only the server's assistants can be added (round 36 S1).
  // Round 132: a synced room opened from the general Rooms list may carry only its host (sync.instanceId):
  // its server is found by that too, so its assistants are the server's, not same-id ones on this device.
  const roomServer = useSelector(st => {
    const rm = (st.rooms.rooms || []).find(r => r.id === roomId);
    const servers = st.contacts.servers || [];
    if (rm?.serverId) return servers.find(x => x.id === rm.serverId) || null;
    const inst = rm?.sync?.instanceId;
    return inst ? servers.find(x => x.instanceId === inst) || null : null;
  });
  // A message's avatar (round 38 U3): a person → their profile; an assistant →
  // its profile here, or (a server's assistant not on this phone) its server sheet.
  const myUserId = useSelector(st => st.auth?.user?.id || null);
  const myAvatarUri = useSelector(st => st.ui?.myAvatarUri || null);
  const myColor = useSelector(st => st.ui?.myColor || null);
  const roomSyncInstance = useSelector(st => (st.rooms.rooms || []).find(r => r.id === roomId)?.sync?.instanceId || null);
  const [serverAssistantFor, setServerAssistantFor] = useState(null);
  const openAvatar = useCallback((m) => {
    if (!m) return;
    if (m.role === 'assistant') {
      const id = m.assistantId || m.userId;
      const local = contacts.find(c => c.id === id && c.type === 'assistant');
      const sa = (roomServer?.assistants || []).find(x => x.id === id);
      // Round 132: in a server's room, its assistant is the SERVER's — unless it is yours to edit (you put
      // it there). A same-id one on this device (the built-in Vexy) is another assistant: "it opens for
      // another assistant".
      if (sa && assistantSettingsAccess({ server: roomServer, assistantId: id, contacts, userId: myUserId }) !== 'owner') { setServerAssistantFor(sa); return; }
      if (local) { setProfileFor(local); return; }
      if (sa) setServerAssistantFor(sa);
      return;
    }
    if (!m.userId) return;
    // Round 131: someone who wrote through the API — their own card, not a member's or contact's.
    if (m.visitor || String(m.userId).startsWith('visitor:')) { setVisitorFor({ userId: m.userId, name: m.displayName || null }); return; }
    if (m.userId && (m.userId === myUserId || m.userId === selfAccountRef.current)) { openSelfRef.current?.(); return; }
    setPersonFor({ accountId: m.userId, name: m.displayName || null, instanceId: roomSyncInstance });
  }, [contacts, roomServer, roomSyncInstance, myUserId]);
  const selfAccountRef = useRef(null);
  openAvatarRef.current = openAvatar;
  const assistantOptions = useMemo(() => {
    const all = contacts.filter(c => c.type === 'assistant');
    if (!roomServer) return all;
    const ids = new Set((roomServer.assistants || []).map(a => a.id));
    return all.filter(c => ids.has(c.id));
  }, [contacts, roomServer]);
  const pickAssistant = useCallback(
    (ids) => room.addAssistants([].concat(ids).map(id => contacts.find(c => c.id === id)).filter(Boolean)),
    // `room` is created below; the callback runs only from the sheet.
    [contacts], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Narrow selectors: `useSelector(st => st.rooms)` re-renders the screen on
  // every unrelated change in the slice, including other rooms' messages.
  // This screen's room, held while the screen is mounted: activeRoom is
  // global, and another screen (or leaving) may change it while this one is
  // still visible, e.g. during the pop animation.
  const liveActiveRoom   = useSelector(st => st.rooms.activeRoom);
  const heldRoom         = useRef(null);
  if (liveActiveRoom && liveActiveRoom.id === roomId) heldRoom.current = liveActiveRoom;
  // Opened without making it active (a link from elsewhere): the room from the list, so the
  // title, colours and participants are there from the first frame.
  const listedRoom       = useSelector(st => (heldRoom.current || liveActiveRoom?.id === roomId ? null : st.rooms.rooms.find(r => r.id === roomId) || null));
  const activeRoom       = heldRoom.current || (liveActiveRoom?.id === roomId ? liveActiveRoom : listedRoom);
  const participants     = useSelector(st => st.rooms.participants);
  const playerTrackId    = useSelector(st => st.player.track?.messageId);
  const playerStatus     = useSelector(st => st.player.status);
  const autoSpeakReplies = useSelector(st => st.ui.autoSpeakReplies);
  const micMode          = useSelector(st => st.ui.micMode);   // 'tap' | 'hold'
  const appLanguage      = useSelector(st => st.ui.appLanguage);
  const store = useStore();
  // Opened by a bare link: make it the active room (services read it from there).
  useEffect(() => {
    if (listedRoom && store.getState().rooms.activeRoom?.id !== roomId) store.dispatch(setActiveRoom(listedRoom));
  }, [listedRoom, roomId, store]);
  // A new chat left without a single message goes away (it never showed in the list).
  useEffect(() => () => {
    const st = store.getState().rooms || {};
    const r = (st.rooms || []).find(x => x.id === roomId);
    if (!r?.draft) return;
    // Something typed but not sent: keep the chat (and show it in the list).
    if (st.drafts?.[roomId]?.text) store.dispatch(updateRoomMeta({ roomId, changes: { draft: false } }));
    else store.dispatch(deleteRoom(roomId));
  }, [roomId, store]);
  // Clear the active room when this screen is gone — after the pop animation,
  // whether the user tapped Back or swiped — and only if it's still ours.
  useEffect(() => () => {
    if (store.getState().rooms.activeRoom?.id === roomId) store.dispatch(clearActiveRoom());
  }, [roomId, store]);
  const { isGuest, user, guestDisplayName, guestId } = useSelector(st => st.auth);

  // In a room on a host (a server's, or synced), "me" is my ACCOUNT there —
  // not this phone's guest (round 41 S5: I showed as "Guest" among the
  // participants, and my avatar opened that guest).
  const hostMe = useSelector(st => {
    // …also in a room with a person of a host (round 47 R1), before it synced.
    const person = activeRoom?.contactId ? (st.contacts?.contacts || []).find(c => c.id === activeRoom.contactId && c.type === 'person') : null;
    const iid = activeRoom?.sync?.instanceId || person?.instanceId;
    const inst = iid ? (st.instances?.list || []).find(i => i.id === iid) : null;
    return inst?.accountId ? inst : null;
  });
  const currentUserId   = isGuest ? guestId : user?.id;
  const displayName     = isGuest ? (guestDisplayName || 'Guest') : (user?.displayName || 'User');
  // How I appear among the participants (the notes and sessions keep this phone's id).
  const meId   = hostMe?.accountId || currentUserId;
  // A host account still named "Guest" (made before a name was set): its @handle instead (round 50).
  const meName = hostMe ? ((hostMe.displayName && !/^guest$/i.test(hostMe.displayName) ? hostMe.displayName : null) || (hostMe.handle ? `@${hostMe.handle}` : displayName)) : displayName;
  const code            = roomCode || activeRoom?.code || '';
  const isAssistantRoom = !!activeRoom?.isAssistantRoom;
  const roomTitle       = activeRoom?.title || code || t('room.info.untitled', 'Room');

  // The room carries a copy of the assistant from when it was created. Prefer
  // the live record from contacts, so edits (blueprint, provider, knowledge)
  // apply to existing conversations too; fall back to the copy if the
  // assistant was deleted.
  const roomAssistant   = activeRoom?.assistant;
  const liveAssistant   = useSelector(st => (roomAssistant?.id
    ? st.contacts.contacts.find(c => c.id === roomAssistant.id)
    : null));
  const assistant       = liveAssistant || roomAssistant;

  // A long paste becomes an attached text document in this room.
  const onLongPaste = useCallback((text) => {
    // With an assistant: an attachment in the composer, sent (and saved)
    // only with your message. A room with people keeps the import.
    // Every room (round 51): a long paste waits in the attach row and goes only with your
    // message — in a room with people it used to be sent at once (and an assistant answered it).
    addPendingText(roomId, text);
  }, [roomId]);


  // The room's assistant belongs in the participants row: inviting one used
  // to change who answers without showing anywhere.
  // ONE list of who is in the room, for the bar AND the info sheet, built from
  // the room itself: you, the room's assistant, the other person, plus
  // whoever the live connection reports. It used to come only from the live
  // connection, so a room opened from Conversations showed nobody, and the
  // assistant appeared in the bar but not in the info sheet.
  const roomMembers = useServerMembers(activeRoom?.serverId || null);
  const roomServerAssistants = useSelector(st => (activeRoom?.serverId ? (st.contacts?.servers || []).find(x => x.id === activeRoom.serverId)?.assistants : null));
  const page = useMessagePage(roomId);
  // Everyone who is in this room (round 49): kept apart from the messages — the
  // host's list (a server room: who wrote; your own room: its guests), 20 at a
  // time, shown at once from the phone's copy; who wrote among the loaded
  // messages only while there is neither.
  const syncIid = activeRoom?.sync?.instanceId || null;
  const syncRid = activeRoom?.sync?.roomId || null;
  const syncSid = activeRoom?.sync?.serverId || null;
  const fetchPeople = useMemo(() => {
    if (!syncIid || !syncRid) return null;
    if (syncSid) return (offset, limit) => roomPeople(syncIid, syncRid, { offset, limit });
    return (offset) => (offset ? Promise.resolve({ people: [], more: false }) : roomGuests(roomId).then(g => ({ people: g || [], more: false })));
  }, [syncIid, syncRid, syncSid, roomId]);
  // Asked again once the host answers (round 91: opened before connecting → nobody but me).
  const hostUp = useServerStatus(syncIid || null)?.status === 'online';
  const peopleList = useRoomPeopleList(roomId, fetchPeople, [activeRoom?.guestIds?.length, hostUp]);
  const roomGuestsList = useMemo(() => withoutLocalSelf(
    peopleList.people || (syncIid ? peopleFromMessages((page.data || []).slice(0, 300), hostMe) : []),
    { hostAccountId: hostMe?.accountId || null, localIds: [guestId, user?.id] },
  ), [peopleList.people, syncSid, page.data, hostMe, guestId, user?.id]);
  // Round 131: the assistants that wrote here, kept on the room (on this device only — never sent to
  // the host, so who answers there does not change): an assistant's card lists this room among its rooms
  // (Vexy's card showed none on the desktop, where synced rooms carry no assistants of their own).
  const wroteIds = useMemo(() => {
    const out = [];
    for (const m of (page.data || []).slice(0, 300)) { const aid = m.role === 'assistant' ? (m.assistantId || m.userId) : null; if (aid && !out.includes(aid)) out.push(aid); }
    return out.join(',');
  }, [page.data]);
  useEffect(() => {
    if (!wroteIds || !activeRoom?.id) return;
    const had = activeRoom.seenAssistantIds || [];
    const add = wroteIds.split(',').filter(x => !had.includes(x));
    if (add.length) store.dispatch(updateRoomMeta({ roomId: activeRoom.id, changes: { seenAssistantIds: [...had, ...add].slice(-20) } }));
  }, [wroteIds, activeRoom?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const participantsWithAssistant = useMemo(() => {
    const byId = new Map();
    const put = (p) => { if (p?.userId && !byId.has(p.userId)) byId.set(p.userId, p); };
    // Every assistant in the room (invited ones too), the default one first.
    // Round 125: and every assistant that WROTE here — a goal's assistant posts its checks into the room
    // it was linked to without being one of the room's own (it was in no participants list).
    const wrote = [];
    for (const m of (page.data || []).slice(0, 300)) {
      const aid = m.role === 'assistant' ? (m.assistantId || m.userId) : null;
      if (aid && !wrote.some(x => x.id === aid)) wrote.push({ id: aid, name: m.displayName || null, color: m.avatarColor || null });
    }
    const ids = [...new Set([assistant?.id, ...(activeRoom?.assistantIds || []), ...wrote.map(w => w.id)].filter(Boolean))];
    ids.forEach((id) => {
      const a = id === assistant?.id ? assistant : contacts.find(c => c.id === id && c.type === 'assistant');
      const w = !a && wrote.find(x => x.id === id);
      if (a) put({ userId: a.id, displayName: a.name, avatarColor: a.avatarColor, avatarUri: a.avatarUri || null, avatarIcon: a.avatarIcon || null, isAssistant: true, lang: null });
      else if (w?.name) put({ userId: w.id, displayName: w.name, avatarColor: w.color, avatarUri: null, avatarIcon: null, isAssistant: true, lang: null });
    });
    // Round 132 ("the avatar of me is not displayed" in the participants bar and room info): your picture.
    put({ userId: meId, displayName: meName, avatarColor: myColor || user?.avatarColor || null, avatarUri: myAvatarUri, isMe: true, accountId: hostMe?.accountId || null });
    // On a host, only its account is me: this phone's guest (written while not connected) is not listed (round 49).
    const localSelf = new Set(hostMe?.accountId ? [guestId, user?.id].filter(id => id && id !== hostMe.accountId) : []);
    // Round 78: my messages written on another device (or before signing in again) carried that
    // device's own id — me again, in other colours. On a host, an entry with my name is me.
    const myNames = new Set([meName, hostMe?.displayName, hostMe?.handle ? `@${hostMe.handle}` : null].filter(Boolean));
    (participants || []).forEach((p) => {
      if (localSelf.has(p?.userId)) return;
      // (Never someone listed among the host's members: a real account with the same name.)
      if (hostMe?.accountId && !p?.isAssistant && p?.userId !== hostMe.accountId && myNames.has(p?.displayName)
        && !(roomMembers || []).some(m => m.id === p.userId)) return;
      put(p);
    });
    const iid = activeRoom?.sync?.instanceId;
    for (const g of roomGuestsList) {
      if (g.id === meId) continue;
      put({ userId: g.id, displayName: g.displayName || (g.handle ? `@${g.handle}` : '…'), handle: g.handle || null, avatarColor: g.color || null,
        avatarUri: iid ? picFromMembers(iid, g.id) : null, person: { accountId: g.id, name: g.displayName || g.handle, handle: g.handle, instanceId: iid } });
    }
    const contact = activeRoom?.contactId && contacts.find(c => c.id === activeRoom.contactId && c.type !== 'assistant');
    // A person contact is THEIR ACCOUNT (round 50): one entry, not a second one under the contact's id
    // (same name, another colour) — and it opens the same profile as anywhere else.
    if (contact?.type === 'person' && contact.accountId) {
      const iid2 = contact.instanceId || iid;
      if (!byId.has(contact.accountId)) put({ userId: contact.accountId, displayName: contact.name, avatarColor: contact.avatarColor || null, avatarUri: contact.avatarUri || null,
        person: { accountId: contact.accountId, name: contact.name, handle: contact.handle || null, instanceId: iid2 } });
    } else if (contact) put({ userId: contact.id, displayName: contact.name, avatarColor: contact.avatarColor });
    // People: their picture and colour from the server's members, else a colour of their id (round 43 U2).
    const mem = new Map((roomMembers || []).map(m => [m.id, m]));
    // Assistants: their picture (round 44 R1) — yours, or the server's copy of it.
    const sas = new Map((roomServerAssistants || []).map(a => [a.id, a]));
    return [...byId.values()].map((p) => {
      if (p.isAssistant) {
        const sa = sas.get(p.userId);
        // Round 132: the server's own (not yours to edit) — opened as the server's, never as a same-id
        // assistant on this device (the built-in Vexy put on a server).
        const serverOnly = !!sa && !!roomServer && assistantSettingsAccess({ server: roomServer, assistantId: p.userId, contacts, userId: myUserId }) !== 'owner';
        return { ...p, serverOnly, avatarUri: (serverOnly ? sa?.avatarUri : null) || p.avatarUri || sa?.avatarUri || null, avatarIcon: p.avatarIcon || sa?.icon || null, avatarColor: p.avatarColor || sa?.color || null };
      }
      const m = mem.get(p.userId) || (p.accountId ? mem.get(p.accountId) : null);
      return { ...p, avatarUri: p.avatarUri || m?.avatarUri || null, avatarColor: p.avatarColor || m?.color || colorOfId(p.userId) };
    });
  }, [participants, assistant, meId, meName, hostMe?.accountId, user?.avatarColor, activeRoom?.contactId, activeRoom?.assistantIds, contacts, roomMembers, roomServerAssistants, roomGuestsList, activeRoom?.sync?.instanceId, guestId, user?.id, page.data, myAvatarUri, roomServer, myUserId, myColor]);
  // Round 133: your own profile from this room — your account on its host when it has one.
  selfAccountRef.current = hostMe?.accountId || null;
  openSelfRef.current = () => setPersonFor({
    self: true, accountId: hostMe?.accountId || user?.id || 'me', instanceId: hostMe?.accountId ? roomSyncInstance : null,
    name: meName || t('profile.you', 'You'), handle: hostMe?.handle || null, avatarUri: myAvatarUri, avatarColor: myColor || user?.avatarColor || null,
  });
  // A room with an assistant that someone else joined (round 82): the assistant answers only when
  // @mentioned — it answered every message once a person was invited into it.
  const othersHere = useMemo(() => participantsWithAssistant.some(p => !p.isAssistant && !p.isMe), [participantsWithAssistant]);
  // …unless the room says otherwise (round 85: Room settings → Assistants here answer).
  const answersAll = isAssistantRoom && answersUnmentioned(activeRoom, othersHere);

  // Who "@" can address: the room's participants (assistants today).
  const mentionables = useMemo(() => participantsWithAssistant
    .filter(p => !p.isMe && p.userId !== currentUserId)
    .map(p => {
      const a = p.isAssistant ? contacts.find(c => c.id === p.userId) : null;
      return { id: p.userId, name: p.displayName, handle: p.isAssistant ? assistantHandle(a || { name: p.displayName }) : (p.handle || null), isAssistant: !!p.isAssistant, icon: a?.avatarIcon, color: p.avatarColor, uri: a?.avatarUri };
    }), [participantsWithAssistant, currentUserId, contacts]);

  // @people and #spaces / #servers from the room's host (round 36 S13).
  const pools = useMentionPools(activeRoom);
  // In a server's room: only its assistants and members (round 42 A2).
  // Round 85 (asked for): a server's room offers its members and its assistants — nobody else; any
  // other room offers everyone in it (all its participants, not only who wrote), not your contacts.
  const mentionPeople = useMemo(() => mentionPool(mentionables, pools.people, pools.server), [mentionables, pools.people, pools.server]);
  const mentionScope = useMemo(() => ({ roomId, serverId: activeRoom?.serverId || null }), [roomId, activeRoom?.serverId]);
  // Taps on @handle / #tag in messages.
  useEffect(() => setMentionHandler((token) => {
    if (token.startsWith('@')) {
      const h = token.slice(1).toLowerCase();
      // An assistant (round 85: tapping @vexy said "nobody with @vexy"): its profile.
      const who = [...mentionPeople, ...contacts.filter(x => x.type === 'assistant').map(a => ({ id: a.id, handle: assistantHandle(a), isAssistant: true }))]
        .find(x => x.isAssistant && (x.handle || '').toLowerCase() === h);
      if (who) { openAvatarRef.current?.({ role: 'assistant', assistantId: String(who.id).replace(/^sa:/, '') }); return; }
      const p = pools.people.find(x => (x.handle || '').toLowerCase() === h) || mentionPeople.find(x => !x.isAssistant && (x.handle || '').toLowerCase() === h);
      if (p && !p.isAssistant) { setPersonFor({ accountId: p.id, name: p.name, handle: p.handle, instanceId: pools.hostId }); return; }
      const inst = pools.hostId;
      if (inst) {
        findAccount(inst, h).then((a) => (a
          ? setPersonFor({ accountId: a.id, name: a.displayName || `@${a.handle}`, handle: a.handle, instanceId: inst })
          : notify({ kind: 'info', icon: 'at-sign', text: t('people.noSuchHandle', 'Nobody with {{handle}} on this host', { handle: token }) }))).catch(() => {});
      }
      return;
    }
    openTag(token.slice(1), { pools, navigation, t });
  }), [pools, navigation, t, mentionPeople, contacts]);
  const typing = useTyping(roomId);
  // Replies with nothing to show yet: not bubbles — the line above the composer (round 85).
  const { shown: listData, thinking: thinkingRaw } = useMemo(() => splitThinking(page.data), [page.data]);
  const thinkingPeople = useMemo(() => thinkingRaw.map((x) => {
    const p = participantsWithAssistant.find(q => q.isAssistant && q.userId === x.id);
    const a = contacts.find(q => q.id === x.id && q.type === 'assistant');
    return { id: x.id, activity: typeof x.activity === 'string' ? x.activity : null, name: x.name || p?.displayName || a?.name || null, color: p?.avatarColor || a?.avatarColor || null, icon: p?.avatarIcon || a?.avatarIcon || null, uri: p?.avatarUri || a?.avatarUri || null };
  }), [thinkingRaw, participantsWithAssistant, contacts]);
  const onDraftChange = useCallback((text) => { draftSetRef.current?.(text); if (text) sendTyping(roomId); }, [roomId]);
  const draftSetRef = useRef(null);
  // Back in the room: catch up with what the host has (a dropped socket, a phone asleep).
  useFocusEffect(useCallback(() => {
    const sync = activeRoom?.sync;
    if (sync) connectionOf(sync.instanceId)?.follow(sync.roomId).catch(() => {});
  }, [activeRoom?.sync?.roomId])); // eslint-disable-line react-hooks/exhaustive-deps

  // Round 96: an encrypted room on screen — translation, speech to text and assistants stay on this
  // device while it is open.
  useFocusEffect(useCallback(() => {
    setOpenRoom(activeRoom?.e2e ? activeRoom : null);
    return () => setOpenRoom(null);
  }, [activeRoom?.id, activeRoom?.e2e])); // eslint-disable-line react-hooks/exhaustive-deps

  // Read while open (round 56) — shared with the call screen (round 64).
  useReadWhileFocused(roomId);

  // A call here (round 45 V1): the row shows who is in it, whatever the room.
  const callRaw = useRoomCall(roomId);
  // Its host down (round 49): no call shown — no green phone, no badge, no "join again".
  const callHostDown = useHostDown(activeRoom?.sync?.instanceId || null);
  const call = callHostDown ? null : callRaw;
  const callLive = !!call && ((call.people || []).length > 0 || !!call.ring || !!(call.ringing || []).length);
  // A 1:1 chat with an assistant needs no participants row: it's you and it.
  const showParticipants = callLive || !(isAssistantRoom
    && participantsWithAssistant.filter(p => p.isAssistant).length < 2
    && participantsWithAssistant.every(p => p.isAssistant || p.isMe || p.userId === currentUserId));
  // The row just appeared (an assistant was added): show it. While it was not
  // there, scrolling had already moved the bar to "hidden", so it flashed in
  // and slid away at once (round 30 B5).
  useEffect(() => {
    if (showParticipants) pbar.show();
  }, [showParticipants, pbar.show]);   // eslint-disable-line react-hooks/exhaustive-deps


  const { selectionStore, liveStore, menuStore } = useRoomStores();
  const { confirm, ask, close: closeConfirm, run: runConfirm } = useConfirm();
  const sheets = useRoomSheets();
  const ready = useDeferredReady();

  // roomId, not activeRoom.id — activeRoom is null on the first render after a
  // cold start, and this hook must be called unconditionally.
  const [settings, updateSettings, setRoute] = useRoomSettings(roomId);
  const translateOn = settings.translationMode !== 'off';


  const hints = useMemo(() => translationHints(settings), [settings]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const getSettings = useCallback(() => settingsRef.current, []);

  const draft = useRoomDraft(roomId);
  draftSetRef.current = draft.setText;

  // ── Calls and read marks (round 45 V1/M7) ──
  const synced = !!activeRoom?.sync;
  useEffect(() => { if (synced) loadReads(roomId).catch(() => {}); }, [roomId, synced]);
  // Read up to the newest message on the host, while this room is open.
  const newestId = page.data?.[0]?.id || null;
  const newestSeq = useHostSeq(synced ? newestId : null);
  useEffect(() => { if (synced && newestSeq > 0) markRoomRead(roomId, newestSeq); }, [roomId, synced, newestSeq]);
  const openCall = useCallback(async () => {
    try {
      const inst = linkedInstance(activeRoom?.sync?.instanceId);
      const mine = inst?.accountId;
      // Already in it (THIS device), or an assistant ringing: the call screen (it picks up there).
      if (!amIn(call, mine, inst?.deviceId) && !call?.ring && !(call?.ringing || []).some(r => r.account === mine)) await joinCall(roomId, { title: activeRoom?.title || null });
      // The call under this room (it was opened from it): back to it, never a second one on top (round 47 K10).
      const routes = navigation.getState?.()?.routes || [];
      const below = routes[routes.length - 2];
      if (below?.name === 'Call' && below.params?.roomId === roomId) navigation.goBack();
      else navigation.navigate('Call', { roomId });
    } catch (e) {
      notify({ kind: 'error', icon: 'phone-off', text: t('call.couldNotStart', 'Could not start the call'), detail: e?.message });
    }
  }, [activeRoom?.sync?.instanceId, call, roomId, navigation, t]);

  // ── Engines ─────────────────────────────────────────────────────────────
  const { speak, stop: stopTTS } = useTTS();

  // The whole record, not picked fields: blueprint (compiled prompt),
  // knowledge scope, connectionId and tracks all ride on it.
  const llm = useLLM({
    assistant,
    historyKey: roomId,          // history survives leaving the room
    userId: currentUserId,       // whose notes it reads and writes
  });

  const ttsEnabled = autoSpeakReplies;

  const pipeline = useTranslationPipeline({
    roomId, currentUserId, displayName,
    participants,
    targetLang: settings.targetLang,
    langRoutes: settings.langRoutes,
    hints, translateOn,
    ttsEnabled: ttsEnabled && settings.speakTranslations,
    speak,
  });

  const assistantChat = useAssistantChat({
    roomId, assistant, currentUserId, displayName, llm, ttsEnabled, speak,
  });

  const audio = useMessageAudio({ roomId, roomCode: code, assistantId: assistant?.id || null });

  // ── Recording ───────────────────────────────────────────────────────────
  const voiceHandsFree = useSelector(st => !!st.ui?.voiceHandsFree);
  // Round 96: speech to text routed to a provider hears every language — no language picker.
  const connectionsNow = useSelector(st => st.connections?.connections);   // re-read when routing changes
  const sttAuto = useMemo(() => !activeRoom?.e2e && !!transcriptionConnection(), [connectionsNow, activeRoom?.e2e]);   // eslint-disable-line react-hooks/exhaustive-deps
  const autoSendRef = useRef(null);
  const recording = useRoomRecording({
    liveStore, pipeline, getSettings,
    translateOn,
    liveTranslateOn: settings.liveTranslate,
    targetLang: settings.targetLang,
    minChars: settings.minDetectChars,
    hints, isAssistantRoom, appLanguage, ask, t,
    // Hands-free voice mode (round 86, Settings → Rooms): each pause sends what you said.
    handsFree: voiceHandsFree,
    onAutoSend: (text) => autoSendRef.current?.(text),
  });

  // ── Feature hooks ───────────────────────────────────────────────────────
  const { translateMessage, removeTranslation, setViewLang } =
    useRoomTranslation({ roomId, hints, setRoute });

  // The spirit: an assistant you can ask inside this conversation, privately
  // (features/room/spirits.js). Defaults to the room's own assistant, else
  // the built-in one.
  const spiritState = useSpirit(roomId);
  const [spiritPicker, setSpiritPicker] = useState(false);
  const spiritAssistant = useMemo(() => {
    const byId = (id) => contacts.find(c => c.id === id && c.type === 'assistant');
    return byId(spiritState.assistantId)
      || byId(assistant?.id)
      || contacts.find(c => c.type === 'assistant' && c.isBuiltIn)
      || contacts.find(c => c.type === 'assistant')
      || null;
  }, [contacts, spiritState.assistantId, assistant?.id]);

  const spirit = useMemo(() => (spiritAssistant ? {
    assistant: spiritAssistant,
    asking: spiritState.asking,
    name: spiritAssistant.name,
    icon: spiritAssistant.avatarIcon,
    color: spiritAssistant.avatarColor,
    uri: spiritAssistant.avatarUri,
    onAsk: () => toggleAsking(roomId),
    onChoose: () => setSpiritPicker(true),
  } : null), [spiritAssistant, spiritState.asking, roomId]);

  const composer = useRoomComposer({
    roomId, page, draft, liveStore, llm,
    isAssistantRoom: answersAll, assistant, assistantChat, pipeline, spirit,
  });

  // Hold the mic in text mode → a voice message (round 38 V1).
  const voiceNote = useVoiceNote({
    roomId, assistantId: assistant?.id || null,
    send: composer.sendDirect,
    onDenied: () => ask({
      title: t('room.mic.denied', 'Microphone unavailable'),
      message: t('room.mic.deniedBody', 'Enable microphone access in system settings.'),
      confirmLabel: t('common.ok', 'OK'),
      onConfirm: () => {},
    }),
    onFailed: () => ask({
      title: t('room.voiceNote.failed', 'Could not record'),
      message: t('room.voiceNote.failedBody', 'The microphone could not be opened for a voice message. Try again, or use the speaking mode (tap the mic).'),
      confirmLabel: t('common.ok', 'OK'),
      onConfirm: () => {},
    }),
  });

  const selection = useRoomSelection({
    roomId, selectionStore, menuStore, sheets, ask, t, currentUserId,
  });

  // Message info: hold the id and read the live row, so a reply that
  // finishes while the sheet is open updates in place.
  const [infoTarget, setInfoTarget] = useState(null);
  const infoMessage = useMemo(
    () => (infoTarget ? page.data.find(m => m.id === infoTarget.id) || infoTarget : null),
    [infoTarget, page.data],
  );
  const openMessageInfo = useCallback((m) => setInfoTarget(m), []);
  const closeMessageInfo = useCallback(() => setInfoTarget(null), []);

  // A reply that wrote a Notebook document speaks the DOCUMENT (streamed:
  // playback starts on the first segment). Same message id, so the audio,
  // its job and its player all belong to that reply.
  const resolveSpeech = useCallback((m) => {
    if (!m?.artifactId) return m;
    const a = store.getState().notebook.artifacts.find(x => x.id === m.artifactId);
    return a?.content ? { ...m, originalText: a.content, displayName: a.title } : m;
  }, [store]);

  const { playAudio, cancelAudio, buildMessageContext } = useMessageActions({
    resolveSpeech,
    currentUserId, ownAccountId: hostMe?.accountId || null, t, audio, getSettings, getDraft: composer.getDraft,
    menuStore, selectionStore,
    translateMessage, removeTranslation,
    removeMessages: selection.removeMessages,
    onOpenTranslatePicker: sheets.openTranslatePicker,
    onOpenInfo: openMessageInfo,
  });

  // Over the room: Back returns here (it used to land on the Notebook).
  const openAllJobs = useCallback(() => openOver(navigation, 'Jobs'), [navigation]);
  const openJob = useCallback(job => openJobTarget(job, { navigation, store }), [navigation, store]);

  const onPlayAudio = useCallback((message) => {
    const cur = audioService.getTrack();
    if (cur?.messageId === message.id && message.audio?.status !== 'error') {
      audioService.toggle();
      return;
    }
    playAudio(message);
  }, [playAudio]);

  const room = useRoomActions({
    roomId, activeRoom, code, isAssistantRoom, t, navigation,
    llm, pipeline, stopTTS, ask, sheets,
    assistantId: assistant?.id || null, currentUserId, displayName, selectionStore,
  });
  // Files dragged onto the web app (round 80) are attached to the next message.
  const focusedHere = useIsFocused();
  const dropping = useWebDrop(room.attachContext.attachAssets, focusedHere);

  // Teardown reads the CURRENT handles, not the ones captured on first render.
  // abort, not stop — a half-finished utterance must not commit a message to a
  // room the user has already left.
  const teardownRef = useRef(() => {});
  teardownRef.current = () => {
    recording.teardown();
    stopTTS();
    pipeline.cancel();
  };
  useEffect(() => () => teardownRef.current?.(), []);

  useEffect(() => {
    const off = navigation.addListener('blur', () => Keyboard.dismiss());
    return off;
  }, [navigation]);

  useEffect(() => {
    if (draft.text?.trim()) composer.setInputMode('text');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.text ? 1 : 0]);

  // ── List slots ──────────────────────────────────────────────────────────
  const listHeader = useMemo(() => (
    <LiveTranscriptBubble
      theme={theme}
      onOpenMenu={(e) => menuStore.openFor('pending', null, {
        x: e?.nativeEvent?.pageX,
        y: e?.nativeEvent?.pageY ?? SCREEN_H / 2,
      })}
    />
  ), [theme, menuStore]);

  const emptyHint = useRoomEmptyHint(roomId);

  const listEmpty = useMemo(() => {
    // Known empty → the real empty state, on the first frame, even mid-load.
    if (emptyHint === true) {
      return (
        <View style={s.emptyChat}>
          <View style={[s.emptyIconWrap, { borderColor: theme.colors.borderStrong }]}>
            <Feather name={activeRoom?.e2e ? 'lock' : 'message-square'} size={26} color={theme.colors.textGhost} />
          </View>
          <Text style={s.emptyChatText}>
            {t('room.session.noMessages', 'No messages yet')}
          </Text>
          {/* Round 140: a room with an assistant starts with a few things to ask — one tap sends it. */}
          {isAssistantRoom && answersAll && !!assistant && !activeRoom?.e2e && (
            <View style={{ marginTop: 16, gap: 8, alignItems: 'center', maxWidth: 340, alignSelf: 'center' }}>
              {[t('room.start.can', 'What can you do?'),
                t('room.start.translate', 'Translate “See you tomorrow!” into Japanese'),
                t('room.start.app', 'Make me a small app: a tip calculator'),
                t('room.start.plan', 'Help me plan a weekend in Lisbon')].map(q => (
                <Pressable key={q} onPress={() => autoSendRef.current?.(q)} accessibilityRole="button"
                  style={({ pressed }) => [{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: theme.colors.border, backgroundColor: theme.colors.bgElevated }, pressed && { opacity: 0.75 }]}>
                  <Text style={{ color: theme.colors.textPrimary, fontSize: 14 }}>{q}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {/* Round 96: what an encrypted room means, where it starts. */}
          {activeRoom?.e2e && (
            <Text style={[s.emptyChatText, { fontSize: 12.5, maxWidth: 280, textAlign: 'center', marginTop: 6 }]}>
              {t('e2e.roomEmpty', 'End-to-end encrypted: only its members\' devices can read it. Translation and assistants here work on your device only.')}
            </Text>
          )}
        </View>
      );
    }
    // Known non-empty but rows haven't landed → skeleton, not a flash.
    if (page.loading) return <MessageSkeleton theme={theme} />;
    return null;
  }, [emptyHint, page.loading, s, theme, t, activeRoom?.e2e, isAssistantRoom, answersAll, assistant]);  // eslint-disable-line react-hooks/exhaustive-deps

  // "My" language is what I last actually spoke — never a stored claim about
  // what I speak. Falls back to the app locale until the first detection.
  const myLang = useMemo(
    () => participants.find(p => p.userId === currentUserId)?.lastDetectedLang
      || appLanguage || 'en',
    [participants, currentUserId, appLanguage],
  );

  // What hands-free voice mode sends: the same as Send on a held transcript.
  autoSendRef.current = async (text) => {
    if (answersAll && assistant) await assistantChat.send(text);
    else if (assistantChat.mentions?.(text)) await assistantChat.send(text);
    else await pipeline.sendText(text);
  };
  const pendingContext = useMemo(() => ({
    t,
    post: async () => {
      const { text } = liveStore.get();
      liveStore.reset();
      if (answersAll && assistant) await assistantChat.send(text);
      else if (assistantChat.mentions?.(text)) await assistantChat.send(text);
      else await pipeline.sendText(text);
    },
    edit: () => {
      const { text } = liveStore.get();
      liveStore.reset();
      composer.editPending(text);
    },
    improve: composer.startImproving,
    retry:   () => { liveStore.reset(); recording.start(); },
    discard: () => liveStore.reset(),
  }), [t, liveStore, answersAll, assistant, assistantChat, pipeline,
       composer.editPending, composer.startImproving, recording.start]);

  const onTranslatePick = useCallback((message, lang) => {
    translateMessage(message, lang, { force: true, remember: true });
  }, [translateMessage]);

  // "Couldn't translate — tap to retry": the same language again.
  const onRetryTranslation = useCallback((message) => {
    translateMessage(message, message.translationTarget || myLang, { force: true });
  }, [translateMessage, myLang]);

  // Round 116 ("why chat input placeholder in rooms is still 'Type to translate'"): every room says
  // "Message…" — translating is something a room does, not what you type for.
  const placeholder = composer.improving
    ? t('room.pending.improvePlaceholder', 'How should I change it?')
    : t('room.session.message', 'Message…');

  return (
    <MediaViewerContext.Provider value={openMedia}>
    <View style={[s.container, {
      paddingTop: insets.top,
      // The tab bar is hidden in Room, so nothing else reserves this.
      paddingBottom: insets.bottom,
    }]}>

      <MenuContext.Provider value={menuStore}>
        <LiveTranscriptContext.Provider value={liveStore}>
          <SelectionContext.Provider value={selectionStore}>

            <GestureDetector gesture={pbar.headerGesture}>
            <View collapsable={false}>
            <RoomTopBar
              s={s}
              theme={theme}
              t={t}
              title={roomTitle}
              assistant={assistant}
              isAssistantRoom={isAssistantRoom}
              roomAvatar={activeRoom?.avatarIcon || activeRoom?.avatarColor ? { icon: activeRoom.avatarIcon, color: activeRoom.avatarColor } : null}
              onLeave={room.leave}
              onOpenInfo={sheets.openInfo}
              onOpenActions={sheets.openActions}
              roomId={roomId}
              onCall={openCall}
              callHidden={callHostDown}
              onClearSelection={selection.clearSelection}
              onDeleteSelection={selection.deleteSelection}
              onCopySelection={selection.copySelection}
            />
            </View>
            </GestureDetector>

            {/* Height reserved so the strip arriving after the transition
                doesn't push the list down. */}
            <HideWhileSelecting>
              <RoomJobsDock
                roomId={roomId}
                theme={theme}
                t={t}
                hideKinds={ROOM_DOCK_HIDDEN}
                hostRoomId={activeRoom?.sync?.roomId || null}
                onOpenAll={openAllJobs}
                onOpenJob={openJob}
                onCancel={cancelJob}
              />
            </HideWhileSelecting>

            <DockedPlayerBar
              id={`room:${roomId}`}
              accent={isAssistantRoom ? (assistant?.avatarColor || theme.colors.llm) : undefined}
            />

            <KeyboardShell glide>
              <View style={{ flex: 1, overflow: 'hidden' }}>
              {showParticipants && (
                <KeyboardPinned style={st0.pinTop} pointerEvents="box-none">
                <Animated.View
                  style={[{ backgroundColor: theme.colors.bgBase }, pbar.blockStyle]}
                  onLayout={e => { const h = Math.round(e.nativeEvent.layout.height); if (h && h !== barH) setBarH(h); }}
                >
                  {/* Background extends ABOVE the bar: a pull past the edge
                      moves the bar down, and the gap it leaves stays covered. */}
                  <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -300, height: 300, backgroundColor: theme.colors.bgBase }} />
                  <ParticipantBar
                    onOpenParticipant={openParticipant}
                    participants={participantsWithAssistant}
                    call={call}
                    roomId={roomId}
                    instanceId={activeRoom?.sync?.instanceId || null}
                    onOpenCall={openCall}
                    currentUserId={currentUserId}
                    theme={theme}
                  />
                </Animated.View>
                </KeyboardPinned>
              )}
              <MessageList
                topInset={showParticipants ? barH : 0}
                barOffset={pbar.offset}
                onScroll={pbar.scrollHandler}
                onLayout={pbar.onLayout}
                onContentSizeChange={pbar.onContentSizeChange}
                focusMessageId={route.params?.focusMessageId || null}
                onFocused={clearFocus}
                data={listData}
                hasMore={page.hasMore}
                onLoadMore={page.loadMore}
                onLoadTo={page.loadTo}
                theme={theme}
                myLang={myLang}
                currentUserId={currentUserId}
                ownAccountId={hostMe?.accountId || null}
                currentAudioId={playerTrackId}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                removeClippedSubviews
                isAudioPlaying={playerStatus === 'playing'}
                assistant={assistant}
                onPress={selection.onPress}
                onLongPress={selection.onLongPress}
                onAvatar={openAvatar}
                onPlayAudio={onPlayAudio}
                onCancelAudio={cancelAudio}
                onRemoveTranslation={removeTranslation}
                onRetryTranslation={onRetryTranslation}
                onViewLangChange={setViewLang}
                contentContainerStyle={s.messageList}
                ListHeaderComponent={listHeader}
                ListEmptyComponent={listEmpty}
              />
              </View>
              {/* Round 150: "ask about it" only where an assistant can answer — not between people. */}
              <AttachmentTray roomId={roomId} theme={theme} t={t} ask={isAssistantRoom || !!activeRoom?.assistantIds?.length} />
              {spirit?.asking && (
                <SpiritBanner name={spirit.name} color={spirit.color} theme={theme} t={t}
                  onCancel={() => stopAsking(roomId)} />
              )}
              {thinkingPeople.length > 0 && <ThinkingLine people={thinkingPeople} theme={theme} t={t} />}
              {typing.length > 0 && <TypingLine names={typing.map(x => x.name)} theme={theme} t={t} />}
              <MentionSuggestions
                text={draft.text || ''}
                theme={theme}
                people={mentionPeople}
                scope={mentionScope}
                tags={pools.tags}
                labels={{ spaces: t('room.mention.spaces', 'Spaces'), servers: t('room.mention.servers', 'Servers') }}
                onPick={(token) => draft.setText(completeMention(draft.text || '', token))}
              />
              <ChatInput
                spirit={spirit}
                voiceNote={can('voiceNotes') ? voiceNote : null}
                onLongPaste={onLongPaste}
                mode={composer.inputMode}
                onModeChange={composer.setInputMode}
                micMode={voiceHandsFree ? 'hands' : micMode}
                langAuto={sttAuto}
                isRecording={recording.isRecording}
                onRecordToggle={recording.toggle}
                onRecordStart={recording.start}
                onRecordStop={recording.stop}
                onRecordCancel={recording.cancel}
                waveValues={recording.waveValues}
                inputText={draft.text}
                onInputChange={onDraftChange}
                onSend={composer.handleSend}
                hasAttachments={pendingPhotos > 0}
                onAttach={sheets.toggleAttach}
                showAttach={sheets.attach}
                attachContext={room.attachContext}
                placeholder={placeholder}
                accentColor={isAssistantRoom
                  ? (assistant?.avatarColor || theme.colors.llm)
                  : undefined}
                detectedLang={settings.sttHint === 'auto'
                  ? pipeline.currentSpeakerLangHint()
                  : settings.sttHint}
                onLangBadgePress={sheets.openStt}
                isGenerating={llm.isGenerating}
                onStop={assistantChat.stop}
                editing={composer.editing}
                onCancelEdit={composer.cancelEdit}
                focusKey={composer.inputMode === 'text' && focusesOnOpen() ? roomId : null}
              />
            </KeyboardShell>

            {ready && (
              <MenuHost
                buildMessageContext={buildMessageContext}
                pendingContext={pendingContext}
              />
            )}
          </SelectionContext.Provider>
        </LiveTranscriptContext.Provider>
      </MenuContext.Provider>

      {ready && (
        <>
        {/* Long-press a message: its text as one selectable block. */}
        <SelectTextSheet
          visible={!!sheets.selectFor}
          text={sheets.selectFor?.originalText || ''}
          title={sheets.selectFor?.displayName}
          onClose={sheets.closeSelect}
        />

        {/* A person's profile: a server room's participant, a tapped @mention. */}
        {!!serverAssistantFor && !!roomServer && (
          <ServerAssistantSheet server={roomServer} assistant={serverAssistantFor} onClose={() => setServerAssistantFor(null)}
            // Message: its @handle at the start of what you are writing here (round 41 E3).
            onMention={(a) => { const h = `@${assistantHandle(a)} `; const cur = draft.text || ''; if (!cur.includes(h.trim())) draft.setText(`${h}${cur}`); composer.setInputMode('text'); }} />
        )}
        {visitorFor ? <VisitorSheet visitor={visitorFor} onClose={() => setVisitorFor(null)} /> : null}
        {!!personFor && (
          <UserProfileSheet person={personFor} server={roomServer} self={!!personFor?.self} onClose={() => {
            setPersonFor(null);
            if (returnToInfo.current) { returnToInfo.current = false; setTimeout(() => sheets.openInfo(), 300); }
          }} />
        )}

        {/* A participant's profile (tapping an assistant in the row). */}
        <EntityProfileSheet
          visible={!!profileFor}
          entity={profileFor}
          rooms={activeRoom ? [activeRoom] : []}
          onClose={() => {
            setProfileFor(null);
            // Opened from room info: closing the profile goes back there.
            if (returnToInfo.current) { returnToInfo.current = false; setTimeout(() => sheets.openInfo(), 300); }
          }}
          onOpenNotes={(a) => { setProfileFor(null); navigation.navigate('NotesAbout', { assistantId: a.id }, { pop: true }); }}
          // ⋯ (round 43 S2): what you may do with it from here — a new room,
          // its notes, its settings (yours; opened at once, on its first tab).
          onlyActions={['new_with_entity', 'open_notes', 'edit_assistant', 'duplicate_assistant']}
          onAction={(id) => {
            const e = profileFor;
            if (!e) return;
            returnToInfo.current = false;
            if (id === 'edit_assistant') {
              setProfileFor(null);
              // Round 132: one of this server's → its settings THERE (yours: the editor with the server's part).
              if ((roomServer?.assistants || []).some(x => x.id === e.id)) { openAssistantSettings(navigation, { server: roomServer, assistantId: e.id, access: assistantSettingsAccess({ server: roomServer, assistantId: e.id, contacts, userId: myUserId }) }); return; }
              navigation.navigate('AssistantEditor', { assistantId: e.id, tab: 'profile' });
              return;
            }
            if (id === 'duplicate_assistant') { navigation.navigate('AssistantEditor', { cloneFrom: e.id }); setProfileFor(null); return; }
            if (id === 'open_notes') { setProfileFor(null); navigation.navigate('NotesAbout', { assistantId: e.id }, { pop: true }); return; }
            if (id === 'new_with_entity') { setProfileFor(null); openDirectRoom(e, { rooms: store.getState().rooms.rooms, dispatch: store.dispatch, navigation, replace: true, fresh: true }); }
          }}
          // "Message": the direct conversation with this assistant (it had no
          // handler here, so the button did nothing). Already in it → just close.
          // "Message" = a chat with this assistant. Already in its room → a NEW
          // room (closing — and reopening room info — looked like nothing happened).
          onMessage={(e) => {
            returnToInfo.current = false;
            setProfileFor(null);
            openDirectRoom(e, { rooms: store.getState().rooms.rooms, dispatch: store.dispatch, navigation, replace: true, fresh: isDirectWith(activeRoom, e.id) });
          }}
        />

        {/* Choosing the spirit (long-press its avatar in the attach row). */}
        <AssistantPickerSheet
          visible={spiritPicker}
          onClose={() => setSpiritPicker(false)}
          assistants={assistantOptions}
          selectedId={spiritAssistant?.id || null}
          title={t('room.spirit.title', 'Ask privately')}
          subtitle={t('room.spirit.hint', 'Only you see the question and the answer.')}
          onSelect={(a) => { setSpiritPicker(false); setSpirit(roomId, a.id); }}
        />

        <RoomSheets
          sheets={sheets}
          t={t}
          langOptions={LANG_OPTIONS}
          settings={settings}
          updateSettings={updateSettings}
          activeRoom={activeRoom}
          participants={participantsWithAssistant}
          onRemoveAssistant={room.removeAssistant}
          // The profile opens when the info sheet has really closed (onClosed),
          // not after a fixed delay: a fast tap used to lose it while the
          // first sheet was still animating.
          onOpenParticipant={(p) => { pendingParticipant.current = p; returnToInfo.current = true; sheets.closeInfo(); }}
          onInfoClosed={() => { const p = pendingParticipant.current; pendingParticipant.current = null; if (p) openParticipant(p); }}
          roomTitle={roomTitle}
          actionContext={room.actionContext}
          onRename={room.rename}
          onAvatarChange={room.changeAvatar}
          onTranslatePick={onTranslatePick}
          assistantOptions={assistantOptions}
          onPickAssistant={pickAssistant}
          confirm={confirm}
          onConfirm={runConfirm}
          onCancelConfirm={closeConfirm}
        />
        </>
      )}

      {ready && (
        <MessageInfoSheet
          visible={!!infoMessage}
          message={infoMessage}
          assistant={assistant}
          onClose={closeMessageInfo}
        />
      )}
      {dropping && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: `${theme.colors.bgBase}cc`, borderWidth: 2, borderStyle: 'dashed', borderColor: theme.colors.accent, borderRadius: 18, margin: 10 }]}>
          <Feather name="paperclip" size={28} color={theme.colors.accent} />
          <Text style={{ marginTop: 10, fontSize: 16, fontWeight: '700', color: theme.colors.textPrimary }}>{t('room.drop', 'Drop to attach')}</Text>
        </View>
      )}
    </View>
      {/* The conversation's photos and videos, swiped through in one viewer. */}
      {!!mediaStart && (
        <RoomMediaViewer roomId={roomId} startId={mediaStart} onClose={closeMedia}
          onOpenEntry={(id) => openOver(navigation, 'Artifact', { artifactId: id })} />
      )}
    </MediaViewerContext.Provider>
  );
}
