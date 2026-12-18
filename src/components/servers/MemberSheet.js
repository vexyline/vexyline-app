/**
 * A member of a server — now the shared person profile (round 36 S6:
 * components/people/UserProfileSheet), shown with the server it is in.
 * `member`: { accountId, name, handle, isOwner, joinedAt, roles }.
 */
import React from 'react';
import UserProfileSheet from '../people/UserProfileSheet';

export default function MemberSheet({ member, server, onClose, self = false }) {
  if (!member) return null;
  return <UserProfileSheet person={{ ...member, instanceId: server?.instanceId || member.instanceId || null }} server={server} onClose={onClose} self={self} />;
}
