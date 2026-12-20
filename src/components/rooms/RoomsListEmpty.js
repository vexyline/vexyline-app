import React, { memo, useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Skeleton from '../ui/Skeleton';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { currentLocale } from '../../i18n';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import HelloCycle from './HelloCycle';
import { useRoomListActions } from '../../features/rooms/useRoomListActions';

// When the app started (or a host was first seen): the only time an empty list may be "loading".
let since = Date.now();
const WAIT = 9000;

function RoomsListEmpty({ hasQuery, isGuest, filtered = false, height = null }) {
  const { s, theme } = useRoomsStyles();
  const t = useT();
  // Just signed in (round 78): the host's rooms are on their way — rows that load, not "No rooms
  // yet". Round 82: only in the first seconds after start, and never for one person's / assistant's /
  // server's list — tapping one with no rooms showed rows loading for 9 s, then zero, every time.
  const hosts = useSelector(st => (st.instances?.list || []).length);
  const lang = useSelector(st => st.ui?.appLanguage || null) || currentLocale();
  // Round 140: a first, empty list offers the one thing that works at once — saying hi to Vexy.
  const vexy = useSelector(st => (st.contacts?.contacts || []).find(x => x.id === 'assistant_brand') || null);
  const navigation = useNavigation();
  const { createRoomWith } = useRoomListActions({ navigation });
  const focused = useIsFocused();
  const left = () => WAIT - (Date.now() - since);
  const [waiting, setWaiting] = useState(!hasQuery && !filtered && hosts > 0 && left() > 0);
  useEffect(() => {
    if (!hosts || hasQuery || filtered || left() <= 0) { setWaiting(false); return undefined; }
    setWaiting(true);
    const id = setTimeout(() => setWaiting(false), left());
    return () => clearTimeout(id);
  }, [hosts, hasQuery, filtered]);
  if (waiting) return <View style={{ paddingTop: 8 }}><Skeleton.Rows rows={7} rowH={68} avatar={46} /></View>;

  return (
    <View style={[s.empty, height ? { height, paddingTop: 0, paddingBottom: 0 } : null]}>
      {hasQuery || filtered ? (
        <View style={[s.emptyIcon, { borderColor: theme.colors.borderStrong }]}>
          <Feather name="message-square" size={26} color={theme.colors.textGhost} />
        </View>
      ) : (
        // Round 139: a first, empty list greets you in the languages Vexyline speaks.
        <HelloCycle lang={lang} paused={!focused} style={{ fontSize: 34, fontWeight: '800', letterSpacing: -0.5, color: theme.colors.accent, marginBottom: 6, textAlign: 'center' }} />
      )}
      <Text style={s.emptyTitle}>
        {hasQuery
          ? t('rooms.noResults', 'Nothing found')
          : t('rooms.empty.title', 'No rooms yet')}
      </Text>
      {!hasQuery && (
        <Text style={s.emptySub}>
          {isGuest && !hosts
            ? t('rooms.emptyGuest', 'Start one — everything stays on this device.')
            : t('rooms.emptyAuth', 'Start a room to see it here.')}
        </Text>
      )}
      {!hasQuery && !filtered && !!vexy && (
        <Pressable onPress={() => createRoomWith(vexy)} accessibilityRole="button"
          style={({ pressed }) => ({ marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, minHeight: 44, borderRadius: 22, backgroundColor: theme.colors.accent, opacity: pressed ? 0.85 : 1 })}>
          <Feather name="zap" size={16} color={theme.colors.bgBase} />
          <Text style={{ color: theme.colors.bgBase, fontWeight: '700', fontSize: 15 }}>{t('rooms.sayHiTo', 'Say hi to {{name}}', { name: vexy.name || 'Vexy' })}</Text>
        </Pressable>
      )}
    </View>
  );
}

export default memo(RoomsListEmpty);
