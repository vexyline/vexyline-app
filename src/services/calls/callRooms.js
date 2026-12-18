/** Which room a call with a person uses (round 45 V1). Pure — tested. */
import { cmp } from '../../utils/compare';

/**
 * The 1:1 room with a person: the newest room that is just you two — theirs
 * you were invited into, or yours with them as its only guest. Pure — tested.
 */
export function lastRoomWith(rooms, accountId, instanceId) {
  return [...(rooms || [])]
    .filter(r => r?.sync?.instanceId === instanceId && !r.sync.serverId && !r.serverId
      && (r.guestOf === accountId || (Array.isArray(r.guestIds) && r.guestIds.length === 1 && r.guestIds[0] === accountId)))
    .sort((a, b) => cmp(b.updatedAt, a.updatedAt))[0] || null;
}

