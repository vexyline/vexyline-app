import FastImage from '../ui/FastImage';
import React, { memo, useCallback, useMemo, useSyncExternalStore } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import { avatarPalette } from '../../features/rooms/avatarPalette';

/** A tiny store of the selected id: a tap re-renders TWO bubbles, at once. */
export function createSelectedStore(initial) {
  let id = initial;
  const subs = new Set();
  return {
    get: () => id,
    set: (next) => { if (next === id) return; id = next; subs.forEach(f => f()); },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
  };
}

const NONE = createSelectedStore(null);

function EntityBubble({ entity, selectedStore = NONE, onPress, onLongPress, checked = null }) {
  const { s, theme } = useRoomsStyles();
  const ringSel = useSyncExternalStore(selectedStore.subscribe, () => selectedStore.get() === entity.id);
  // Selection mode passes `checked` (true / false); otherwise the ring follows the picked entity.
  const selected = checked == null ? ringSel : checked;
  const isAssistant = entity.type === 'assistant';
  const isServer = entity.type === 'server';
  // A person (contact, member): the first letter when there is no picture —
  // never the generic person icon (round 43 U3).
  const isPerson = !isAssistant && !isServer && entity.type !== 'space' && entity.type !== 'srvassistant';
  const icon = isPerson && entity.avatarIcon === 'user' ? null : entity.avatarIcon;

  const press = useCallback(() => onPress(entity), [onPress, entity]);
  const longPress = useCallback(() => onLongPress?.(entity), [onLongPress, entity]);

  const { bg, glyph, border } = useMemo(() => {
    const c = theme.colors;
    return avatarPalette(entity.avatarColor, theme, isAssistant
      ? { bg: c.bgElevated, glyph: c.llm, border: c.llm }
      : { bg: c.bgElevated, glyph: c.textSecondary, border: c.border });
  }, [entity.avatarColor, isAssistant, theme]);

  return (
    <Pressable
      style={s.bubbleWrap}
      onPress={press}
      onLongPress={onLongPress ? longPress : undefined}
      delayLongPress={420}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={entity.name}
    >
      {/* The check badge sits OUTSIDE the clipped avatar (it was cut by the
          circle) — no dark stroke (round 33 E2). */}
      <View style={st.avatarBox}>
      <View style={[
        s.bubbleAvatar,
        // ONE border width always, only its colour changes: switching the
        // WIDTH on a rounded, clipped view made Android drop the icon until
        // the next relayout (it "disappeared" after deselecting).
        { backgroundColor: entity.avatarUri ? 'transparent' : bg, borderWidth: 2, borderColor: selected ? theme.colors.accent : (entity.avatarUri ? 'transparent' : (border || 'transparent')) },
      ]}>
        {entity.avatarUri ? (
          // Rounded image instead of overflow:hidden, which would clip the online dot.
          <FastImage
            source={{ uri: entity.avatarUri }}
            style={[StyleSheet.absoluteFill, st.round]}
            resizeMode="cover"
          />
        ) : icon ? (
          // Icon before type: whatever was picked in AvatarPicker wins.
          <Feather name={icon} size={20} color={glyph} />
        ) : isServer ? (
          <Text style={s.bubbleGlyph}>{entity.icon || '🌐'}</Text>
        ) : isAssistant ? (
          <Feather name="zap" size={20} color={glyph} />
        ) : (
          <Text style={[s.bubbleInit, { color: glyph }]}>
            {(entity.name || '?')[0].toUpperCase()}
          </Text>
        )}

      </View>
        {!isAssistant && !isServer && entity.online && (
          <View style={[s.bubbleDot, {
            backgroundColor: theme.colors.accent,
            borderColor: theme.colors.bgBase,
          }]} />
        )}
        {checked === true && (
          <View style={[st.check, { backgroundColor: theme.colors.accent }]}>
            <Feather name="check" size={11} color={theme.colors.bgBase} />
          </View>
        )}
      </View>

      <Text style={[s.bubbleName, selected && s.bubbleNameSel]} numberOfLines={1}>
        {entity.name}
      </Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  round: { borderRadius: 999 },
  avatarBox: { width: 44, height: 44 },
  check: { position: 'absolute', right: -4, bottom: -4, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});

export default memo(EntityBubble);
