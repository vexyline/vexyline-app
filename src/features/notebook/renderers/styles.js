/**
 * Body styles shared by every renderer. One sheet, not one per module —
 * renderers should be able to use each other's primitives (the audio renderer
 * embeds the prose one) without duplicating rules.
 */
import { StyleSheet } from 'react-native';

const cache = new WeakMap();
export function bodyStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

function build(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    block: { paddingHorizontal: 20, gap: 14 },
    sectionLabel: {
      fontSize: 10, fontWeight: '700', color: c.textSecondary,
      textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8,
    },
    empty: { fontSize: 15, lineHeight: 23, color: c.textGhost },

    // prose
    h2: { fontSize: 17, fontWeight: '700', color: c.textPrimary, marginTop: 6 },
    para: { fontSize: 15, lineHeight: 23, color: c.textPrimary },

    // words
    wordCard: {
      padding: 14, borderRadius: 14, gap: 6,
      backgroundColor: c.bgElevated, borderWidth: 1, borderColor: c.border,
    },
    word: { fontSize: 16, fontWeight: '600' },
    translation: { fontSize: 14, color: c.textSecondary, marginTop: 2 },
    example: {
      fontSize: 13, lineHeight: 20, fontStyle: 'italic', color: c.textGhost,
      borderLeftWidth: 2, borderLeftColor: c.border, paddingLeft: 10, marginTop: 2,
    },

    // quiz
    revealAll: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
    revealAllText: { fontSize: 12, fontWeight: '600' },
    qCard: {
      padding: 14, borderRadius: 14, gap: 8,
      backgroundColor: c.bgElevated, borderWidth: 1, borderColor: c.border,
    },
    qHead: { flexDirection: 'row', gap: 10, marginBottom: 2 },
    qNum: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 16 },
    qText: { flex: 1, fontSize: 15, lineHeight: 22, color: c.textPrimary, fontWeight: '500' },
    option: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10,
    },
    optionLetter: { fontSize: 12, fontWeight: '700', color: c.textGhost, minWidth: 14 },
    optionText: { flex: 1, fontSize: 14, lineHeight: 20, color: c.textSecondary },
    qHint: { fontSize: 11, color: c.textGhost, marginTop: 2 },
  });
}
