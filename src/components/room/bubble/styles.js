import { StyleSheet } from 'react-native';

const cache = new WeakMap();

/** One stylesheet per theme object, not per render. */
export function stylesFor(theme) {
  let s = cache.get(theme);
  if (!s) { s = make(theme); cache.set(theme, s); }
  return s;
}

function make(theme) {
  return StyleSheet.create({
    // ── layout ──────────────────────────────────────────────────────────
    wrap: {
      flexDirection: 'row', alignItems: 'flex-end',
      paddingHorizontal: 4, borderRadius: theme.radii.md,
    },
    wrapOwn: { justifyContent: 'flex-end' },
    wrapOther: { justifyContent: 'flex-start' },
    // Round 51: the same gap on the free side of every bubble — the width of the small avatar
    // column (34). Others' bubbles stop 34 short of the right edge; yours 34 short of the left,
    // exactly where theirs start. No percentage: it gave others almost no right margin.
    // Round 52: the column TAKES the free width (flex: 1) and the bubble sits at its start or end at
    // its own size — a shrinking column let a long line (no eye icon to widen the foot) run out of it.
    column: { flex: 1, minWidth: 0, gap: 4 },
    columnOwn: { alignItems: 'flex-end', marginLeft: 34 },
    columnOther: { alignItems: 'flex-start', marginRight: 34 },
    senderName: {
      fontSize: theme.typography.sizeXs, marginLeft: 2, marginBottom: 2,
      color: theme.colors.textGhost,
    },
    avatar: {
      width: 28, height: 28, borderRadius: 14, overflow: 'hidden',
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      backgroundColor: theme.colors.bgElevated, marginRight: 6, alignSelf: 'flex-end',
    },
    avatarText: { fontSize: 11, fontWeight: '600', color: theme.colors.textPrimary },
    avatarImg: { width: 28, height: 28, borderRadius: 14 },
    avatarSpace: { width: 34, flexShrink: 0 },
    failIcon: { position: 'absolute', top: 9, right: 9 },

    // ── bubbles ─────────────────────────────────────────────────────────
    // borderWidth is 1.5 in EVERY state. Selection only swaps colours: a
    // 0.5 → 1.5 change on select shifts the text by one pixel.
    bubble: { borderRadius: theme.radii.md, paddingHorizontal: 8, paddingVertical: 6, gap: 4, borderWidth: 1.5, maxWidth: '100%' },   // tighter (round 33 M2)
    bubbleOwn: {
      backgroundColor: theme.colors.userBubble,
      borderColor: theme.colors.border,
      borderBottomRightRadius: theme.radii.xs, minWidth: 60,
    },
    bubbleOther: {
      backgroundColor: theme.colors.otherBubble,
      borderColor: theme.colors.border,
      borderBottomLeftRadius: theme.radii.xs, minWidth: 60,
    },
    bubbleTranslating: { opacity: 0.7 },
    pressed: { opacity: 0.9 },
    text: { fontSize: theme.typography.sizeMd, lineHeight: 22, color: theme.colors.textPrimary },

    // ── selection ───────────────────────────────────────────────────────
    rowHit: { ...StyleSheet.absoluteFillObject, zIndex: 2 },

    // ── footer ──────────────────────────────────────────────────────────
    langTagRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    // The time on the last text line (round 39 R3), or on a line of its own at the right.
    footOverlay: { position: 'absolute', right: 8, bottom: 5, flexDirection: 'row', alignItems: 'center' },
    footLine: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: -2 },
    // One line box for the time and its icons (round 52): no font padding, a fixed line height —
    // the globe / ✓ sat off the time's middle.
    langTag: { fontSize: theme.typography.sizeXs, lineHeight: 14, includeFontPadding: false, textAlignVertical: 'center' },
    translating: { fontSize: theme.typography.sizeSm, color: theme.colors.textGhost },
    swapBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 4, height: 14 },   // closer to the time (round 48); centred on it (round 52)
    swapCount: { fontSize: theme.typography.size2xs, fontWeight: '600' },
    moreChip: {
      flexDirection: 'row', alignItems: 'center', gap: 5,
      alignSelf: 'flex-start', marginTop: 2,
      paddingHorizontal: 9, paddingVertical: 4,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors.bgElevated,
    },
    moreTxt: { fontSize: theme.typography.size2xs, fontWeight: '600', color: theme.colors.warning },

    // ── assistant ───────────────────────────────────────────────────────
    thinkingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    // Long activity lines ("Searching Wikipedia: …") wrap inside the bubble.
    activityTxt: { flexShrink: 1, flexWrap: 'wrap' },
    llmWrap: { marginVertical: 4, paddingHorizontal: 4 },   // the same left edge as people's avatars (round 40 B5)
    llmBubble: {
      borderRadius: theme.radii.md, borderLeftWidth: 2.5, padding: 8, gap: 6,
      borderWidth: 1.5, borderColor: 'transparent',
    },
    llmHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 18 },
    personaAvatar: {
      width: 20, height: 20, borderRadius: 10,
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: theme.colors.llm,
    },
    personaName: {
      flex: 1, fontSize: theme.typography.sizeXs,
      fontWeight: theme.typography.weightSemibold, color: theme.colors.llm,
    },
    llmText: { fontSize: theme.typography.sizeMd, lineHeight: 22, color: theme.colors.textPrimary },

    // ── audio ───────────────────────────────────────────────────────────
    audioWrap: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: theme.colors.bgElevated,
      borderRadius: theme.radii.full,
      paddingHorizontal: 10, paddingVertical: 6,
      alignSelf: 'flex-start', marginTop: 4,
    },
    audioLabel: { fontSize: theme.typography.sizeXs, color: theme.colors.textSecondary },
    barTrack: { width: 60, height: 3, borderRadius: 2, backgroundColor: theme.colors.border, overflow: 'hidden' },
    barFill: { height: 3, borderRadius: 2 },

    // ── code / reasoning ────────────────────────────────────────────────
    codeWrap: {
      borderRadius: theme.radii.sm, borderWidth: 1, overflow: 'hidden', marginVertical: 4,
      borderColor: theme.colors.border, backgroundColor: theme.colors.bgBase,
    },
    codeHead: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 10, paddingVertical: 6,
      backgroundColor: theme.colors.bgElevated,
    },
    codeLang: {
      fontSize: theme.typography.size2xs, fontWeight: '600',
      letterSpacing: 0.5, color: theme.colors.textGhost,
    },
    // Round 180: room above the first line too — it sat against the language bar (seen in WebKitGTK and Chrome).
    codeBody: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 10 },
    more: { alignItems: 'center', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
    code: {
      fontSize: 12, lineHeight: 18,
      color: theme.colors.textPrimary,
      fontFamily: theme.typography.fontFamilyMono,
    },
    reasonHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
    reasonLabel: { fontSize: theme.typography.sizeXs, fontStyle: 'italic', color: theme.colors.textGhost },
    reasonBody: {
      fontSize: theme.typography.sizeSm, lineHeight: 19, opacity: 0.75,
      paddingLeft: 8, color: theme.colors.textSecondary,
    },

    // ── live / pending ──────────────────────────────────────────────────
    liveWrap: { paddingHorizontal: 12, paddingVertical: 4 },
    liveBubble: {
      alignSelf: 'flex-end', maxWidth: '86%',
      borderRadius: theme.radii.md, borderBottomRightRadius: theme.radii.xs,
      borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 4,
      backgroundColor: theme.colors.userBubble,
    },
    liveText: { fontSize: theme.typography.sizeMd, lineHeight: 22, color: theme.colors.textPrimary },
    livePreview: { fontSize: theme.typography.sizeSm, opacity: 0.7 },
  });
}
