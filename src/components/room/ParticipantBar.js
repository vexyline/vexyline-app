import { t as tx } from '../../i18n';
import Feather from '@expo/vector-icons/Feather';
import React, { useRef, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated, Pressable } from 'react-native';
import { Image } from '../../ui/LiveImage';
import MiniAvatar from '../ui/MiniAvatar';
import { peopleIn, useRoomSpeaking } from '../../services/calls/callStore';
import { useAccountPic } from '../../features/people/accountPic';

import { useReduceMotion } from '../../ui/motion';
/** A face in the call pill: their picture (round 46 K4), else colour + letter. */
function PillFace({ instanceId, p, size }) {
  const uri = useAccountPic(instanceId, p.account, p.avatar);
  return <MiniAvatar uri={uri} id={p.account} name={p.name} size={size} />;
}

/**
 * Who is in the room's CALL (round 45 V1), first in the bar: their faces
 * stacked on a green pill; tap → the call. An assistant ringing shows too.
 */
function CallPill({ call, theme, onPress, instanceId, roomId = null }) {
  const speakingSet = useRoomSpeaking(roomId);
  const people = peopleIn(call).map(p => (speakingSet.has(`${p.account}:${p.device}`) ? { ...p, speaking: true } : p));
  const ringing = (!!call?.ring || !!call?.ringing?.length) && !people.length;
  const live = theme.colors.accent;
  // The same box as a participant's circle (48 with its ring) and the label on the names' line (round 47 K9).
  return (
    // width 'auto' (round 77): `undefined` kept the cell's fixed 54 on the web — the pill ran under the
    // next person's circle. A small gap after it, on every platform.
    <Pressable onPress={onPress} style={({ pressed }) => [s(theme).avatarWrap, { width: 'auto', minWidth: 54, marginRight: 6, paddingHorizontal: 2, opacity: pressed ? 0.75 : 1 }]}
      accessibilityLabel={tx('room.participants.callOpen', 'Open the call')}>
      <View style={{ height: 48, minWidth: 48, borderRadius: 24, borderWidth: 2, borderColor: live, backgroundColor: `${live}1F`, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, gap: 2 }}>
        <Feather name={ringing ? 'phone-incoming' : 'phone-call'} size={15} color={live} />
        {people.slice(0, 3).map((p, i) => (
          <View key={`${p.account}:${p.device}`} style={{ marginLeft: i ? -8 : 4, borderRadius: 15, borderWidth: p.speaking ? 2 : 1.5, borderColor: p.speaking ? live : theme.colors.bgBase }}>
            <PillFace instanceId={instanceId} p={p} size={26} />
          </View>
        ))}
      </View>
      <Text style={[s(theme).name, { color: live, fontWeight: '600' }]} numberOfLines={1}>
        {ringing ? tx('room.participants.ringing', 'Ringing') : tx('room.participants.inCall', 'In call · {{n}}', { n: people.length })}
      </Text>
    </Pressable>
  );
}

function ParticipantAvatar({ participant, isCurrentUser, theme, onPress }) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseRef = useRef(null);
  const calm = useReduceMotion();

  useEffect(() => {
    if (participant.speaking && calm) { pulseRef.current?.stop(); pulseAnim.setValue(1.08); return; }
    if (participant.speaking) {
      pulseRef.current = Animated.loop(   // Endless loops are not "interactions" (they'd stall InteractionManager)
      
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 600, isInteraction: false, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, isInteraction: false, useNativeDriver: true }),
        ])
      );
      pulseRef.current.start();
    } else {
      pulseRef.current?.stop();
      Animated.timing(pulseAnim, { toValue: 1, duration: 200, isInteraction: false, useNativeDriver: true }).start();
    }
  }, [participant.speaking, calm]);  // eslint-disable-line react-hooks/exhaustive-deps

  const initials = (participant.displayName || '?')
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const bgColor = participant.avatarColor || (participant.isAssistant ? theme.colors.llm : theme.colors.bgElevated);
  const hasPicture = !!participant.avatarUri && /^(file|https?|data|content|blob):/.test(participant.avatarUri);

  return (
    <Pressable
      style={s(theme).avatarWrap}
      onPress={onPress ? () => onPress(participant) : undefined}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={participant.displayName}
    >
      <Animated.View
        style={[
          s(theme).ringWrap,
          participant.speaking && {
            borderColor: theme.colors.accent,
            borderWidth: 2,
          },
          { transform: [{ scale: pulseAnim }] },
        ]}
      >
        {/* Round 80: no colour behind a picture — it showed as a thin coloured halo around it. */}
        <View style={[s(theme).avatar, { backgroundColor: hasPicture ? 'transparent' : bgColor }]}>
          {/* Their picture when they have one (round 43 U2); else initials on their colour. */}
          {hasPicture
            ? <Image source={{ uri: participant.avatarUri }} style={StyleSheet.absoluteFill} />
            : participant.isAssistant && participant.avatarIcon
              ? <Feather name={participant.avatarIcon} size={18} color="#fff" />
              : <Text style={s(theme).initials}>{initials}</Text>}
          {isCurrentUser && (
            <View style={[s(theme).youDot, { backgroundColor: theme.colors.accent }]} />
          )}
        </View>
      </Animated.View>

      <Text style={s(theme).name} numberOfLines={1}>
        {isCurrentUser ? tx('room.ui.participantBar.you', 'You') : participant.displayName?.split(' ')[0] || tx('room.ui.participantBar.user', 'User')}
      </Text>

      {!!participant.targetLang && (
        <Text style={s(theme).lang}>{participant.targetLang.toUpperCase()}</Text>
      )}
    </Pressable>
  );
}

function s(theme) {
  return StyleSheet.create({
    avatarWrap: {
      alignItems: 'center',
      gap: 4,
      width: 54,
    },
    ringWrap: {
      borderRadius: 24,
      borderWidth: 2,
      borderColor: 'transparent',
      padding: 1,
    },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    initials: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.textPrimary,
    },
    youDot: {
      position: 'absolute',
      bottom: 1,
      right: 1,
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 1.5,
      borderColor: theme.colors.bgBase,
    },
    name: {
      fontSize: theme.typography.sizeXs,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    handle: { alignSelf: 'center', paddingVertical: 2 },
    collapsed: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth,
    },
    lang: {
      fontSize: theme.typography.size2xs || 9,
      color: theme.colors.textGhost,
      fontFamily: theme.typography.fontFamilyMono,
    },
  });
}

/**
 * Who is in the room. It COLLAPSES with the conversation's scroll, driven by
 * the same hook as the entity bar on Conversations (useCollapsibleBar via
 * features/room/useCollapsibleParticipants) — the parent animates it; this
 * component just draws the row.
 *
 * Tapping a participant opens what there is for them: an assistant's
 * profile; nothing for a person yet.
 */
export const FOLD = 6;       // first shown; each "+N" tap shows this many more
export default function ParticipantBar({ participants, theme, currentUserId, onOpenParticipant, call = null, onOpenCall = null, instanceId = null, roomId = null }) {
  const styles = barStyles(theme);
  const [shown, setShown] = useState(FOLD);
  useEffect(() => setShown(FOLD), [roomId]);
  const hasCall = !!call && (peopleIn(call).length > 0 || !!call.ring || !!call.ringing?.length);

  if ((!participants || participants.length === 0) && !hasCall) return null;

  const sorted = [...(participants || [])].sort((a, b) => {
    if (a.userId === currentUserId) return -1;
    if (b.userId === currentUserId) return 1;
    return 0;
  });

  // Like the entity bar (round 66): a few first, then a "+N" circle that shows FOLD more each tap.
  const visible = sorted.slice(0, shown);
  const overflow = sorted.length - visible.length;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {hasCall && <CallPill call={call} theme={theme} onPress={onOpenCall} instanceId={instanceId} roomId={roomId} />}
        {visible.map((p) => (
          <ParticipantAvatar
            key={p.userId}
            participant={p}
            isCurrentUser={p.userId === currentUserId}
            theme={theme}
            onPress={onOpenParticipant}
          />
        ))}
        {overflow > 0 && (
          <Pressable style={styles.avatarWrap} onPress={() => setShown(n => n + FOLD)} accessibilityRole="button"
            accessibilityLabel={tx('rooms.showMore', 'Show {{n}} more', { n: overflow })}>
            <View style={[styles.overflowCircle, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
              <Text style={[styles.overflowText, { color: theme.colors.textSecondary }]}>+{overflow}</Text>
            </View>
            <Text style={[styles.overflowLabel, { color: theme.colors.textGhost }]}> </Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function barStyles(theme) {
  return StyleSheet.create({
    container: {
      borderBottomWidth: 0.5,
      borderBottomColor: theme.colors.border,
      paddingVertical: 8,
    },
    // The entity bar's spacing (round 66): 54-wide cells, no gap, 10 at the sides.
    scroll: {
      paddingHorizontal: 10,
      gap: 0,
    },
    avatarWrap: {
      alignItems: 'center',
      gap: 4,
      width: 54,
    },
    overflowCircle: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    overflowText: {
      fontSize: 13,
      fontWeight: '800',
    },
    overflowLabel: {
      fontSize: theme.typography.sizeXs,
    },
  });
}
