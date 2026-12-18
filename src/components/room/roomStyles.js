import { BAR } from '../chrome/BarKit';
import { StyleSheet } from 'react-native';
import { HEADER_H } from '../../features/rooms/roomsStyles';

const cache = new WeakMap();

/** One stylesheet per theme object, not per render. */
export function roomStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

function build(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },
    // Fixed height. An intrinsically sized bar measures after the title text
    // resolves, which is the jump you see entering a room.
    topBar: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 8, gap: BAR.gap, height: HEADER_H,
    },
    // Same pills, chip and avatar as every other header (BarKit BAR).
    pillBtn: {
      backgroundColor: theme.colors.bgElevated,
      borderRadius: 999, width: BAR.pill, height: BAR.pill,
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    },
    actions: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      
    },
    selectionCount: {
      flex: 1, textAlign: 'center', fontSize: 15,
      fontWeight: '600', color: theme.colors.textPrimary,
    },
    titleChip: {
      flex: 1, alignItems: 'center', justifyContent: 'center',
      flexDirection: 'row', gap: 7,
      backgroundColor: theme.colors.bgElevated,
      borderRadius: 999, paddingHorizontal: 10, height: BAR.pill,
    },
    titleAvatar: {
      width: BAR.avatar, height: BAR.avatar, borderRadius: BAR.avatar / 2,
      alignItems: 'center', justifyContent: 'center',
    },
    titleText: { fontSize: 14, fontWeight: '600', color: theme.colors.textPrimary },
    titleSub: { fontSize: 11, color: theme.colors.textGhost, marginTop: 1 },
    // Reserved so the strip appearing after the deferred mount doesn't shift
    // the list.
    messageList: {
      flexGrow: 1,                  // ← add
      paddingHorizontal: 6, paddingVertical: 4, gap: 2,   // narrower sides (round 40 B4)
    },
    emptyChat: {
      flex: 1, alignItems: 'center', justifyContent: 'center',
      // No scaleY flip: it's drawn OUTSIDE the inverted list now (MessageList),
      // so the old correction turned it upside down.
      paddingVertical: 60, gap: 10,
    },
    emptyIconWrap: {
      width: 60, height: 60, borderRadius: 30, borderWidth: 1,
      alignItems: 'center', justifyContent: 'center',
    },
    emptyChatText: { fontSize: 14, color: theme.colors.textSecondary, fontWeight: '500' },
  });
}

export default roomStyles;
