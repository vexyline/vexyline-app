import FastImage from '../ui/FastImage';
import { useRoomUnread } from '../../features/rooms/useRoomUnread';
import { formatTime, formatDayMonth } from '../../utils/format';
import React, { memo, useCallback, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import { useT } from '../../i18n/useT';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import { useRoomSelected } from '../../features/rooms/roomSelectionStore';
import { useRoomPreview } from '../../features/rooms/useRoomPreview';
import { avatarPalette } from '../../features/rooms/avatarPalette';
import { MEDIA_ICON } from '../../features/rooms/previewKind';

export { ROOM_CARD_H } from '../../features/rooms/constants';

function timeLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? formatTime(d)
    : formatDayMonth(d, true);
}

const oneLine = text => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '');

/**
 * Avatar honours the fields AvatarPicker writes (uri → icon → initial).
 *
 * The preview comes from messageStore through its own subscription, so a new
 * message re-renders this one card and never changes the list's data.
 */
function RoomCard({ room, onPress, onLongPress }) {
  const { s, theme } = useRoomsStyles();
  const t = useT();
  const selected = useRoomSelected(room.id);
  const last = useRoomPreview(room.id);
  const unread = useRoomUnread(room.id);

  const press = useCallback(() => onPress(room), [onPress, room]);
  const longPress = useCallback(() => onLongPress(room), [onLongPress, room]);

  const style = useCallback(({ pressed }) => [
    s.card,
    pressed && s.cardPressed,
    selected && s.cardSelected,
  ], [s, selected]);

  const { bg, glyph } = useMemo(
    () => avatarPalette(room.avatarColor, theme, {
      bg: theme.colors.accentMuted, glyph: theme.colors.accent, border: null,
    }),
    [room.avatarColor, theme]
  );

  const title = room.title || room.code || t('rooms.untitled', 'Room');
  // Only on this device (round 78): a host is linked but this room is not kept there.
  const anyHost = useSelector(st => (st.instances?.list || []).length > 0);
  const unsynced = anyHost && !room.sync && !room.serverId;
  // A voice message, photos or an entry say so (round 58), with their icon.
  const media = last?.media || null;
  const mediaLabel = media === 'voice' ? t('rooms.preview.voice', 'Voice message')
    : media === 'audio' ? t('rooms.preview.audio', 'Audio')
    : media === 'video' ? (last.mediaCount > 1 ? t('rooms.preview.videos', '{{n}} videos', { n: last.mediaCount }) : t('rooms.preview.video', 'Video'))
    : media === 'image' ? (last.mediaCount > 1 ? t('rooms.preview.photos', '{{n}} photos', { n: last.mediaCount }) : t('rooms.preview.photo', 'Photo'))
    : media === 'doc' ? t('rooms.preview.doc', 'Document')
    : media === 'file' ? t('rooms.preview.file', 'File') : '';
  const preview = last === undefined
    ? ''   // not known yet: blank for a moment rather than a wrong fallback
    : oneLine(last?.originalText)
      || mediaLabel
      || (room.isAssistantRoom
        ? t('rooms.tapToChat', 'Tap to start chatting')
        : t('rooms.noMessages', 'No messages yet'));

  return (
    <Pressable
      style={style}
      onPress={press}
      onLongPress={longPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={preview ? `${title}. ${preview}` : title}
    >
      <View style={[s.cardAvatar, { backgroundColor: room.avatarUri ? 'transparent' : bg }]}>
        {room.avatarUri ? (
          <FastImage
            source={{ uri: room.avatarUri }}
            style={[StyleSheet.absoluteFill, st.round]}
            resizeMode="cover"
          />
        ) : room.avatarIcon ? (
          <Feather name={room.avatarIcon} size={22} color={glyph} />
        ) : (
          <Text style={[s.cardAvatarText, { color: glyph }]}>
            {(room.title || '#')[0].toUpperCase()}
          </Text>
        )}
      </View>

      <View style={s.cardBody}>
        <View style={s.cardRow}>
          {/* The row takes the room the time leaves (round 82): with only `flexShrink` it was squeezed to
              nothing — every room's title disappeared. The title itself only shrinks, so the
              not-synced mark stays right after it. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flex: 1, minWidth: 0, marginRight: 8 }}>
            <Text style={[s.cardTitle, { flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
            {unsynced && <Feather name="cloud-off" size={12} color={theme.colors.textGhost} accessibilityLabel={t('rooms.notSynced', 'Only on this device')} />}
            {/* Round 97: an encrypted room — the same small mark, a lock. */}
            {!!room.e2e && <Feather name="lock" size={12} color={theme.colors.textGhost} accessibilityLabel={t('rooms.encrypted', 'End-to-end encrypted')} />}
          </View>
          <Text style={[s.cardTime, unread > 0 && { color: theme.colors.accent, fontWeight: '700' }]}>{timeLabel(last?.createdAt || room.updatedAt)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {!!media && <Feather name={MEDIA_ICON[media]} size={13} color={theme.colors.textGhost} style={{ marginRight: -4 }} />}
          <Text style={[s.cardPreview, { flex: 1 }]} numberOfLines={1}>{preview}</Text>
          {/* Unread (round 56): people's and assistants' messages since I last looked. */}
          {unread > 0 && (
            <View style={[st.badge, { backgroundColor: theme.colors.accent }]} accessibilityLabel={t('rooms.unread', '{{n}} unread', { n: unread })}>
              <Text style={[st.badgeTxt, { color: theme.colors.bgBase }]}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  round: { borderRadius: 999 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeTxt: { fontSize: 11.5, fontWeight: '800', includeFontPadding: false },
});

/**
 * Only the fields the card paints from `room`. The preview, selection, theme
 * and language all reach the card through its own hooks.
 */
function areEqual(a, b) {
  const r1 = a.room, r2 = b.room;
  return (
    r1 === r2 || (
      r1.id === r2.id &&
      r1.title === r2.title &&
      r1.code === r2.code &&
      r1.updatedAt === r2.updatedAt &&
      r1.avatarUri === r2.avatarUri &&
      r1.avatarIcon === r2.avatarIcon &&
      r1.avatarColor === r2.avatarColor &&
      r1.isAssistantRoom === r2.isAssistantRoom &&
      r1.sync === r2.sync &&
      !!r1.e2e === !!r2.e2e
    )
  ) &&
    a.onPress === b.onPress &&
    a.onLongPress === b.onLongPress;
}

export default memo(RoomCard, areEqual);
