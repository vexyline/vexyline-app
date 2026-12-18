import { StyleSheet } from 'react-native';
import { BAR_H } from './constants';
export const HEADER_H = 52;

const cache = new WeakMap();

/** One stylesheet per theme object, not per render. */
export function roomsStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

function build(theme) {
  return StyleSheet.create({
  wrap: { height: BAR_H, overflow: 'hidden' },
  content: { height: BAR_H },
  rule: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
    container: { flex: 1, backgroundColor: theme.colors.bgBase },
    // ── Header ────────────────────────────────────────────────────────────
    header: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      paddingHorizontal: 16, height: HEADER_H,
    },
    headerBtn: {
      width: 32, height: 32, borderRadius: 16,
      alignItems: 'center', justifyContent: 'center',
    },
    title: {
      flex: 1, fontSize: 22, fontWeight: '700',
      color: theme.colors.textPrimary, letterSpacing: -0.3,
    },
    entityTitle: {
      flex: 1, fontSize: 17, fontWeight: '700',
      color: theme.colors.textPrimary,
    },
    selectionTitle: {
      flex: 1, fontSize: 16, fontWeight: '600',
      color: theme.colors.textPrimary,
    },
    searchRow: {
      flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: theme.colors.bgElevated,
      borderRadius: 10, paddingHorizontal: 10, height: 38,
      borderWidth: 1, borderColor: theme.colors.border,
    },
    searchInput: {
      flex: 1, fontSize: 14, color: theme.colors.textPrimary,
      height: 38, padding: 0, margin: 0,
    },
    headerAvatar: {
      width: 28, height: 28, borderRadius: 14,
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    headerAvatarGlyph: { fontSize: 13 },
    headerAvatarInit: { fontSize: 12, fontWeight: '700', color: '#fff' },

    // ── Entity bar ────────────────────────────────────────────────────────
stage: { flex: 1, overflow: 'hidden' },
block: { flex: 1, marginBottom: -BAR_H - HEADER_H },
barClip: { height: BAR_H },
bar: { height: BAR_H, backgroundColor: theme.colors.bgBase },
lists: { flex: 1 },
layerHidden: { opacity: 0 },
overlayLayer: { zIndex: 10, elevation: 10 },
    belowBar: { flex: 1 },
    // Fixed-width cells, no `gap` (round 52): the list's own spacers took the gap too, so the bar and
    // its loading skeleton never had the same spacing. Each cell is 54 wide, its circle centred.
    barScroll: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 10 },
    divider: {
      width: StyleSheet.hairlineWidth, height: 30,
      backgroundColor: theme.colors.border,
      alignSelf: 'center', marginHorizontal: 2,
    },

    bubbleWrap: { alignItems: 'center', gap: 5, width: 54 },
    bubbleGlyph: { fontSize: 19 },
    bubbleAvatar: {
      width: 44, height: 44, borderRadius: 22,
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    bubbleSel: { borderWidth: 2.5, borderColor: theme.colors.accent },
    bubbleInit: { fontSize: 17, fontWeight: '700', color: '#fff' },
    bubbleDot: {
      position: 'absolute', bottom: 1, right: 1,
      width: 10, height: 10, borderRadius: 5, borderWidth: 2,
    },
    bubbleName: {
      fontSize: 10, color: theme.colors.textSecondary,
      textAlign: 'center', width: 50,
    },
    bubbleNameSel: { color: theme.colors.accent },
    addBubble: {
      backgroundColor: theme.colors.bgElevated,
      borderWidth: 1, borderColor: theme.colors.borderStrong, borderStyle: 'dashed',
    },

    // ── Guest strip ───────────────────────────────────────────────────────
    // No wrap + a fixed height: with flexWrap the whole text moved onto a
    // SECOND ROW when it didn't fit beside the icon, and the strip grew over
    // the list (the one-line text alone didn't prevent that).
    guestStrip: {
      flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap', gap: 6, height: 34, overflow: 'hidden',
      marginHorizontal: 8, marginTop: 4,
      paddingHorizontal: 12, paddingVertical: 8,
      borderRadius: 8, borderWidth: 1,
    },
    guestTxt: { fontSize: 12 },
    guestCta: { fontSize: 12, fontWeight: '700' },

    // ── Room card ─────────────────────────────────────────────────────────
    card: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 12, gap: 12,
      // Fixed so the list can use getItemLayout and skip measurement.
      height: 72,
    },
    cardPressed: { backgroundColor: theme.colors.bgElevated },
    cardSelected: { backgroundColor: theme.colors.accentMuted },
    cardAvatar: {
      width: 48, height: 48, borderRadius: 24,
      alignItems: 'center', justifyContent: 'center',
      flexShrink: 0, overflow: 'hidden',
    },
    cardAvatarText: { fontSize: 18, fontWeight: '700', color: '#fff' },
    cardBody: { flex: 1, gap: 3 },
    cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cardTitle: {
      fontSize: 15, fontWeight: '600', color: theme.colors.textPrimary,
      flex: 1, marginRight: 6,
    },
    cardTime: { fontSize: 11, color: theme.colors.textGhost, flexShrink: 0 },
    cardPreview: { fontSize: 13, color: theme.colors.textSecondary, lineHeight: 18 },

    // ── List ──────────────────────────────────────────────────────────────
    sep: { height: StyleSheet.hairlineWidth, marginLeft: 76, backgroundColor: theme.colors.border },
    listContent: {},   // bottom padding: RoomLists (just clear of the tab bar)
    empty: {
      alignItems: 'center', justifyContent: 'center',
      gap: 10, paddingHorizontal: 40, paddingTop: 80,
    },
    emptyIcon: {
      width: 58, height: 58, borderRadius: 29, borderWidth: 1,
      alignItems: 'center', justifyContent: 'center',
    },
    emptyTitle: { fontSize: 16, fontWeight: '600', color: theme.colors.textPrimary },
    emptySub: { fontSize: 13, color: theme.colors.textSecondary, textAlign: 'center' },

    // ── Search-in-messages footer ─────────────────────────────────────────
    searchMore: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      paddingHorizontal: 16, paddingVertical: 14,
    },
    searchMoreTxt: { fontSize: 13, fontWeight: '600', color: theme.colors.accent },
    resultSection: {
      fontSize: 11, fontWeight: '700', letterSpacing: 0.6,
      color: theme.colors.textGhost,
      paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6,
    },
    hitRow: { paddingHorizontal: 16, paddingVertical: 10, gap: 2 },
    hitRoom: { fontSize: 12, fontWeight: '600', color: theme.colors.textSecondary },
    hitText: { fontSize: 14, color: theme.colors.textPrimary },

    // ── FAB ───────────────────────────────────────────────────────────────
fab: {
  position: 'absolute',
  right: 20,
  // `bottom` is set by the screen — it needs insets.bottom, which can't
  // live in a static stylesheet.
  width: 56, height: 56, borderRadius: 28,
  alignItems: 'center', justifyContent: 'center',
  elevation: 8,
  shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.3, shadowRadius: 8,
},
  });
}

export default roomsStyles;
