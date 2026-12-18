import { useCallback, useMemo, useRef, useState } from 'react';

/**
 * The anchored context menu (FAB and the entity bar's add button), plus the
 * action dispatcher shared with the entity sheet.
 */
/** Can anything be added in this server (a space, an assistant, an invite)? Nothing → no add circle (round 40 N1). */
export function canAddInServer(server) {
  if (!server) return true;
  const can = (p) => server.isOwner || (server.perms || []).includes('ADMINISTRATOR') || (server.perms || []).includes(p);
  return ['MANAGE_ROOMS', 'ADD_ASSISTANTS', 'MANAGE_INVITES'].some(can);
}

export function useRoomsMenu({ navigation, entity, isGuest, createRoomWith, onUpgrade, onCreateServer, onJoinServer, t, theme, serverActions = null, space = null, onAddContact = null, onFindAssistants = null }) {
  const [menu, setMenu] = useState(null);   // { kind: 'fab' | 'add', anchor: { x, y } }

  const openAt = useCallback((kind, e) => {
    const { pageX, pageY } = e?.nativeEvent || {};
    setMenu({ kind, anchor: { x: pageX ?? 0, y: pageY ?? 0 } });
  }, []);
  const openFab = useCallback(e => openAt('fab', e), [openAt]);
  const openAdd = useCallback(e => openAt('add', e), [openAt]);
  const close = useCallback(() => setMenu(null), []);

  const kind = menu?.kind;
  const items = useMemo(() => {
// Neutral, like the message menu: one visual language for every menu
// (these used to be four different colours).
// Inside a server: what you can add THERE (round 33 S2) — invites, a space,
// a room (in the space you are looking at).
if (kind === 'add' && entity?.type === 'server' && entity.instanceId) {
  const can = (p) => entity.isOwner || (entity.perms || []).includes('ADMINISTRATOR') || (entity.perms || []).includes(p);
  return [
    ...(can('MANAGE_ROOMS') ? [{ id: 'srv_new_space', icon: 'folder-plus', label: t('rooms.srv.newSpace', 'Create space') }] : []),
    ...(can('ADD_ASSISTANTS') ? [{ id: 'srv_invite_assistant', icon: 'zap', label: t('rooms.srv.inviteAssistant', 'Invite an assistant') }] : []),
    ...(can('MANAGE_INVITES') ? [
      { id: 'srv_invite_contact', icon: 'user-plus', label: t('servers.invite.contact', 'Invite a contact') },
      { id: 'srv_invite_link', icon: 'maximize', label: t('rooms.srv.inviteLink', 'Invite by link or QR code') },
    ] : []),
  ];
}
if (kind === 'add') {
  return [
    { id: 'new_assistant', icon: 'zap', label: t('rooms.newAssistant', 'New assistant') },
    { id: 'add_contact',   icon: 'user-plus', label: t('rooms.addContact', 'Add contact') },
    { id: 'create_server', icon: 'globe', label: t('rooms.createServer', 'Create server') },
    { id: 'join_server',   icon: 'hash',  label: t('rooms.joinServer', 'Join server') },
  ];
}
    // FAB. With an entity selected, the primary action is a room with it.
    return [
      entity
        ? { id: 'new_with_entity', icon: 'message-square', label: t('rooms.newWith', 'New with {{name}}', { name: entity.name }) }
        : { id: 'new_room', icon: 'message-square', label: t('rooms.newRoom', 'New room') },
      { id: 'join_room', icon: 'log-in', label: t('rooms.joinRoom', 'Join with code') },
    ];
  }, [kind, entity, t, theme, space]);

  const latest = useRef(null);
  latest.current = { entity, isGuest, createRoomWith, onUpgrade, onCreateServer, onJoinServer, serverActions, space, onAddContact, onFindAssistants };

// useRoomsMenu.js — runAction
const runAction = useCallback((id) => {
  const { entity: e, isGuest: guest, createRoomWith: create, onUpgrade: upgrade, onCreateServer: makeServer, onJoinServer: joinServer } = latest.current;
  const srv = latest.current.serverActions;
  if (id.startsWith('srv_') && srv && e) { srv(id, e, latest.current.space); return; }
  switch (id) {
    case 'new_assistant':
      // no params = create mode
      navigation.navigate('AssistantEditor');
      break;

    case 'edit_assistant':
      if (e?.type === 'assistant') {
        navigation.navigate('AssistantEditor', { assistantId: e.id });
      }
      break;

    case 'entity_info':
      // assistants have a real editor; everything else has no screen yet
      if (e?.type === 'assistant') navigation.navigate('AssistantEditor', { assistantId: e.id });
      break;

    // A contact is someone on a linked host (round 35 S9); with no host linked, the sheet explains and links one.
    case 'add_contact': if (latest.current.onAddContact) latest.current.onAddContact(); else upgrade('contact'); break;
    // Servers live on a linked host (services/server/serverSync) — no account needed.
    case 'find_assistants': latest.current.onFindAssistants?.(); break;
    case 'create_server': makeServer?.(); break;
    case 'join_server': joinServer?.(); break;
    case 'new_room': navigation.navigate('NewRoom'); break;
    // Joining someone's room needs an account: guests see the guest sheet.
    case 'join_room': if (guest) upgrade(); else navigation.navigate('JoinRoom'); break;
    case 'new_with_entity': if (e) create(e); break;
    default: break;
  }
}, [navigation]);

  return { menu, items, openFab, openAdd, close, runAction };
}

export default useRoomsMenu;
