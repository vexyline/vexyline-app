import React, { memo } from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {
  useSelectionActive, useSelectionCount,
} from '../../features/room/selectionStore';
import { useRoomCall, peopleIn } from '../../services/calls/callStore';
import { t as tx } from '../../i18n';

/**
 * Two bars in one slot, swapped by selection state.
 *
 * Subscribing to the selection store HERE rather than in RoomScreen is the
 * whole point: the count changes on every tap, and re-rendering the screen for
 * it rebuilt every callback on it.
 *
 * The height is fixed in `s.topBar`. An intrinsically sized bar measures after
 * the title text resolves, which is the visible jump on entering a room.
 */
function RoomTopBar({
  s, theme, t, title, assistant, isAssistantRoom, langLine, roomAvatar = null,
  onLeave, onOpenInfo, onOpenActions, onClearSelection, onDeleteSelection, onCopySelection,
  roomId = null, onCall = null, callHidden = false,
}) {
  const active = useSelectionActive();
  const count = useSelectionCount();
  // A call going on here (round 45 V1): the phone turns green.
  const call = useRoomCall(roomId);
  const live = !callHidden && (peopleIn(call).length > 0 || !!call?.ring || !!call?.ringing?.length);

  if (active) {
    return (
      <View style={s.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.cancel', 'Cancel')} style={s.pillBtn} onPress={onClearSelection} hitSlop={8}>
          <Feather name="x" size={18} color={theme.colors.textSecondary} />
        </Pressable>
        <Text style={s.selectionCount}>
          {t('room.selection.count', '{{count}} selected', { count })}
        </Text>
      <View style={s.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.copy', 'Copy')} style={s.pillBtn} onPress={onCopySelection} hitSlop={8} disabled={!count}>
            <Feather name="copy" size={18} color={theme.colors.textSecondary} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.delete', 'Delete')} style={s.pillBtn} onPress={onDeleteSelection} hitSlop={8} disabled={!count}>
            <Feather name="trash-2" size={18} color={theme.colors.danger} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={s.topBar}>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.back', 'Back')} style={s.pillBtn} onPress={onLeave} hitSlop={8}>
        <Feather name="chevron-left" size={18} color={theme.colors.textSecondary} />
      </Pressable>

      {/* Round 172: a wide title — on the desktop a press that moves drags the window (WindowFrame). */}
      <Pressable style={s.titleChip} onPress={onOpenInfo} dataSet={{ windowDrag: '' }}>
        {/* The ROOM's own icon when you set one (it only ever showed the
            assistant's, so changing the room icon changed nothing here). */}
        {!!(roomAvatar?.icon || roomAvatar?.color || (isAssistantRoom && assistant)) && (
          <View style={[s.titleAvatar, {
            backgroundColor: roomAvatar?.color || assistant?.avatarColor || theme.colors.llm,
          }]}>
            <Feather name={roomAvatar?.icon || assistant?.avatarIcon || 'zap'} size={12} color="#fff" />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.titleText} numberOfLines={1}>{title}</Text>
          {/* Which translation is in effect, so it is never a guess. */}
          {!!langLine && <Text style={s.titleSub} numberOfLines={1}>{langLine}</Text>}
        </View>
      </Pressable>

      {!!onCall && (
        <Pressable style={[s.pillBtn, live && { backgroundColor: `${theme.colors.accent}22` }]} hitSlop={8} onPress={onCall}
          accessibilityLabel={live ? t('room.call.open', 'Open the call') : t('room.call.start', 'Start a call')}>
          <Feather name={live ? 'phone-call' : 'phone'} size={17} color={live ? theme.colors.accent : theme.colors.textSecondary} />
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.more', 'More')} style={s.pillBtn} hitSlop={8} onPress={onOpenActions}>
        <Feather name="more-vertical" size={18} color={theme.colors.textSecondary} />
      </Pressable>
    </View>
  );
}

export default memo(RoomTopBar);
