/** Shared styles for assistant UI. Cached per theme object. */
import { StyleSheet, Platform } from 'react-native';

const cache = new WeakMap();

export function assistantStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

function build(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    stack: { gap: 22 },
    section: { gap: 10 },
    label: { fontSize: 12, fontWeight: '600', color: c.textSecondary },
    hint: { fontSize: 12, color: c.textGhost, lineHeight: 17 },
    title: { fontSize: 20, fontWeight: '700', color: c.textPrimary },
    body: { fontSize: 14, color: c.textPrimary, lineHeight: 20 },
    link: { fontSize: 13, fontWeight: '600', color: c.accent },

    input: {
      backgroundColor: c.bgElevated, borderRadius: 10,
      paddingHorizontal: 14, minHeight: 46,
      fontSize: 14, color: c.textPrimary,
      borderWidth: 1, borderColor: c.border,
    },
    // Grows with the text up to a point, then scrolls inside (the screen stays put).
    multiline: { paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top', maxHeight: 240 },
    // A FIXED height: long text scrolls inside the box instead of pushing the screen around.
    composeInput: { height: 160, fontSize: 16, lineHeight: 22 },
    personaInput: { minHeight: 120 },

    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
      borderWidth: 1, borderColor: c.border, backgroundColor: c.bgElevated,
    },
    chipOn: { borderColor: c.accent, backgroundColor: c.accentMuted },
    chipText: { fontSize: 13, color: c.textSecondary, fontWeight: '500' },
    chipTextOn: { color: c.accent },

    primaryBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.accent, borderRadius: 12, paddingVertical: 14,
    },
    primaryTxt: { fontSize: 15, fontWeight: '700', color: c.bgBase },
    workingRow: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      borderRadius: 12, paddingVertical: 14, paddingHorizontal: 14,
      backgroundColor: c.bgElevated,
    },
    workingTxt: { flex: 1, fontSize: 14, color: c.textSecondary },

    banner: {
      flexDirection: 'row', gap: 10, alignItems: 'flex-start',
      padding: 12, borderRadius: 10, backgroundColor: c.bgElevated,
      borderWidth: 1, borderColor: c.border,
    },
    bannerTxt: { flex: 1, fontSize: 13, color: c.textSecondary, lineHeight: 18 },

    preview: { alignItems: 'center', gap: 8, paddingVertical: 4 },
    nameInput: {
      fontSize: 20, fontWeight: '700', color: c.textPrimary,
      textAlign: 'center', minWidth: 160, paddingVertical: 4,
    },
    descInput: { fontSize: 13, color: c.textSecondary, textAlign: 'center', minWidth: 200, paddingVertical: 2 },
    previewName: { fontSize: 20, fontWeight: '700', color: c.textPrimary, textAlign: 'center' },
    previewDesc: { fontSize: 13, color: c.textSecondary, textAlign: 'center' },

    photoBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
    iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    iconOption: {
      width: 44, height: 44, borderRadius: 10,
      backgroundColor: c.bgElevated,
      alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: c.border,
    },
    iconOptionOn: { borderColor: c.accent, borderWidth: 2 },
    colorRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    colorDot: { width: 28, height: 28, borderRadius: 14 },
    colorDotOn: { borderWidth: 3, borderColor: c.textPrimary },

    trackRow: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      paddingVertical: 10, paddingHorizontal: 12,
      borderRadius: 10, borderWidth: 1, borderColor: c.border,
    },
    trackBody: { flex: 1, gap: 2 },
    trackLabel: { fontSize: 14, fontWeight: '600', color: c.textPrimary },
    trackHint: { fontSize: 12, color: c.textSecondary },

    refineRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    refineInput: { flex: 1 },
    sendBtn: {
      width: 46, height: 46, borderRadius: 10,
      alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent,
    },

    mono: {
      fontSize: 12, lineHeight: 18, color: c.textSecondary,
      fontFamily: theme.typography?.fontFamilyMono || Platform.select({ ios: 'Menlo', default: 'monospace' }),
      backgroundColor: c.bgElevated, borderRadius: 10, padding: 12,
    },

    choice: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      padding: 12, borderRadius: 10,
      borderWidth: 1, borderColor: c.border,
    },
    choiceOn: { backgroundColor: c.accentMuted, borderColor: c.accent },
    choiceBody: { flex: 1 },
    choiceTitle: { fontSize: 14, fontWeight: '600', color: c.textPrimary },
    choiceTitleOn: { color: c.accent },
    choiceSub: { fontSize: 12, color: c.textSecondary, marginTop: 1 },
    radio: {
      width: 18, height: 18, borderRadius: 9,
      borderWidth: 2, borderColor: c.border,
      alignItems: 'center', justifyContent: 'center',
    },
    radioOn: { borderColor: c.accent },
    radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent },

    // Sheets
    sheetHeader: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12,
    },
    sheetHeaderText: { flex: 1 },
    sheetTitle: { fontSize: 17, fontWeight: '700', color: c.textPrimary },
    sheetSub: { fontSize: 12, color: c.textSecondary, marginTop: 1 },
    sheetClose: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    sheetScroll: { paddingHorizontal: 16, paddingBottom: 32, gap: 14 },
    sheetDesc: { fontSize: 14, color: c.textSecondary, lineHeight: 20 },
  });
}
