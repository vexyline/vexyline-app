import React, { useMemo } from 'react';
import { useMenuStore, useMenuState } from '../../features/room/menuStore';
import MessageContextMenu from '../room/MessageContextMenu';

/**
 * `buildMessageContext` and `pendingContext` come from RoomScreen but are
 * stable — the message itself arrives from the store, not from props, so
 * opening a menu never touches the screen above.
 */
export default function MenuHost({ buildMessageContext, pendingContext }) {
  const { open, kind, message, position } = useMenuState();
  const store = useMenuStore();

  const context = useMemo(() => {
    if (!open) return null;
    return kind === 'pending' ? pendingContext : buildMessageContext(message);
  }, [open, kind, message, buildMessageContext, pendingContext]);

  if (!open) return null;

  return (
    <MessageContextMenu
      visible
      onClose={store.close}
      context={context}
      position={position}
      pending={kind === 'pending'}
    />
  );
}
