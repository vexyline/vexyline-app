/**
 * One notebook row.
 *
 * `memo` is load-bearing, so every prop must be stable: the card takes
 * primitives plus the selection store and derives its own handlers. An
 * `onPress` closure built in renderItem would defeat the memo.
 *
 * The type icon stays on the left in every mode. Selection replaces the
 * trailing menu button instead, in a fixed-width slot, so nothing shifts when
 * selection starts.
 */
import React, { useDeferredValue, memo, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import EntryIcon from './EntryIcon';

import { useTheme } from '../../theme';
import { useIsSelected, useSelectionActive } from '../../features/room/selectionStore';
import { artifactKind, typeLabel } from '../../features/notebook/artifactKind';
import { shortDate } from '../../utils/formatDate';
import { hexToRgba } from '../../utils/colors';

export const ROW_H = 72;
export const SEP_H = StyleSheet.hairlineWidth;

/** Rows are a fixed height. Keep ROW_H in sync with s.card or scroll drifts. */
export const getItemLayout = (_d, index) => ({
  length: ROW_H + SEP_H,
  offset: (ROW_H + SEP_H) * index,
  index,
});

/**
 * Selection is read where it shows: the tinted background and the trailing
 * check / ⋯ are tiny children that subscribe; the card itself does NOT —
 * entering or leaving selection mode re-rendered every card on screen
 * (slow with many entries). Taps read the store when they happen.
 */
const SelectedBg = memo(function SelectedBg({ id, s }) {
  const selected = useIsSelected(id);
  return selected ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.cardSelected]} /> : null;
});

const Trailing = memo(function Trailing({ id, s, theme, tr, onActions }) {
  const selected = useIsSelected(id);
  // Deferred: × (leaving selection) repaints the header in its own frame;
  // the cards' checkboxes follow right after, never holding it up.
  const active = useDeferredValue(useSelectionActive());
  const openActions = useCallback(() => onActions(id), [onActions, id]);
  return (
    <View style={s.trailing}>
      {active ? (
        // Selection is UI state, not a type property, so it uses the accent.
        <View style={[s.check, selected && s.checkOn]}>
          {selected && <Feather name="check" size={13} color={theme.colors.bgBase} />}
        </View>
      ) : (
        <Pressable onPress={openActions} hitSlop={10} style={s.trailing} accessibilityRole="button" accessibilityLabel={tr('common.more', "More")}>
          <Feather name="more-vertical" size={16} color={theme.colors.textGhost} />
        </Pressable>
      )}
    </View>
  );
});

const ArtifactCard = memo(function ArtifactCard({
  id, type, title, createdAt, theme, tr, onOpen, onActions, selection, meta = null, appIcon = null, unsynced = false,
}) {
  const s = makeStyles(theme);
  const { icon, color } = artifactKind(type, theme);
  const label = title || tr('notebook.fallbackTitle', "From a room");

  const press = useCallback(() => {
    if (selection.isActive()) selection.toggle(id); else onOpen(id);
  }, [selection, id, onOpen]);

  // While selecting, long-press adds to the selection. start() would reset it
  // to this one item and silently drop everything already picked.
  const longPress = useCallback(() => {
    if (selection.isActive()) selection.extendTo(id); else selection.start(id);
  }, [selection, id]);

  return (
    <Pressable
      onPress={press}
      onLongPress={longPress}
      delayLongPress={280}
      style={({ pressed }) => [s.card, pressed && s.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <SelectedBg id={id} s={s} />
      <View style={[s.iconWrap, { backgroundColor: hexToRgba(color, 9) }]}>
        <EntryIcon icon={icon} color={color} size={20} appIcon={appIcon} />
      </View>

      <View style={s.body}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text style={[s.type, { color }]} numberOfLines={1}>{typeLabel(type)}</Text>
          {/* Only on this device (round 78): not part of what a host keeps. */}
          {unsynced && <Feather name="cloud-off" size={11} color={theme.colors.textGhost} accessibilityLabel={tr('notebook.notSynced', 'Only on this device')} />}
        </View>
        <Text style={s.title} numberOfLines={1}>{label}</Text>
        {/* What's inside, at a glance: length, words, dimensions. */}
        {!!meta && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <Feather name={meta.icon} size={11} color={theme.colors.textGhost} />
            <Text style={{ fontSize: 11.5, color: theme.colors.textGhost }} numberOfLines={1}>{meta.text}</Text>
          </View>
        )}
      </View>

      <Text style={s.date}>{shortDate(createdAt, tr)}</Text>

      <Trailing id={id} s={s} theme={theme} tr={tr} onActions={onActions} />
    </Pressable>
  );
});

export default ArtifactCard;

/** ItemSeparatorComponent gets no custom props, so it reads the theme itself. */
export function ArtifactSeparator() {
  const theme = useTheme();
  return <View style={makeStyles(theme).separator} />;
}

const styleCache = new WeakMap();
function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) { s = build(theme); styleCache.set(theme, s); }
  return s;
}

function build(theme) {
  const c = theme.colors;
  const ty = theme.typography;
  return StyleSheet.create({
    card: {
      height: ROW_H,
      flexDirection: 'row', alignItems: 'center', gap: 14,
      paddingLeft: 16, paddingRight: 6,
    },
    cardPressed: { backgroundColor: c.bgElevated },
    cardSelected: { backgroundColor: c.accentMuted || c.bgElevated },
    iconWrap: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, gap: 2 },
    type: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
    title: { fontSize: ty.sizeMd, fontWeight: ty.weightMedium, color: c.textPrimary },
    date: { fontSize: ty.sizeXs, color: c.textGhost },
    trailing: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
    check: {
      width: 22, height: 22, borderRadius: 11, borderWidth: 1.5,
      borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center',
    },
    checkOn: { backgroundColor: c.accent, borderColor: c.accent },
    // 16 padding + 44 icon + 14 gap: the rule starts under the title.
    separator: { height: SEP_H, marginLeft: 74, backgroundColor: c.border },
  });
}
