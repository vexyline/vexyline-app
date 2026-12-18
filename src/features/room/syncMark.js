/**
 * The mark where read ticks go on YOUR message in a room synced with a host
 * (rounds 45–46): a small spinner while it is on its way, a yellow cloud when
 * it did NOT get there (tap → send again), a tick on the host, two ticks
 * read by someone. Nothing in a room that is not synced.
 */
import { roomIsSynced, useSendState, retryMessage, syncInstanceOf } from '../../services/server/roomSync';
import { useRoomReads, readState } from '../../services/calls/callStore';
import { useServerStatus } from '../../services/server/instances';
import { notify } from '../../ui/notifyStore';
import { t as tx } from '../../i18n';

export function useSyncMark(message, isOwn) {
  // Cheap per bubble (round 47 B1): no store selector, no timers — the room's
  // host from the sync table, the status straight from the connection.
  const roomId = isOwn ? message?.roomId : null;
  const instanceId = roomId ? syncInstanceOf(roomId) : null;
  const state = useSendState(roomId ? message.id : null);   // re-renders when IT changes
  const reads = useRoomReads(roomId);                         // …and when someone reads
  const st = useServerStatus(instanceId || '').status;
  const down = !!instanceId && ['offline', 'stopped', 'signedOut'].includes(st);
  if (!roomId || !instanceId || !roomIsSynced(roomId) || message.ephemeral) return null;
  return markOf(state, reads, { down, age: Date.now() - (Date.parse(message.createdAt || '') || 0) });
}

/**
 * Pure — tested. state: a seq | 'sending' | null; down: the host is not
 * reachable; age: ms since it was written.
 */
export function markOf(state, reads, { down = false, age = 0 } = {}) {
  if (typeof state === 'number') return readState(state, reads);
  // On its way (or just written — it goes within a moment) while the host is there.
  if (!down && (state === 'sending' || age < 4000)) return 'sending';
  return 'unsynced';
}

/** Tap on the yellow cloud: send it again (it moves to the bottom), or say why not. */
export function retrySend(message) {
  if (retryMessage(message.roomId, message.id)) return;
  notify({ kind: 'error', icon: 'cloud-off', text: tx('room.notConnected', 'Not connected to the host — it is sent when you are back') });
}
