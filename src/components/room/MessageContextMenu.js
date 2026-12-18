/**
 * MessageContextMenu — thin adapter between the message action registry and the
 * generic ContextMenu. Opened by tapping a bubble (long press enters selection
 * mode instead).
 */
import React, { useMemo } from 'react';
import { useTheme } from '../../theme';
import ContextMenu from '../ui/ContextMenu';
import { resolveMessageActions, resolvePendingActions } from '../../features/room/roomActions';

export default function MessageContextMenu({ visible, onClose, context, position, pending = false }) {
  const theme = useTheme();

  const items = useMemo(() => {
    if (!context) return [];
    const resolve = pending ? resolvePendingActions : resolveMessageActions;
    return resolve(context).map(a => ({
      id: a.id, icon: a.icon, label: a.label,
      destructive: a.destructive,
      color: a.destructive ? theme.colors.danger : undefined,
      run: a.run,
    }));
  }, [context, pending, theme]);

  if (!visible || !context) return null;

  return (
    <ContextMenu
      visible={visible} onClose={onClose} items={items} position={position}
      align={pending ? 'right' : (context.message?.isOwn ? 'right' : 'left')}
      onSelect={(id) => items.find(i => i.id === id)?.run?.(context)}
    />
  );
}
