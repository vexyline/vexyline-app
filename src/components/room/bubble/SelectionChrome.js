import React, { memo } from 'react';
import { Pressable } from 'react-native';
import { useIsSelected, useSelectionActive } from '../../../features/room/selectionStore';
import { stylesFor } from './styles';

/**
 * Selection is shown by restyling the bubble — no checkbox. A checkbox either
 * enters the flex row (shifting every bubble sideways the moment selection
 * starts) or reserves permanent width for nothing.
 *
 * borderWidth is NOT set here: the base styles already use 1.5 everywhere, so
 * only colours change and the text never moves.
 */
export const useSelectedStyle = (id, theme) => {
  const selected = useIsSelected(id);
  return selected ? {
    borderColor: theme.colors.accent,
    backgroundColor: theme.colors.accent + '26',
  } : null;
};

/** Covers the whole row so the empty space beside a short bubble is tappable. */
export const SelectionRowHit = memo(function SelectionRowHit({ theme, onPress, onLongPress }) {
  const active = useSelectionActive();
  const s = stylesFor(theme);
  if (!active) return null;
  return (
    <Pressable style={s.rowHit} onPress={onPress} onLongPress={onLongPress} delayLongPress={280} />
  );
});
