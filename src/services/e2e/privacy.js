/**
 * WHAT MAY LEAVE THIS DEVICE FROM AN ENCRYPTED ROOM (round 96). In an end-to-end encrypted room:
 *   · translation only on this device (no provider);
 *   · speech to text only on this device;
 *   · assistants only with an on-device model (spirits see only what is addressed to them);
 *   · no call captions (they would pass through the host as text).
 *
 *   setOpenRoom(room)        the room on screen (RoomScreen), or null
 *   privateNow()             the room on screen is encrypted
 *   isPrivateRoom(roomId)    that room is encrypted (from the store)
 *   onDeviceConnection(c)    a model that runs on this device
 */
import { appGetState } from '../appState';

let open = null;
export function setOpenRoom(room) { open = room && room.e2e ? room.id : null; }
export const privateNow = () => !!open;

export function isPrivateRoom(roomId) {
  if (!roomId) return false;
  if (roomId === open) return true;
  // The store as the app configured it (requiring the store here would build a second one).
  return !!(appGetState().rooms?.rooms || []).find(r => r.id === roomId)?.e2e;
}

/** The on-device model (llama.rn / the phone's own), never a provider over the network. */
export const onDeviceConnection = (c) => !!c && (c.id === 'local' || c.kind === 'local' || c.onDevice === true);
