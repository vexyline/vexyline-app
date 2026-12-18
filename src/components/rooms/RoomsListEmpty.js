import React, { memo, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { useSelector } from 'react-redux';
import Skeleton from '../ui/Skeleton';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';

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
      <View style={[s.emptyIcon, { borderColor: theme.colors.borderStrong }]}>
        <Feather name="message-square" size={26} color={theme.colors.textGhost} />
      </View>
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
    </View>
  );
}

export default memo(RoomsListEmpty);
