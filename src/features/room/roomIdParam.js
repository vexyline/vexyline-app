/**
 * A ROOM ADDRESS FROM ANOTHER DEVICE (round 133). A synced room is `sync_<host room id>` on every
 * device but the one that made it (roomSync), so a link from one device ("Continue in your browser"
 * from the desktop app's call) names the room the way THAT device knows it. Here it becomes this
 * device's id for the same room.
 */
import { useSelector } from 'react-redux';

/** This device's id for the room an address names (pure — tested). */
export function localRoomId(raw, rooms = []) {
  if (!raw || rooms.some(r => r.id === raw)) return raw;
  const host = String(raw).startsWith('sync_') ? String(raw).slice(5) : null;
  const hit = host && rooms.find(r => r.sync?.roomId === host);
  return hit ? hit.id : raw;
}

/** The address a room has on every other device (its host id), or null for a room on this device only. */
export const sharedRoomId = (room) => (room?.sync?.roomId ? `sync_${room.sync.roomId}` : null);

export function useRoomIdParam(raw) {
  return useSelector(st => localRoomId(raw, st.rooms?.rooms || []));
}
