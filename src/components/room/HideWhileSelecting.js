import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useSelectionActive } from '../../features/room/selectionStore';

/**
 * display:none, not null. Unmounting ParticipantBar removed its height from
 * the layout, so the whole message list jumped up on entering selection mode
 * and back down on leaving it.
 */
export default function HideWhileSelecting({ children }) {
  const active = useSelectionActive();
  return <View style={active ? s.hidden : undefined}>{children}</View>;
}

const s = StyleSheet.create({ hidden: { display: 'none' } });
