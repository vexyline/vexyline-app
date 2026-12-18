/**
 * MessageHitCard — a message search result, shaped exactly like a RoomCard:
 * same height, same avatar slot, same two-line text block. Mixing a
 * differently-proportioned row into the results list is what made message
 * hits feel like a separate, bolted-on feature.
 *
 * Title line is the room, body line is the matched text with the query
 * highlighted — inverted from a RoomCard only in what fills each slot.
 */
import React, { memo, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { ROOM_CARD_H } from '../../features/rooms/constants';

/** Split into [before, match, after] without a regex — the query is user input. */
function split(text, q) {
  if (!q) return [text, '', ''];
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return [text, '', ''];
  // Show a little context before a deep match instead of starting at char 0.
  const from = i > 24 ? i - 20 : 0;
  const head = (from ? '…' : '') + text.slice(from, i);
  return [head, text.slice(i, i + q.length), text.slice(i + q.length)];
}

const MessageHitCard = memo(function MessageHitCard({ hit, query, onPress }) {
  const theme = useTheme();
  const c = theme.colors;
  const [before, match, after] = useMemo(
    () => split(hit.text || '', query),
    [hit.text, query]
  );

  return (
    <Pressable
      onPress={() => onPress?.(hit)}
      style={({ pressed }) => [s.card, pressed && { backgroundColor: c.bgElevated }]}
    >
      <View style={[s.icon, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        <Feather name="message-square" size={14} color={c.textSecondary} />
      </View>

      <View style={s.text}>
        <Text style={[s.title, { color: c.textPrimary }]} numberOfLines={1}>
          {hit.roomTitle}
        </Text>
        <Text style={[s.body, { color: c.textSecondary }]} numberOfLines={1}>
          {before}
          <Text style={{ color: c.accent, fontWeight: '700' }}>{match}</Text>
          {after}
        </Text>
      </View>

      <Feather name="chevron-right" size={16} color={c.textGhost} />
    </Pressable>
  );
});

const s = StyleSheet.create({
  // ROOM_CARD_H, not a hand-picked number: getItemLayout in the results list
  // assumes both row kinds are the same height.
  card: {
    height: ROOM_CARD_H,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 14,
  },
  icon: {
    width: 42, height: 42, borderRadius: 21, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  text: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600' },
  body: { fontSize: 13, marginTop: 2 },
});

export default MessageHitCard;
