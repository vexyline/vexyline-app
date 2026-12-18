// useRoomsStyles.js — entire file
import { useTheme } from '../../theme';
import roomsStyles from './roomsStyles';

/**
 * One styles object per theme, shared by every component. The cache lives in
 * roomsStyles itself, so this is a map lookup, not a StyleSheet.create.
 */
export function useRoomsStyles() {
  const theme = useTheme();
  return { s: roomsStyles(theme), theme };
}

export default useRoomsStyles;
