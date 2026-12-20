/**
 * ONE LOOK for every "who / what is this" sheet (round 38 U1/U2, round 39 R7):
 * a person, an assistant (yours or a server's), a space, a contact, a server.
 *
 *   ProfileHero   the profile's top, as the Rooms assistant profile has it:
 *                 a banner in its colour (⋮ and ✕ on it), the big avatar over
 *                 the banner's edge with the main buttons beside it, the name,
 *                 what it is (or its @handle — a tap copies), badges, a line
 *                 of description
 *   Stat / Stats  the figures row
 *   SheetHead     the header of a sheet's inner views (‹ back · title)
 *   InfoCard, Line, ActionRow, Badge — facts and actions
 */
import { outlinedOn } from '../../utils/colors';
import { HANDLE_AREA_H } from '../ui/sheetMetrics';
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, TextInput, ActivityIndicator, Platform, Modal, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FastImage from '../ui/FastImage';
import { t as tx } from '../../i18n';

/** The big avatar of a profile: a photo, an icon or a letter, on its colour, in a ring. */
export function HeroAvatar({ c, color, uri = null, icon = null, letter = null, size = 72 }) {
  // Round 130: a picture opens whole, in a plain viewer (no rounded mask, nothing else on it).
  const [open, setOpen] = useState(false);
  const face = (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: uri ? 'transparent' : color, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri ? <FastImage source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : icon ? <Feather name={icon} size={size * 0.42} color="#fff" />
          : <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.42 }}>{String(letter || '?').replace('@', '').slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
  return (
    <View style={[st.heroRing, { borderColor: c.bgBase, backgroundColor: c.bgBase, borderRadius: size * 0.3 + 6 }]}>
      {uri ? (
        <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={tx('profile.openPicture', 'Open the picture')}>{face}</Pressable>
      ) : face}
      {uri ? <PictureViewer uri={uri} visible={open} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

/** One picture, whole, on black — tap anywhere (or Escape, or Back) to close. */
export function PictureViewer({ uri, visible, onClose }) {
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={st.viewer} onPress={onClose} accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')}>
        <FastImage source={{ uri }} style={{ width: width - 24, height: height - 96 }} resizeMode="contain" />
        <View style={st.viewerClose} pointerEvents="none"><Feather name="x" size={22} color="#fff" /></View>
      </Pressable>
    </Modal>
  );
}

/** A profile's main button: filled in its colour (primary) or outlined. */
export function HeroButton({ c, color, icon, label, onPress, primary = false }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => [primary ? [st.primary, { backgroundColor: color || c.accent }] : [st.secondary, { borderColor: c.border }], pressed && { opacity: 0.8 }]}>
      <Feather name={icon} size={15} color={primary ? '#fff' : c.textSecondary} />
      <Text style={[st.btnTxt, { color: primary ? '#fff' : c.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

/** A round icon button beside a profile's main button (add contact, notifications). */
/** `filled`: the main one (Message) — in the entity's colour (round 41 E3). */
export function HeroIconButton({ c, icon, onPress, active = false, color = null, label, filled = false }) {
  const tint = color || c.accent;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => [st.iconBtn, filled ? { borderColor: tint, backgroundColor: tint } : { borderColor: active ? tint : c.border, backgroundColor: active ? `${tint}1F` : 'transparent' }, pressed && { opacity: 0.8 }]}>
      <Feather name={icon} size={16} color={filled ? '#fff' : active ? tint : c.textSecondary} />
    </Pressable>
  );
}

/** `bannerUri` (round 42 H1/U2/U3): a header picture over the colour. */
/**
 * A description that may be long (round 85, asked for): cut at `lines`, tap to read it all, tap
 * again to fold it. Only pressable when it was cut.
 */
export function ExpandableText({ text, lines = 4, style, c, t }) {
  const [open, setOpen] = useState(false);
  // Cut or not: the full text's height (measured out of sight) against the shown one's — the same
  // on phones and the web (which reports no text lines).
  const [fullH, setFullH] = useState(0);
  const [shownH, setShownH] = useState(0);
  const cut = !open && fullH > shownH + 2;
  const can = cut || open;
  return (
    <Pressable onPress={can ? () => setOpen(v => !v) : undefined} disabled={!can}
      accessibilityRole={can ? 'button' : 'text'} accessibilityState={can ? { expanded: open } : undefined}>
      <Text style={style} numberOfLines={open ? undefined : lines} onLayout={(e) => setShownH(e.nativeEvent.layout.height)}>{text}</Text>
      {!open && (
        <View style={st.measure} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={style} onLayout={(e) => setFullH(e.nativeEvent.layout.height)}>{text}</Text>
        </View>
      )}
      {can && <Text style={[st.more, { color: c.accent }]}>{open ? t('sheet.less', 'Show less') : t('sheet.more', 'Show more')}</Text>}
    </Pressable>
  );
}

/**
 * Edited right where it is shown (round 85, asked for — the name had a page of its own; a bio had
 * none): tap → the same text becomes a field; ✓ / Enter / leaving it saves; ✕ / Esc puts it back.
 * onSave(v) may be async (a spinner while it runs; on an error the field stays open).
 */
export function InlineEdit({ c, t, value, placeholder, onSave, textStyle, multiline = false, maxLength = 60, label, onEditing = null }) {
  const [editing, setEditingState] = useState(false);
  // The hero hides what sits beside the name (the plan's badge) while it is edited (round 92).
  const setEditing = (v) => { setEditingState(v); onEditing?.(v); };
  const [draft, setDraft] = useState(value || '');
  const [busy, setBusy] = useState(false);
  // Round 98 ("the bio still doesn't update when I confirm"): what was saved shows at once, whatever
  // the caller's copy does — until the caller's value itself changes.
  const [saved, setSaved] = useState(null);
  useEffect(() => { setSaved(null); }, [value]);
  const shown = saved !== null ? saved : (value || '');
  const open = () => { setDraft(shown); setEditing(true); };
  const done = async () => {
    const v = draft.trim();
    if (v === shown.trim()) { setEditing(false); return; }
    setBusy(true);
    try { await onSave(v); setSaved(v); setEditing(false); } catch { /* the caller said why */ } finally { setBusy(false); }
  };
  if (!editing) {
    return (
      <Pressable onPress={open} hitSlop={6} style={st.inlineShown} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[textStyle, { flexShrink: 1 }, !shown && { color: c.textGhost, fontStyle: 'italic' }]} numberOfLines={multiline ? 6 : 2}>{shown || placeholder}</Text>
        {/* Centred on the text beside it (round 92). */}
        <Feather name="edit-2" size={13} color={c.textGhost} />
      </Pressable>
    );
  }
  return (
    <View style={st.inlineRow}>
      <TextInput value={draft} onChangeText={setDraft} autoFocus multiline={multiline} maxLength={maxLength} editable={!busy}
        placeholder={placeholder} placeholderTextColor={c.textGhost} accessibilityLabel={label}
        onSubmitEditing={multiline ? undefined : done} blurOnSubmit={!multiline} returnKeyType="done"
        onKeyPress={(e) => { if (e?.nativeEvent?.key === 'Escape') setEditing(false); }}
        style={[textStyle, multiline ? st.inlineInput : st.inlineLine, { borderColor: c.accent, color: c.textPrimary },
          multiline ? { backgroundColor: c.bgInput || c.bgElevated } : { fontSize: Math.round((StyleSheet.flatten(textStyle)?.fontSize || 18) * 0.82) }]} />
      {busy ? <ActivityIndicator color={c.accent} /> : (<>
        <Pressable onPress={done} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.save', 'Save')}><Feather name="check" size={20} color={c.accent} /></Pressable>
        <Pressable onPress={() => setEditing(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('common.cancel', 'Cancel')}><Feather name="x" size={18} color={c.textGhost} /></Pressable>
      </>)}
    </View>
  );
}

export function ProfileHero({ c, t, color, avatar, name, nameIcon = null, nameBadge = null, onName = null, kind = null, onKind = null, description = null, badges = null, buttons = null, onMore = null, onClose = null, bannerUri = null, nameSlot = null, bioSlot = null }) {
  const [copied, setCopied] = useState(false);
  const copyKind = () => { onKind(); setCopied(true); setTimeout(() => setCopied(false), 1400); };
  return (
    <View>
      {/* With a picture, a neutral ground under it (round 44 B2): the colour
          flashed behind the header while the picture came in. */}
      <View style={[st.banner, { backgroundColor: bannerUri ? c.bgElevated : (color || c.accent), overflow: 'hidden' }]}>
        {!!bannerUri && <FastImage source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
        <View style={st.bannerActions}>
          {!!onMore && (
            <Pressable onPress={onMore} hitSlop={10} style={st.bannerBtn} accessibilityRole="button" accessibilityLabel={t('common.more', 'More')}>
              <Feather name="more-horizontal" size={18} color="#fff" />
            </Pressable>
          )}
          {!!onClose && (
            <Pressable onPress={onClose} hitSlop={10} style={st.bannerBtn} accessibilityRole="button" accessibilityLabel={t('common.close', 'Close')}>
              <Feather name="x" size={18} color="#fff" />
            </Pressable>
          )}
        </View>
      </View>
      <View style={st.identity}>
        <View style={st.idRow}>
          {avatar}
          {!!buttons && <View style={st.idActions}>{buttons}</View>}
        </View>
        <View style={st.nameRow}>
          {nameSlot || (onName ? (
            // Your own name (round 82, asked for): tap it to change it.
            <Pressable onPress={onName} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }} accessibilityRole="button" accessibilityLabel={t('profile.changeName', 'Change your name')}>
              <Text style={[st.heroName, st.inRow, { color: c.textPrimary, flexShrink: 1 }]} numberOfLines={2}>{name}</Text>
              <Feather name="edit-2" size={14} color={c.textGhost} />
            </Pressable>
          ) : <Text style={[st.heroName, st.inRow, { color: c.textPrimary, flexShrink: 1 }]} numberOfLines={2}>{name}</Text>)}
          {!!nameIcon && <Feather name={nameIcon} size={16} color={c.textGhost} />}
          {nameBadge}
        </View>
        {!!kind && (onKind
          // Copied: a ✓ for a moment, right there (round 85 — it gave no sign; no pill over the sheet).
          ? <Pressable onPress={copyKind} hitSlop={6} style={st.sub} accessibilityRole="button" accessibilityLabel={t('sheet.copyHandle', 'Copy {{handle}}', { handle: kind })}><Text style={[st.kind, outlinedOn(color || c.accent, c.bgElevated)]}>{kind}</Text><Feather name={copied ? 'check' : 'copy'} size={12} color={copied ? c.accent : c.textGhost} />{copied && <Text style={{ color: c.accent, fontSize: 12 }}>{t('sheet.copied', 'Copied')}</Text>}</Pressable>
          : <Text style={[st.kind, outlinedOn(color || c.accent, c.bgElevated)]}>{kind}</Text>)}
        {!!badges && <View style={st.badges}>{badges}</View>}
        {bioSlot || (!!description && <ExpandableText text={description} lines={4} style={[st.desc, { color: c.textSecondary }]} c={c} t={t} />)}
      </View>
    </View>
  );
}

/**
 * A profile's body, SCROLLING (round 43 S5): a long profile opened to full
 * height can be read to its end. The sheet already keeps clear of the
 * system bar (BottomSheet pads by the bottom inset); this adds the room after
 * the last line.
 */
export function SheetScroll({ children, style = null }) {
  return (
    <ScrollView contentContainerStyle={[{ paddingBottom: 24 }, style]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Stats({ children }) {
  return <View style={st.stats}>{children}</View>;
}

export function Stat({ c, value, label, onPress = null }) {
  const body = (
    <>
      <Text style={[st.statValue, { color: c.textPrimary }]}>{value}</Text>
      <Text style={[st.statLabel, { color: c.textGhost }]} numberOfLines={1}>{label}</Text>
    </>
  );
  // Round 162: a count that opens what it counts (a server's members).
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${value} ${label}`}
        style={({ pressed }) => [st.stat, { backgroundColor: c.bgElevated }, pressed && { opacity: 0.7 }]}>{body}</Pressable>
    );
  }
  return <View style={[st.stat, { backgroundColor: c.bgElevated }]}>{body}</View>;
}

/** A titled block of a profile (as the Rooms assistant profile has them). */
export function Section({ c, title, children }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.7, color: c.textGhost }}>{title}</Text>
      {children}
    </View>
  );
}

/** One line of a Section: an icon, the text. */
export function Fact({ c, icon, children, strong = false }) {
  return (
    <View style={st.fact}>
      <Feather name={icon} size={14} color={c.textGhost} />
      <Text style={{ flex: 1, fontSize: 14, color: strong ? c.textPrimary : c.textSecondary }}>{children}</Text>
    </View>
  );
}

export function SheetHead({ c, t, title = '', onBack = null, onMore = null }) {
  return (
    <View style={st.head}>
      {onBack
        ? <Pressable onPress={onBack} hitSlop={10} style={st.icon} accessibilityRole="button" accessibilityLabel={t('common.back', 'Back')}><Feather name="chevron-left" size={22} color={c.textPrimary} /></Pressable>
        : <View style={st.icon} />}
      <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
      {onMore
        ? <Pressable onPress={onMore} hitSlop={10} style={st.icon} accessibilityRole="button" accessibilityLabel={t('common.more', 'More')}><Feather name="more-vertical" size={20} color={c.textPrimary} /></Pressable>
        : <View style={st.icon} />}
    </View>
  );
}

/** The avatar: a photo, an icon on a colour, or a letter. */
export function BigAvatar({ color, icon = null, letter = null, uri = null, size = 64 }) {
  return (
    <View style={[st.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: uri ? 'transparent' : color, overflow: 'hidden' }]}>
      {uri ? <FastImage source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : icon ? <Feather name={icon} size={size * 0.42} color="#fff" />
          : <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.4 }}>{String(letter || '?').slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
}

export function EntityTop({ c, avatar, name, sub = null, onSub = null, badges = null }) {
  return (
    <View style={st.top}>
      {avatar}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: c.textPrimary }} numberOfLines={1}>{name}</Text>
        {!!sub && (onSub
          ? <Pressable onPress={onSub} hitSlop={6} style={st.sub} accessibilityRole="button"><Text style={{ fontSize: 14.5, color: c.accent, fontWeight: '600' }}>{sub}</Text><Feather name="copy" size={12} color={c.textGhost} /></Pressable>
          : <Text style={{ fontSize: 14, color: c.textSecondary }} numberOfLines={2}>{sub}</Text>)}
        {!!badges && <View style={st.badges}>{badges}</View>}
      </View>
    </View>
  );
}

export function Badge({ c, icon, text, danger = false }) {
  return (
    <View style={[st.badge, { backgroundColor: danger ? `${c.danger}1F` : c.bgElevated }]}>
      <Feather name={icon} size={11} color={danger ? c.danger : c.textSecondary} />
      <Text style={{ fontSize: 11.5, fontWeight: '700', color: danger ? c.danger : c.textSecondary }}>{text}</Text>
    </View>
  );
}

export function InfoCard({ c, children }) {
  return <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>{children}</View>;
}

export function Line({ c, icon, children }) {
  return (
    <View style={st.row}>
      <Feather name={icon} size={15} color={c.textSecondary} />
      <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{children}</Text>
    </View>
  );
}

export function ActionRow({ c, icon, label, hint = null, danger = false, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.action, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
      <View style={[st.aIcon, { backgroundColor: danger ? `${c.danger}1F` : c.bgElevated }]}><Feather name={icon} size={16} color={danger ? c.danger : c.textSecondary} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: danger ? c.danger : c.textPrimary }}>{label}</Text>
        {!!hint && <Text style={{ fontSize: 12.5, color: c.textGhost }} numberOfLines={1}>{hint}</Text>}
      </View>
    </Pressable>
  );
}

export const sheetStyles = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  note: { fontSize: 12.5, lineHeight: 18 },
});

const st = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center' },
  viewerClose: { position: 'absolute', top: 44, right: 18, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  // Edge to edge (round 43 S4): up under the sheet's handle (BottomSheet draws
  // the handle above it) and into the sheet's own rounded corners — no rim.
  banner: { height: 102, marginTop: -HANDLE_AREA_H },
  bannerActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, padding: 12 },
  bannerBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.28)', alignItems: 'center', justifyContent: 'center' },
  identity: { paddingHorizontal: 16, marginTop: -40, paddingBottom: 10 },
  idRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', alignSelf: 'stretch' },
  idActions: { flexDirection: 'row', gap: 8, marginTop: 44, marginLeft: 'auto', paddingBottom: 2 },
  heroRing: { alignSelf: 'flex-start', borderWidth: 5 },
  heroName: { fontSize: 22, fontWeight: '800', marginTop: 8 },
  inlineShown: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  inlineInput: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginTop: 6 },
  // A name edited in place (round 92: "smaller, seamless, responsive"): a line under the text, no box.
  inlineLine: { flex: 1, minWidth: 0, borderBottomWidth: 1.5, paddingHorizontal: 0, paddingVertical: 2, backgroundColor: 'transparent', ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null) },
  // The space above is the ROW's (round 87): the name kept it alone, and the plan's badge and icons
  // sat higher than the name they belong to.
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  inRow: { marginTop: 0 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  kind: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  desc: { fontSize: 13.5, lineHeight: 19, marginTop: 8 },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  more: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  primary: { height: 32, borderRadius: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secondary: { height: 32, borderRadius: 16, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  btnTxt: { fontWeight: '700', fontSize: 14 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 11, marginTop: 2 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 4 },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 22, borderRadius: 11 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12 },
  aIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});

/** The hero's name and description styles, for a field edited in their place (round 85). */
export const heroText = () => ({ name: [st.heroName, st.inRow], desc: st.desc });
