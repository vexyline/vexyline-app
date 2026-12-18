/**
 * RoomsScreen — wiring only. State lives in src/features/rooms, rendering in
 * src/components/rooms.
 *
 * Layout:
 *
 *   RoomsHeader                  fixed; dragging it moves the block
 *   stage (clips)
 *     block (translates)
 *       EntityBar                hides on scroll down, returns only by drag
 *       GuestStrip               ends up right under the header when collapsed
 *       RoomLists                full list + entity list, both always mounted
 *   FabButton, overlays
 */
import { useSearchKeys } from '../../services/shortcuts/useSearchKeys';
import { updateRoomMeta } from '../../store/slices/roomsSlice';
import { takeReturn } from '../../features/people/messagePerson';
import { navRef } from '../../navigation/navRef';
import { kindLabelOf } from '../../features/assistants/kinds';
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, BackHandler } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';

import { TAB_BAR_H, BAR_H, ROOM_CARD_H, SEP_H } from '../../features/rooms/constants';
import Skeleton from '../../components/ui/Skeleton';

import { useT } from '../../i18n/useT';

import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import { useRoomListActions } from '../../features/rooms/useRoomListActions';
import {
  createRoomSelectionStore, RoomSelectionContext,
} from '../../features/rooms/roomSelectionStore';
import { useRoomsSearch } from '../../features/rooms/useRoomsSearch';
import { useEntityScope } from '../../features/rooms/useEntityScope';
import { useRoomsFilter } from '../../features/rooms/useRoomsFilter';
import { usePrefetchRooms } from '../../features/rooms/usePrefetchRooms';
import { useConfirmDialog } from '../../features/rooms/useConfirmDialog';
import { useRoomsSelection } from '../../features/rooms/useRoomsSelection';
import { useRoomsMenu, canAddInServer } from '../../features/rooms/useRoomsMenu';
import { useEntitySheet } from '../../features/rooms/useEntitySheet';
import { useCollapsibleBar } from '../../features/rooms/useCollapsibleBar';
import { useRoomsBackHandler } from '../../features/rooms/useRoomsBackHandler';

import RoomSearchLayer from '../../components/rooms/RoomSearchLayer';
import RoomsHeader from '../../components/rooms/RoomsHeader';
import EntityBar from '../../components/rooms/EntityBar';
import GuestStrip from '../../components/rooms/GuestStrip';
import RoomLists from '../../components/rooms/RoomLists';
import FabButton from '../../components/rooms/FabButton';
import EntitySheet from '../../components/rooms/EntitySheet';
import EntityProfileSheet from '../../components/rooms/EntityProfileSheet';
import { isDirectWith } from '../../features/rooms/directRoom';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { removeContact, reorderContacts, reorderServers } from '../../store/slices/contactsSlice';
import { forgetAssistant } from '../../db/snapshots';
import ContextMenu from '../../components/ui/ContextMenu';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { askLeaveServer } from '../../features/servers/serverActions';
import { openReport } from '../../services/moderation/report';
import { leaveServer } from '../../services/server/serverSync';
import { openAssistantSettings, assistantSettingsAccess } from '../../features/servers/openAssistantSettings';
import { store } from '../../store';
import InviteSheet from '../../components/servers/InviteSheet';
import AddContactSheet from '../../components/servers/AddContactSheet';
import PublicAssistantsSheet from '../../components/rooms/PublicAssistantsSheet';
import MemberSheet from '../../components/servers/MemberSheet';
import UserProfileSheet from '../../components/people/UserProfileSheet';
import SpaceInfoSheet from '../../components/servers/SpaceInfoSheet';
import ServerAssistantSheet from '../../components/servers/ServerAssistantSheet';
import { notify } from '../../ui/notifyStore';
import { useSpaceId, useSpaceIdNow, setSpace, getSpace } from '../../features/servers/spaceStore';
import { colorOfId } from '../../utils/idColor';
import { useServerMembers, can } from '../../services/server/serverSync';
import GuestUpgradeModal from '../home/GuestUpgradeModal';
// Loaded when first opened (Rooms is the first screen: keep its start light).
const joinSheet = () => require('../settings/ServersScreen').AddSheet;   // eslint-disable-line global-require
import KeyboardShell from '../../components/chat/KeyboardShell';
import DockedPlayerBar, { DOCKED_PLAYER_H } from '../../components/audio/DockedPlayerBar';
import { useHasTrack } from '../../features/audio/usePlayerState';

const NO_ROOMS = [];
const st41 = StyleSheet.create({ hidden: { display: 'none' } });

export default function RoomsScreen({ navigation, route }) {
  const { s, theme } = useRoomsStyles();
  const t = useT();
  const insets = useSafeAreaInsets();

  // Two narrow selectors instead of the whole slice.
  const dispatch = useDispatch();
  const contacts = useSelector(st => st.contacts.contacts);
  const servers = useSelector(st => st.contacts.servers);
  // The docked player sits under the entity bar: the loading overlay starts below it.
  const hasTrack = useHasTrack();
  const { rooms, isGuest, openRoom, createRoomWith: createLocalRoomWith, removeRooms } =
    useRoomListActions({ navigation });
  const instances = useSelector(st => st.instances?.list || NO_ROOMS);
  const spaceSelRef = useRef(null);   // the space looked at (a new room goes in it)
  const assistSelRef = useRef(null);  // the server assistant looked at (a new room gets it)
  // A server on a linked Vexyline server: a new room is made THERE (named first).
  const createRoomWith = useCallback((e) => {
    // In a server: the SAME New room screen, made there (round 35 S6).
    if (e?.type === 'server' && e.instanceId) { navigation.navigate('NewRoom', { serverId: e.id, spaceId: spaceSelRef.current || null, assistantId: assistSelRef.current || null }); return null; }
    return createLocalRoomWith(e);
  }, [createLocalRoomWith, navigation]);
  const openServers = useCallback((params) => navigation.navigate('Settings', { screen: 'SettingsConnections', params, initial: false }), [navigation]);
  // Its own screen (round 35 S10); with no host linked, the sheet links one first.
  const onCreateServer = useCallback(() => {
    if (!instances.length) { setShowUpgrade('server'); return; }
    navigation.navigate('CreateServer');
  }, [instances, navigation]);
  const [inviteFor, setInviteFor] = useState(null);   // { server, start } — the ONE invite sheet
  const [addContactOpen, setAddContactOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);   // public assistants (round 39 S7)
  const onAddContact = useMemo(() => (instances.length ? () => setAddContactOpen(true) : null), [instances]);
  // Join a SERVER (an invite link / its QR) — its own sheet, never host linking (round 33 S8).
  const [joinOpen, setJoinOpen] = useState(false);
  const onJoinServer = useCallback(() => setJoinOpen(true), []);

  const selectionStore = useMemo(() => createRoomSelectionStore(), []);

  // The host sheet (was "sign up"): false, or why it opened ('contact' | 'server' | 'join' | true).
  const [showUpgrade, setShowUpgrade] = useState(false);
  const openUpgrade = useCallback((reason) => setShowUpgrade(typeof reason === 'string' ? reason : true), []);
  const closeUpgrade = useCallback(() => setShowUpgrade(false), []);

  // ── State ───────────────────────────────────────────────────────────────
  const search = useRoomsSearch();
  useSearchKeys(search.open, search.close, search.searching);   // round 138: Ctrl/⌘+K, Esc
  // Round 137: Ctrl/⌘+K (services/shortcuts) opens the search.
  const searchAsked = route?.params?.search;
  useEffect(() => { if (searchAsked) search.open(); }, [searchAsked]);   // eslint-disable-line react-hooks/exhaustive-deps
  const scope = useEntityScope({ contacts, servers, selectionStore });
  const entityId = scope.entity?.id ?? null;

  // SERVER MODE: a server picked here puts the whole app inside it (the tab
  // headers, Settings, the Notebook — features/servers/spaceStore); leaving
  // it from any tab's ✕ clears the pick here too.
  const spaceId = useSpaceId();
  const inSpace = scope.entity?.type === 'server' && !!scope.entity.instanceId;
  useEffect(() => {
    if (inSpace) setSpace(scope.entity.id);
    else if (getSpace()) setSpace(null);
  }, [inSpace, scope.entity?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!spaceId && inSpace) scope.clear(); }, [spaceId]);   // eslint-disable-line react-hooks/exhaustive-deps
  // In a server the entity bar shows its members (people today; its
  // assistants once they live on the server — phase 3).
  const spaceMembers = useServerMembers(inSpace ? scope.entity.id : null);
  const memberEntities = useMemo(() => (inSpace ? spaceMembers.map(m => ({
    id: `member:${m.id}`, type: 'member', name: m.displayName || `@${m.handle}`, handle: m.handle, isOwner: m.isOwner, accountId: m.id, joinedAt: m.joinedAt || null, roles: m.roles || [],
    avatarUri: m.avatarUri || null, avatarColor: m.color || colorOfId(m.id),
  })) : null), [inSpace, spaceMembers]);
  // A server's SPACES (groups of rooms): picking one shows its rooms (round 33 S3).
  const [spaceSel, setSpaceSel] = useState(null);
  spaceSelRef.current = spaceSel;
  // …or one of its ASSISTANTS: the rooms it is in (round 36 S9).
  const [assistSel, setAssistSel] = useState(null);
  assistSelRef.current = assistSel;
  // Opened from a #tag (features/people/openTag): the space to show once inside.
  const pendingSpace = useRef(null);
  useEffect(() => { setSpaceSel(pendingSpace.current); pendingSpace.current = null; setAssistSel(null); }, [inSpace, scope.entity?.id]);
  // Spaces wear "#" (round 36 S2).
  const spaceEntities = useMemo(() => (inSpace ? (scope.entity.spaces || []).map(sp => ({
    id: `space:${sp.id}`, type: 'space', name: sp.name, spaceId: sp.id, avatarIcon: sp.icon || 'hash', avatarColor: sp.color || scope.entity.avatarColor,
  })) : null), [inSpace, scope.entity]);
  // The server's assistants (round 35 S3): run by their owner's devices.
  const spaceAssistants = useMemo(() => (inSpace ? (scope.entity.assistants || []).map(a => ({
    id: `sa:${a.id}`, type: 'srvassistant', name: a.name, avatarColor: a.color || theme.colors.llm, avatarIcon: a.icon || 'zap', ownerId: a.ownerId, assistantId: a.id,
    // Its picture when it is one of mine (round 43 U2) — the same as in the normal bar.
    avatarUri: contacts.find(c => c.id === a.id)?.avatarUri || a.avatarUri || null,
  })) : null), [inSpace, scope.entity, theme.colors.llm, contacts]);
  const [memberOpen, setMemberOpen] = useState(null);
  const onSelectEntity = useCallback((e) => {
    if (e?.type === 'srvassistant') { setSpaceSel(null); setAssistSel(cur => (cur === e.assistantId ? null : e.assistantId)); return; }
    // A member: their profile (aware of the host they are on) — round 33 S4.
    if (e?.type === 'member') { setMemberOpen(e); return; }
    if (e?.type === 'space') { setAssistSel(null); setSpaceSel(cur => (cur === e.spaceId ? null : e.spaceId)); return; }
    scope.select(e);
  }, [scope]);
  // The bar's sections: assistants · people · servers; in a server: members · spaces.
  // (Defined BEFORE the bar's sections use it — it was below, undefined there: the
  // "cannot read property filter of undefined" crash.)
  const entityMatches = useMemo(() => {
    const q = (search.query || '').trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(c => (c.name || '').toLowerCase().includes(q)
      || (c.description || '').toLowerCase().includes(q));
  }, [contacts, search.query]);
  // Servers answer the search too (round 35 P8).
  const serverMatches = useMemo(() => {
    const q = (search.query || '').trim().toLowerCase();
    if (!q) return servers;
    return servers.filter(sv => (sv.name || '').toLowerCase().includes(q) || (sv.description || '').toLowerCase().includes(q));
  }, [servers, search.query]);
  // In a server, the search is the server's: its members, assistants, spaces
  // and rooms — not your contacts and other servers (round 39 R9).
  const inServerMatch = useCallback((list) => {
    const q = (search.query || '').trim().toLowerCase();
    if (!q || !list) return list || [];
    return list.filter(x => `${x.name || ''} ${x.displayName || ''} ${x.handle || ''} ${x.description || ''}`.toLowerCase().includes(q));
  }, [search.query]);
  const searchEntities = useMemo(() => (inSpace
    ? [...inServerMatch(memberEntities), ...inServerMatch(spaceAssistants), ...inServerMatch(spaceEntities)]
    : [...entityMatches, ...serverMatches.map(sv => ({ ...sv, type: 'server' }))]),
  [inSpace, inServerMatch, memberEntities, spaceAssistants, spaceEntities, entityMatches, serverMatches]);
  // TWO bars (round 41 M1): yours, always rendered (hidden inside a server),
  // and the server's. Leaving a server shows yours as it was — no re-render,
  // no skeleton; entering shows the server's (a skeleton over the BAR only,
  // the first time, while its bubbles render as a deferred value).
  const mainSections = useMemo(() => [
    { id: 'assistants', items: entityMatches.filter(c => c.type === 'assistant') },
    { id: 'people', items: entityMatches.filter(c => c.type !== 'assistant') },
    { id: 'servers', items: serverMatches.map(sv => ({ ...sv, type: 'server' })) },
  ], [entityMatches, serverMatches]);
  const serverSections = useMemo(() => (inSpace
    ? [{ id: `members:${scope.entity.id}`, items: inServerMatch(memberEntities) }, { id: `sassist:${scope.entity.id}`, items: inServerMatch(spaceAssistants) }, { id: `spaces:${scope.entity.id}`, items: inServerMatch(spaceEntities) }]
    : null), [inSpace, inServerMatch, scope.entity, memberEntities, spaceAssistants, spaceEntities]);
  const reorderItems = useMemo(() => [...contacts, ...servers.map(sv => ({ ...sv, type: 'server' }))], [contacts, servers]);
  const saveEntityOrder = useCallback((ids) => {
    const serverIds = new Set(servers.map(x => x.id));
    dispatch(reorderContacts(ids.filter(id => !serverIds.has(id))));
    dispatch(reorderServers(ids.filter(id => serverIds.has(id))));
  }, [servers, dispatch]);
  // The header and the ring follow the tap at once; the LISTS follow a
  // moment later as a low-priority render (rebuilding them was what made
  // the header wait).
  const mainBar = useMemo(() => ({
    contacts: entityMatches, servers, sections: mainSections, mode: 'main',
    selectedId: inSpace ? null : entityId,
  }), [entityMatches, servers, mainSections, inSpace, entityId]);
  const serverBarNow = useMemo(() => (inSpace ? {
    contacts: memberEntities, servers: NO_ROOMS, sections: serverSections, mode: `server:${scope.entity.id}`,
    selectedId: spaceSel ? `space:${spaceSel}` : assistSel ? `sa:${assistSel}` : null,
  } : null), [inSpace, memberEntities, serverSections, scope.entity, spaceSel, assistSel]);
  // The last server bar stays mounted (hidden) — coming back to the same server is instant too.
  const deferredServerBar = useDeferredValue(serverBarNow);
  const lastServerBar = useRef(null);
  if (deferredServerBar) lastServerBar.current = deferredServerBar;
  const serverBar = lastServerBar.current;
  // Which bar shows: the header's ✕ clears the space in the same frame
  // (useSpaceIdNow) — the server bar hides at once, before the screen's state follows.
  const spaceNow = useSpaceIdNow();
  const entered = useRef(false);
  if (!inSpace) entered.current = false;
  else if (spaceNow === scope.entity.id) entered.current = true;
  const showServer = inSpace && (spaceNow === scope.entity.id || !entered.current);
  const serverReady = !!serverBar && inSpace && serverBar.mode === `server:${scope.entity.id}`;
  // The tapped entity's list one frame later (round 82): useDeferredValue waited for a quiet moment
  // that a busy app (live updates, sync) never gave — a contact's or a server's rooms loaded "for too
  // long", the skeleton never left. Now its rows come on the next frame, whatever else is going on.
  const [listEntityId, setListEntityId] = useState(entityId);
  useEffect(() => {
    if (entityId === listEntityId) return undefined;
    if (entityId === null) { setListEntityId(null); return undefined; }
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 16);
    const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
    const h = raf(() => setListEntityId(entityId));
    return () => caf(h);
  }, [entityId]);   // eslint-disable-line react-hooks/exhaustive-deps
  const inEntity = listEntityId !== null;

  const filter = useRoomsFilter({ rooms, entityId: listEntityId, query: search.query });
  usePrefetchRooms(inEntity ? filter.entityRooms : filter.all);

  const dialog = useConfirmDialog();
  const selection = useRoomsSelection({
    selectionStore, rooms, entity: scope.entity,
    openRoom, removeRooms, ask: dialog.ask, t,
  });
  const runServerAdd = useCallback((id, server, space) => {
    const sp = space ? { id: space.spaceId, name: space.name } : null;
    if (id === 'srv_new_room') navigation.navigate('NewRoom', { serverId: server.id, spaceId: sp?.id || null });
    else if (id === 'srv_new_space') navigation.navigate('CreateSpace', { serverId: server.id });
    else if (id === 'srv_invite_contact') setInviteFor({ server, start: 'contact' });
    else if (id === 'srv_invite_link') setInviteFor({ server, start: 'link' });
    else if (id === 'srv_invite_assistant') setInviteFor({ server, start: 'assistant' });
  }, [navigation]);
  const currentSpace = useMemo(() => (spaceSel ? (spaceEntities || []).find(x => x.spaceId === spaceSel) || null : null), [spaceSel, spaceEntities]);
  // The header of a picked space / server assistant (round 36 S3/S9) and its ⋮.
  const subEntity = useMemo(() => {
    if (!inSpace) return null;
    const sv = scope.entity;
    if (spaceSel) {
      const sp = (sv.spaces || []).find(x => x.id === spaceSel);
      return sp ? { id: `space:${sp.id}`, type: 'space', name: sp.name, avatarIcon: sp.icon || 'hash', avatarColor: sp.color || sv.avatarColor, kindLabel: t('rooms.spaceIn', 'Space · {{server}}', { server: sv.name }) } : null;
    }
    if (assistSel) {
      const a = (sv.assistants || []).find(x => x.id === assistSel);
      const mine = contacts.find(c => c.id === assistSel);
      return a ? { id: `sa:${a.id}`, type: 'assistant', name: a.name, avatarIcon: a.icon || 'zap', avatarColor: a.color || theme.colors.llm, avatarUri: mine?.avatarUri || a.avatarUri || null, kindLabel: t('rooms.kindIn', '{{kind}} · {{server}}', { kind: kindLabelOf(mine?.blueprint ? mine : a), server: sv.name }) } : null;
    }
    return null;
  }, [inSpace, scope.entity, spaceSel, assistSel, contacts, theme.colors.llm, t]);
  const [subSheet, setSubSheet] = useState(null);   // null | 'main' | 'actions'
  const clearSub = useCallback(() => { setSpaceSel(null); setAssistSel(null); }, []);
  const runSub = useCallback((id) => {
    setSubSheet(null);
    const sv = scope.entity;
    if (!sv) return;
    if (id === 'space_edit') navigation.navigate('SpaceSettings', { serverId: sv.id, spaceId: spaceSel });
    else if (id === 'space_room' || id === 'sa_room') createRoomWith(sv);
    else if (id === 'sa_settings') openAssistantSettings(navigation, { server: sv, assistantId: assistSel, access: assistantSettingsAccess({ server: sv, assistantId: assistSel, contacts, userId: store.getState().auth?.user?.id || null }) });
  }, [scope.entity, spaceSel, assistSel, subEntity, navigation, createRoomWith, t]);
  // A #tag tapped in a message: inside that server (and its space).
  const openParams = route?.params;
  useEffect(() => {
    const id = openParams?.openServer;
    if (!id) return;
    const sv = servers.find(x => x.id === id);
    if (!sv) return;
    if (scope.entity?.id === id) { if (openParams.openSpace) { setAssistSel(null); setSpaceSel(openParams.openSpace); } return; }
    pendingSpace.current = openParams.openSpace || null;
    scope.select({ ...sv, type: 'server' });
  }, [openParams?.at]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Rooms made before round 45 carried their assistant's PICTURE: their own icon and colour again (M1), once.
  useEffect(() => {
    const pics = new Map(contacts.filter(x => x.type === 'assistant' && x.avatarUri).map(x => [x.id, x.avatarUri]));
    for (const r of rooms) {
      const a = r.assistantId || r.contactId;
      if (r.avatarUri && a && pics.get(a) === r.avatarUri) dispatch(updateRoomMeta({ roomId: r.id, changes: { avatarUri: null } }));
    }
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // A person's Message (round 43 S6): them, picked; letting go returns to where you were.
  useEffect(() => {
    const p = openParams?.openPerson;
    if (!p?.accountId) return;
    const contact = contacts.find(x => x.type === 'person' && x.accountId === p.accountId && (!p.instanceId || x.instanceId === p.instanceId));
    scope.show(contact || { id: `person:${p.instanceId}:${p.accountId}`, type: 'person', name: p.name || (p.handle ? `@${p.handle}` : '…'), handle: p.handle, accountId: p.accountId, instanceId: p.instanceId });
  }, [openParams?.openPerson?.accountId, openParams?.at]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Another pick (or none) — the way back is no longer this one's.
  const personPicked = useRef(null);
  useEffect(() => {
    const p = openParams?.openPerson;
    if (p?.accountId && entityId && (entityId.endsWith(`:${p.accountId}`) || scope.entity?.accountId === p.accountId)) { personPicked.current = entityId; return; }
    if (personPicked.current && entityId !== personPicked.current) { personPicked.current = null; takeReturn(); }
  }, [entityId]);   // eslint-disable-line react-hooks/exhaustive-deps
  const leaveEntity = useCallback(() => {
    scope.clear();
    const back = takeReturn();
    if (back && navRef.isReady()) navRef.resetRoot(back);
  }, [scope]);
  const menu = useRoomsMenu({
    // Round 116 ("Join with code … is still opening the offline sheet even though I'm logged in"): signed
    // in to a host is not a guest — the old app-account flag stayed true.
    navigation, entity: scope.entity, isGuest: isGuest && !instances.length, createRoomWith,
    onUpgrade: openUpgrade, onCreateServer, onJoinServer, t, theme,
    serverActions: runServerAdd, space: currentSpace, onAddContact, onFindAssistants: () => setFindOpen(true),
  });
  // Title chip → the entity's details. The ⋮ button keeps the actions sheet.
  const [infoOpen, setInfoOpen] = useState(false);
  const openInfo = useCallback(() => setInfoOpen(true), []);
  const closeInfo = useCallback(() => setInfoOpen(false), []);
  useEffect(() => { if (!entityId) setInfoOpen(false); }, [entityId]);

  const deleteAssistant = useCallback((e) => {
    if (!e || e.type !== 'assistant' || e.isBuiltIn) return;
    // A server's assistant kept as a contact (round 41 E2): only the contact goes.
    if (e.serverRef) {
      ConfirmDialogService.show({
        title: t('servers.assistantSheet.removeContactTitle', 'Remove {{name}} from your contacts?', { name: e.name }),
        message: t('servers.assistantSheet.removeContactBody', 'It stays in its server; you can add it again from its profile.'),
        confirmLabel: t('common.remove', 'Remove'), destructive: true,
        onConfirm: () => { scope.clear(); dispatch(removeContact(e.id)); },
      });
      return;
    }
    ConfirmDialogService.show({
      title: t('assistant.deleteTitle', 'Delete {{name}}?', { name: e.name }),
      message: t('assistant.deleteBody',
        'Its notes about you are deleted too. Rooms stay, and show it as removed.'),
      confirmLabel: t('common.delete', 'Delete'),
      destructive: true,
      // Unchecked by default: only its ONE-TO-ONE conversations (a room with
      // other assistants or people stays).
      checkbox: { label: t('assistant.deleteRoomsToo', 'Also delete my one-to-one rooms with it'), initial: false },
      onConfirm: (alsoRooms) => {
        if (alsoRooms) {
          const direct = (rooms || []).filter(r => isDirectWith(r, e.id)).map(r => r.id);
          if (direct.length) removeRooms(direct);
        }
        forgetAssistant(e.id).catch(() => {});
        dispatch(removeContact(e.id));
        scope.clear();
      },
    });
  }, [dispatch, scope, t, rooms, removeRooms]);

  // ── Entity SELECTION mode (long-press an entity): pick, drag to reorder,
  // ⋮ → Delete. The header becomes a selection header (✕ · N · ✓ · ⋮).
  const [entSel, setEntSel] = useState(null);      // null | Set of ids
  const [entMenu, setEntMenu] = useState(null);    // the ⋮ menu's anchor
  // Long-press: selection mode with NOTHING picked yet — "0 selected" (round 33 E1).
  const startEntSel = useCallback(() => setEntSel(new Set()), []);
  const toggleEnt = useCallback((e) => setEntSel((prev) => {
    if (!prev) return prev;
    // Servers and assistants / people are never selected together (P6).
    const kindOf = (id) => (servers.some(x => x.id === id) ? 'server' : 'contact');
    const first = [...prev][0];
    if (first && !prev.has(e.id) && kindOf(first) !== (e.type === 'server' ? 'server' : 'contact')) {
      notify({ kind: 'info', icon: 'info', text: t('rooms.selectSameKind', 'Select servers and contacts separately') });
      return prev;
    }
    const next = new Set(prev);
    if (next.has(e.id)) next.delete(e.id); else next.add(e.id);
    return next;
  }), [servers, t]);
  const exitEntSel = useCallback(() => { setEntSel(null); setEntMenu(null); }, []);
  useEffect(() => {
    if (!entSel) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { exitEntSel(); return true; });
    return () => sub.remove();
  }, [entSel, exitEntSel]);
  // What is selected decides the action (round 60): servers are LEFT (never the ones you own);
  // people and assistants you only added are REMOVED; assistants you made are DELETED.
  const selKind = useMemo(() => {
    if (!entSel?.size) return 'none';
    if ([...entSel].some(id => servers.some(x => x.id === id))) return 'servers';
    const chosen = contacts.filter(x => entSel.has(x.id) && !x.isBuiltIn);
    const own = chosen.filter(x => x.type === 'assistant' && !x.remote).length;
    return own === chosen.length && own > 0 ? 'delete' : 'remove';
  }, [entSel, servers, contacts]);
  const leaveSelectedServers = useCallback(() => {
    const chosen = servers.filter(x => entSel?.has(x.id));
    const owned = chosen.filter(x => x.isOwner);
    const leavable = chosen.filter(x => !x.isOwner);
    if (!leavable.length) {
      notify({ kind: 'info', icon: 'info', text: t('rooms.ownedStay', 'You own {{name}} — a server\'s owner cannot leave it. Delete it or hand it over in its settings.', { name: owned.map(x => x.name).join(', ') }) });
      return;
    }
    ConfirmDialogService.show({
      title: t('rooms.leaveServers', 'Leave {{n}}?', { n: leavable.length === 1 ? leavable[0].name : t('rooms.nServers', '{{n}} servers', { n: leavable.length }) }),
      message: t('servers.space.leaveBody', 'Its rooms disappear from this phone. You need a new invite to come back.')
        + (owned.length ? `\n\n${t('rooms.ownedSkipped', 'Not left (you own it): {{name}}.', { name: owned.map(x => x.name).join(', ') })}` : ''),
      confirmLabel: t('servers.space.leave', 'Leave'), destructive: true,
      onConfirm: async () => {
        for (const sv of leavable) {
          try { await leaveServer(sv); } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: t('rooms.leaveFailed', 'Could not leave {{name}}', { name: sv.name }), detail: e?.message }); }
        }
        exitEntSel();
      },
    });
  }, [servers, entSel, exitEntSel, t]);
  const deleteSelectedEntities = useCallback(() => {
    const chosen = contacts.filter(x => entSel?.has(x.id));
    const removable = chosen.filter(x => !x.isBuiltIn);
    if (!removable.length) { notify({ kind: 'info', icon: 'info', text: t('rooms.builtInStays', 'Built-in assistants cannot be deleted.') }); return; }
    const own = removable.filter(x => x.type === 'assistant' && !x.remote);
    const added = removable.filter(x => x.type === 'assistant' && x.remote);
    const people = removable.filter(x => x.type !== 'assistant');
    const one = removable.length === 1 ? removable[0].name : null;
    // The words say what really happens to what is selected — nothing about assistants when
    // only people are (it said "Assistants' notes about you go too" for a contact).
    const deleting = own.length === removable.length;
    const title = deleting
      ? t('rooms.deleteEntities', 'Delete {{n}}?', { n: one || t('rooms.nAssistants', '{{n}} assistants', { n: removable.length }) })
      : t('rooms.removeEntities', 'Remove {{n}}?', { n: one || t('rooms.nEntities2', '{{n}} selected', { n: removable.length }) });
    const parts = [];
    if (people.length) parts.push(t('rooms.removePeopleBody', 'Contacts are only removed from your list — you can add them again.'));
    if (added.length) parts.push(t('rooms.removeAddedBody', 'Assistants you added stay on their server — you can add them again.'));
    if (own.length) parts.push(t('rooms.deleteOwnBody', 'Assistants you made are deleted, with their notes about you.'));
    parts.push(t('rooms.roomsStay', 'Rooms stay.'));
    ConfirmDialogService.show({
      title, message: parts.join(' '),
      confirmLabel: deleting ? t('common.delete', 'Delete') : t('common.remove', 'Remove'), destructive: true,
      onConfirm: () => {
        for (const e of removable) {
          if (e.type === 'assistant' && !e.remote) forgetAssistant(e.id).catch(() => {});
          dispatch(removeContact(e.id));
        }
        exitEntSel();
      },
    });
  }, [contacts, entSel, dispatch, exitEntSel, t]);
  const entityMenuItems = useMemo(() => (selKind === 'servers'
    ? [{ id: 'leave', icon: 'log-out', label: t('servers.space.leave', 'Leave'), danger: true }]
    : selKind === 'delete'
      ? [{ id: 'delete', icon: 'trash-2', label: t('common.delete', 'Delete'), danger: true }]
      : [{ id: 'delete', icon: 'user-minus', label: t('common.remove', 'Remove'), danger: true }]), [t, selKind]);

  // With an assistant selected, + starts a conversation with it straight
  // away: the menu's other item ("Join with code") is for rooms, not
  // assistants, so it was a pointless extra tap.
  // The entity bar answers the search as well: typing a name finds the
  // assistant in the bar, not only its rooms in the list.


  const onFab = useCallback((e) => {
    if (scope.entity?.type === 'assistant' || (scope.entity?.type === 'server' && scope.entity.instanceId)) createRoomWith(scope.entity);
    else menu.openFab(e);
  }, [scope.entity, createRoomWith, menu]);

  const runEntityAction = useCallback((id) => {
    if (id === 'entity_info') { openInfo(); return; }
    // After the actions sheet has closed: a dialog window opening while the
    // sheet's window closes flickered (and can confuse Android's windows).
    if (id === 'delete_assistant') { const e = scope.entity; setTimeout(() => deleteAssistant(e), 300); return; }
    if (id === 'open_notes' && scope.entity) { navigation.navigate({ name: 'NotesAbout', params: { assistantId: scope.entity.id }, pop: true }); return; }
    if (id === 'duplicate_assistant' && scope.entity) { navigation.navigate('AssistantEditor', { cloneFrom: scope.entity.id }); return; }
    if (id === 'server_invite' && scope.entity) { const e = scope.entity; setTimeout(() => setInviteFor({ server: e, start: 'menu' }), 300); return; }
    if (id === 'server_manage' && scope.entity) { navigation.navigate('Settings', { screen: 'ServerPeople', params: { serverId: scope.entity.id }, initial: false }); return; }
    // Round 93: to the staff of Vexyline Cloud.
    if (id === 'server_report' && scope.entity) { const e = scope.entity; setTimeout(() => openReport({ kind: 'server', target: e.id, instanceId: e.instanceId, title: e.name }), 300); return; }
    if (id === 'assistant_report' && scope.entity?.serverRef) { const e = scope.entity; setTimeout(() => openReport({ kind: 'assistant', target: e.serverRef.id, instanceId: e.serverRef.instanceId, serverId: e.serverRef.serverId, title: e.name }), 300); return; }
    if (id === 'server_leave' && scope.entity) { const e = scope.entity; setTimeout(() => askLeaveServer({ server: e, t, onDone: scope.clear }), 300); return; }
    menu.runAction(id);
  }, [openInfo, deleteAssistant, scope, menu, navigation, openServers, t]);

  const sheet = useEntitySheet({ entityId, onAction: runEntityAction });

  const infoActions = useMemo(() => ({
    onNewConversation: (e) => { closeInfo(); createRoomWith(e); },
    onEdit: (e) => { closeInfo(); navigation.navigate('AssistantEditor', { assistantId: e.id }); },
    onDuplicate: (e) => { closeInfo(); navigation.navigate('AssistantEditor', { cloneFrom: e.id }); },
    onOpenNotes: (e) => {
      closeInfo();
      navigation.navigate({ name: 'NotesAbout', params: { assistantId: e.id }, pop: true });
    },
  }), [closeInfo, createRoomWith, navigation]);
  const bar = useCollapsibleBar();

  const mode = search.searching ? 'search' : entityId !== null ? 'entity' : 'default';   // urgent: the header

  useRoomsBackHandler({
    selectionStore, searching: search.searching, closeSearch: search.close,
    inEntity: entityId !== null, clearEntity: leaveEntity,
  });

  // ── Search  ───────────────────────────────────────────────────────
  const openHit = useCallback((hit) => {
    const room = rooms.find(r => r.id === hit.roomId);
    if (room) openRoom(room);
  }, [rooms, openRoom]);

  // Hidden once any host is linked: the phone is no longer "offline" (round 33 H8).
  const hostCount = useSelector(st => st.instances?.list?.length || 0);
  const guestStrip = useMemo(
    // Round 122: approvals moved to the header's Autonomy button — an always-there (empty) strip
    // left a gap between the entity bar and the rooms.
    () => (isGuest && !hostCount ? <GuestStrip onPress={() => openUpgrade()} /> : null),
    [isGuest, hostCount, openUpgrade],
  );

  return (
    <RoomSelectionContext.Provider value={selectionStore}>
      <View style={[s.container, { paddingTop: insets.top }]}>

        <RoomsHeader
          entitySelection={entSel ? { count: entSel.size, onExit: exitEntSel, onMore: (ev) => { const { pageX, pageY } = ev?.nativeEvent || {}; setEntMenu({ x: pageX ?? 0, y: pageY ?? 0 }); } } : null}
          mode={mode}
          focusReady={search.focusReady}
          entity={scope.entity}
          searchQuery={search.query}
          onSearchChange={search.setQuery}
          onOpenSearch={search.open}
          onCloseSearch={search.close}
          onExitSelection={selection.exit}
          onDeleteSelection={selection.deleteSelected}
          onClearEntity={leaveEntity}
          onEntityActions={sheet.open}
          onEntityInfo={openInfo}
          gesture={bar.headerGesture}
          sub={subEntity}
          onClearSub={clearSub}
          onSubActions={() => setSubSheet('actions')}
          onSubInfo={() => setSubSheet('main')}
        />

        <KeyboardShell style={s.stage} settle>
          <Animated.View style={[s.block, bar.blockStyle]}>
            <View style={showServer ? st41.hidden : null}>
              <EntityBar
                contacts={mainBar.contacts}
                servers={mainBar.servers}
                sections={mainBar.sections}
                mode="main"
                reorderItems={reorderItems}
                onReorder={saveEntityOrder}
                selectedId={mainBar.selectedId}
                onSelect={onSelectEntity}
                selecting={entSel}
                onStartSelect={startEntSel}
                onToggleSelect={toggleEnt}
                onAdd={menu.openAdd}
                gesture={showServer ? undefined : bar.barGesture}
                contentStyle={bar.barContentStyle}
              />
            </View>
            {!!serverBar && (
              <View style={showServer && serverReady ? null : st41.hidden}>
                <EntityBar
                  contacts={serverBar.contacts}
                  servers={serverBar.servers}
                  sections={serverBar.sections}
                  mode={serverBar.mode}
                  reorderItems={reorderItems}
                  onReorder={saveEntityOrder}
                  selectedId={serverBar.selectedId}
                  onSelect={onSelectEntity}
                  selecting={null}
                  onAdd={inSpace && !canAddInServer(scope.entity) ? null : menu.openAdd}
                  gesture={showServer && serverReady ? bar.barGesture : undefined}
                  contentStyle={bar.barContentStyle}
                />
              </View>
            )}
            {/* Entering a server the first time: a skeleton over the BAR only
                (the bar's own measures — nothing shifts when it swaps). */}
            {showServer && !serverReady && (
              // The bar's own spacing (round 51 — it changed in round 49 and the skeleton kept the old one).
              <View style={[s.barScroll, { height: BAR_H, flexDirection: 'row', alignItems: 'flex-start', backgroundColor: theme.colors.bgBase }]} pointerEvents="none">
                {[0, 1, 2, 3, 4, 5, 6].map(i => (
                  <View key={i} style={[s.bubbleWrap, { alignItems: 'center' }]}>
                    <Skeleton.Block w={44} h={44} r={22} />
                    {/* In a box as tall as the name's line (round 60): the same space under the circle. */}
                    <View style={{ height: 13, justifyContent: 'center' }}>
                      <Skeleton.Block w={34} h={7} r={3} style={{ opacity: 0.6 }} />
                    </View>
                  </View>
                ))}
              </View>
            )}

        <DockedPlayerBar id='rooms'/>
            <RoomLists
              all={filter.all}
              entityRooms={spaceSel ? filter.entityRooms.filter(r => r.spaceId === spaceSel)
                : assistSel ? filter.entityRooms.filter(r => r.assistantId === assistSel || (r.assistantIds || []).includes(assistSel))
                  : filter.entityRooms}
              // Back to all rooms: at once — that list is always rendered
              // underneath, as you left it (only SELECTING waits for its rows).
              entityId={entityId === null ? null : listEntityId}
              header={guestStrip}
              isGuest={isGuest}
              onPress={selection.onPress}
              onLongPress={selection.onLongPress}
              scrollHandler={bar.scrollHandler}
              entityScrollHandler={bar.entityScrollHandler}
              onLayout={bar.onLayout}
              onContentSizeChange={bar.onContentSizeChange}
            />
            {/* The tapped entity's rooms are on their way (a deferred render):
                its skeleton rows, never the previous list. */}
            {entityId !== null && entityId !== listEntityId && (
              <View style={[StyleSheet.absoluteFill, { top: BAR_H + (hasTrack ? DOCKED_PLAYER_H : 0), backgroundColor: theme.colors.bgBase }]} pointerEvents="none">
                {/* The offline strip stays where it was — only the rows wait. */}
                {guestStrip}
                <Skeleton.Rows rows={8} rowH={ROOM_CARD_H} gap={SEP_H} avatar={48} />
              </View>
            )}
          </Animated.View>

          {/* Sibling of the block, not a child: the results must not move
              with the collapsing bar. */}
          <RoomSearchLayer
            // The moment search opens (round 44 R3): its pills are there before you type.
            visible={search.searching && (filter.hasQuery || !inSpace)}
            query={search.query}
            rooms={inEntity ? filter.searchRooms : filter.searchRooms}
            hits={filter.messageHits}
            loading={filter.messagesLoading}
            onSearchMessages={filter.searchInMessages}
            onOpenRoom={selection.onPress}
            onLongPressRoom={selection.onLongPress}
            onOpenHit={openHit}
            bottomInset={insets.bottom}
            entities={filter.hasQuery ? searchEntities : []}
            onSelectEntity={(e) => { search.close(); if (inSpace) onSelectEntity(e); else if (entityId !== e.id) scope.select(e); }}
            assistants={!inSpace}
            onOpenAssistant={(a) => { search.close(); if (entityId !== a.id) scope.select(a); }}
            // A server found or joined (round 43 U5): the list inside it.
            onOpenServer={(sv) => { search.close(); const one = servers.find(x => x.id === sv.id) || sv; if (one?.name && entityId !== one.id) scope.select({ ...one, type: 'server' }); }}
          />
        </KeyboardShell>

<FabButton
  hidden={search.searching}
  onPress={onFab}
  style={{ bottom: TAB_BAR_H + insets.bottom + 20 }}
/>

        {/* Above the bar's layer; box-none lets touches through while closed. */}
        <View style={[StyleSheet.absoluteFill, s.overlayLayer]} pointerEvents="box-none">
          <ContextMenu
            visible={!!entMenu}
            onClose={() => setEntMenu(null)}
            items={entityMenuItems}
            onSelect={(id) => { setEntMenu(null); if (id === 'delete') setTimeout(deleteSelectedEntities, 250); if (id === 'leave') setTimeout(leaveSelectedServers, 250); }}
            position={entMenu ? { x: Math.max(12, entMenu.x - 200), y: entMenu.y + 12 } : undefined}
            align="left"
            bottomInset={insets.bottom}
          />
          {/* A picked space / assistant: its sheet — info, or ⋮ its actions (round 38 U1/U2/U4). */}
          {!!subSheet && subEntity?.type === 'space' && (
            <SpaceInfoSheet server={scope.entity} spaceId={spaceSel} start={subSheet} onClose={() => setSubSheet(null)}
              onEdit={() => runSub('space_edit')} onNewRoom={() => runSub('space_room')} />
          )}
          {!!subSheet && subEntity?.type === 'assistant' && (
            <ServerAssistantSheet server={scope.entity} assistant={(scope.entity?.assistants || []).find(x => x.id === assistSel)} start={subSheet} onClose={() => setSubSheet(null)}
              onNewRoom={can(scope.entity, 'MANAGE_ROOMS') ? () => runSub('sa_room') : null}
              // Message: a new room with it in this server (round 41 E3).
              onMention={can(scope.entity, 'MANAGE_ROOMS') ? () => runSub('sa_room') : null} />
          )}
          <ContextMenu
            visible={!!menu.menu}
            onClose={menu.close}
            items={menu.items}
            onSelect={menu.runAction}
            position={menu.menu?.anchor}
            align="left"
            // Above the tab bar (round 77: it opened under it at times).
            bottomInset={insets.bottom + TAB_BAR_H}
          />
        </View>

        {/* A person (a contact): their profile — the same sheet as members and participants (round 36 S6). */}
        {infoOpen && scope.entity?.type === 'person' && (
          <UserProfileSheet person={{ accountId: scope.entity.accountId || scope.entity.id, name: scope.entity.name, handle: scope.entity.handle, instanceId: scope.entity.instanceId || null }} onClose={closeInfo} />
        )}
        {entityId !== null && scope.entity?.type !== 'person' && (
          <EntityProfileSheet
            entity={scope.entity}
            // The deferred list may still be another entity's: only this entity's rooms.
            rooms={listEntityId === entityId ? filter.entityRooms : NO_ROOMS}
            visible={infoOpen}
            onClose={closeInfo}
            onMessage={infoActions.onNewConversation}
            onOpenNotes={infoActions.onOpenNotes}
            onMore={() => { closeInfo(); sheet.open(); }}
            // ⋯ shows the actions in the same sheet (round 41 E4).
            onAction={(id) => { closeInfo(); setTimeout(() => runEntityAction(id), 250); }}
          />
        )}

        <EntitySheet
          visible={sheet.visible && entityId !== null}
          entity={scope.entity}
          onAction={sheet.pick}
          onClose={sheet.close}
          onClosed={sheet.onClosed}
        />

        <ConfirmDialog
          visible={!!dialog.confirm}
          title={dialog.confirm?.title}
          message={dialog.confirm?.message}
          confirmLabel={dialog.confirm?.confirmLabel}
          destructive={dialog.confirm?.destructive}
          onConfirm={dialog.run}
          onCancel={dialog.close}
        />

        {showUpgrade && (
          <GuestUpgradeModal visible onClose={closeUpgrade} animated={false}
            reason={typeof showUpgrade === 'string' ? showUpgrade : null}
            onLinkHost={() => openServers({ open: 'add' })} onJoinInvite={() => setJoinOpen(true)}
            onCloud={() => navigation.navigate('CloudLogin')} />
        )}
      </View>
      {!!memberOpen && inSpace && <MemberSheet member={memberOpen} server={scope.entity} onClose={() => setMemberOpen(null)} />}
      {!!inviteFor && <InviteSheet server={servers.find(x => x.id === inviteFor.server.id) || inviteFor.server} visible start={inviteFor.start} onClose={() => setInviteFor(null)} />}
      {addContactOpen && <AddContactSheet visible onClose={() => setAddContactOpen(false)} />}
      {findOpen && <PublicAssistantsSheet onClose={() => setFindOpen(false)} />}
      {joinOpen && React.createElement(joinSheet(), { joinOnly: true, autoPaste: true, onClose: () => setJoinOpen(false), c: theme.colors, t, linked: instances })}
    </RoomSelectionContext.Provider>
  );
}
