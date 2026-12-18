/**
 * A small round avatar for lists (round 45 M2): the picture when there is one,
 * else an icon (assistants) or the first letter, on the colour. One look for
 * room info, server people, participants.
 */
import React, { memo } from 'react';
import { View, Text } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import FastImage from './FastImage';
import { colorOfId } from '../../utils/idColor';

function MiniAvatar({ uri = null, icon = null, color = null, name = '', id = '', size = 34 }) {
  const bg = color || colorOfId(id || name || '?');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: uri ? 'transparent' : bg }}>
      {uri ? <FastImage source={{ uri }} style={{ width: size, height: size }} resizeMode="cover" />
        : icon ? <Feather name={icon} size={Math.round(size * 0.42)} color="#fff" />
          : <Text style={{ color: '#fff', fontWeight: '800', fontSize: Math.round(size * 0.4) }}>{String(name || '?').slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
}

export default memo(MiniAvatar);
