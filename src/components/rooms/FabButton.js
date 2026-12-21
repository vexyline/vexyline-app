import React, { memo } from 'react';
import { Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import { useRoomSelectionActive } from '../../features/rooms/roomSelectionStore';

// FabButton.js
// Round 180: `label` — the Library's "+" (the same button) was announced "New room" to screen readers.
function FabButton({ hidden, onPress, style, label }) {
  const { s, theme } = useRoomsStyles();
  const t = useT();
  const selecting = useRoomSelectionActive();
  if (selecting || hidden) return null;

  return (
    <Pressable
      // style last, so it can override s.fab's bottom
      style={[s.fab, { backgroundColor: theme.colors.accent }, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label || t('rooms.newRoom', 'New room')}
    >
      <Feather name="plus" size={24} color={theme.colors.bgBase} />
    </Pressable>
  );
}

export default memo(FabButton);
