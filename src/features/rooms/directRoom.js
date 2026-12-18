/**
 * The DIRECT (one-to-one) conversation with an assistant: find it, or make it.
 * One definition for the list's "New conversation" and the in-room profile's
 * "Message" (which did nothing: the room never passed a handler).
 */
import { addRoom, setActiveRoom } from '../../store/slices/roomsSlice';
import { messageStore } from '../../db/store';
import { generateLocalId } from '../../utils/guestId';

const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();

/** A room with ONLY this assistant (no other assistants, no other people). */
export const isDirectWith = (room, assistantId) => !!room?.isAssistantRoom
  && room.assistantId === assistantId
  && (room.assistantIds || [assistantId]).every(id => id === assistantId)
  && (room.participantIds || []).every(id => id === assistantId);

export function buildDirectRoom(entity) {
  const now = new Date().toISOString();
  const type = entity.type === 'assistant' || entity.type === 'server' ? entity.type : 'contact';
  return {
    id: generateLocalId(), code: makeCode(), title: entity.name, isLocal: true, mode: 'live', aiMode: 'active',
    isAssistantRoom: type === 'assistant',
    ...(type === 'assistant' && { assistant: entity }),
    assistantId: type === 'assistant' ? entity.id : null,
    contactId: type === 'contact' ? entity.id : null,
    serverId: type === 'server' ? entity.id : null,
    avatarColor: entity.avatarColor ?? null, avatarIcon: entity.avatarIcon ?? null, avatarUri: null,   // the room's own look — icon and colour, not the assistant's picture (round 45 M1)
    createdAt: now, updatedAt: now,
    draft: true,   // out of the Rooms list until its first message
  };
}

/**
 * Open the direct conversation (the newest one), creating it if needed.
 * fresh: always a NEW room (the profile's "Message" from inside a room with
 * this assistant: you asked for a new chat, not to be put back where you are).
 */
export function openDirectRoom(entity, { rooms, dispatch, navigation, route = 'Room', replace = false, fresh = false }) {
  if (!entity) return null;
  let room = fresh ? null : entity.type === 'assistant'
    ? [...(rooms || [])].filter(r => isDirectWith(r, entity.id)).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]
    : null;
  if (!room) {
    room = buildDirectRoom(entity);
    dispatch(addRoom(room));
    // A public assistant of a server (round 39 S7), or a server's assistant kept
    // as a contact (round 42 R2): the room lives on its host, which answers it.
    const via = (entity.remote && !entity.useOwnProvider) ? entity.remote.instanceId : entity.serverRef?.instanceId || null;
    if (via) {
      // eslint-disable-next-line global-require
      const sync = require('../../services/server/roomSync');
      sync.enableSync(room.id, via).then(() => sync.syncRoomAssistants(room.id)).catch(() => {});
    }
  }
  messageStore.prefetch(room.id);
  dispatch(setActiveRoom(room));
  if (replace) navigation.replace(route, { roomId: room.id, roomCode: room.code });
  else navigation.navigate({ name: route, params: { roomId: room.id, roomCode: room.code }, pop: true });
  return room;
}
