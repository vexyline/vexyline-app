import { navigateTo } from '../jobs/openJob';
import { useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { addRoom, deleteRoom, setActiveRoom, updateRoomMeta } from '../../store/slices/roomsSlice';
import { notify } from '../../ui/notifyStore';
import { t as tx } from '../../i18n';
import { messageStore } from '../../db/store';
import { generateLocalId } from '../../utils/guestId';
import { cmp } from '../../utils/compare';

// The name RoomScreen is registered under in your navigator.
const ROOM_ROUTE = 'Room';

// No 0/O or 1/I, so a code read aloud or typed can't be misread.
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const makeCode = () => {
  let code = '';
  for (let i = 0; i < 8; i++) {
    if (i === 4) code += '-';
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
};

// ISO timestamps sort correctly as strings.
const byRecent = (a, b) => cmp(b.updatedAt, a.updatedAt);

/**
 * The conversation list's actions. Not to be confused with
 * features/room/useRoomActions, which belongs to a single open room.
 */
export function useRoomListActions({ navigation }) {
  const dispatch = useDispatch();
  const stored = useSelector(st => st.rooms.rooms);
  const isGuest = useSelector(st => st.auth.isGuest);

  const rooms = useMemo(() => [...stored].sort(byRecent), [stored]);

  const openRoom = useCallback((room) => {
    if (!room) return;
    messageStore.prefetch(room.id);   // the first page loads during the transition
    dispatch(setActiveRoom(room));
    navigateTo(navigation, ROOM_ROUTE, { roomId: room.id, roomCode: room.code });
  }, [dispatch, navigation]);

  const createRoomWith = useCallback((entity) => {
    if (!entity) return null;
    const now = new Date().toISOString();
    const type = entity.type === 'assistant' || entity.type === 'server' ? entity.type : 'contact';
    const room = {
      id: generateLocalId(),
      code: makeCode(),
      title: entity.name,
      isLocal: true,
      mode: 'live',
      aiMode: 'active',
      isAssistantRoom: type === 'assistant',
      ...(type === 'assistant' && { assistant: entity }),
      assistantId: type === 'assistant' ? entity.id : null,
      contactId: type === 'contact' ? entity.id : null,
      serverId: type === 'server' ? entity.id : null,
      avatarColor: entity.avatarColor ?? null,
      avatarIcon: entity.avatarIcon ?? null,
      avatarUri: null,   // the room's own icon and colour (round 45 M1)
      createdAt: now,
      updatedAt: now,
      draft: true,   // out of the list until the first message (no flash before the room opens)
    };
    // The room screen first, the list entry after: nothing changes under the
    // finger while the screen is still on its way.
    dispatch(addRoom(room));
    // A public assistant, or a server's assistant kept as a contact (round 42 R2):
    // the room lives on that host, which answers it — this phone only sends.
    // A PERSON on a host (round 47 R1): the room lives on the host you share,
    // they are invited — both see it and write in it (it was this phone's only).
    if (entity.type === 'person' && entity.accountId && entity.instanceId) {
      dispatch(updateRoomMeta({ roomId: room.id, changes: { guestIds: [entity.accountId], draft: false } }));
      // eslint-disable-next-line global-require
      const sync = require('../../services/server/roomSync');
      sync.enableSync(room.id, entity.instanceId).then(() => sync.inviteToRoom(room.id, entity.accountId))
        .catch(e => notify({ kind: 'error', icon: 'alert-triangle', text: tx('rooms.personRoomFailed', 'The room could not reach {{name}} — it stays on this phone', { name: entity.name || '' }), detail: e?.message }));
    }
    const via = type === 'assistant' ? ((entity.remote && !entity.useOwnProvider) ? entity.remote.instanceId : entity.serverRef?.instanceId || null) : null;
    if (via) {
      // eslint-disable-next-line global-require
      const sync = require('../../services/server/roomSync');
      sync.enableSync(room.id, via).then(() => sync.syncRoomAssistants(room.id)).catch(() => {});
    }
    openRoom(room);
    return room;
  }, [dispatch, openRoom]);

  const removeRooms = useCallback((ids) => {
    for (const id of ids) {
      messageStore.forget(id);
      dispatch(deleteRoom(id));
    }
  }, [dispatch]);

  return { rooms, isGuest, openRoom, createRoomWith, removeRooms };
}

export default useRoomListActions;
