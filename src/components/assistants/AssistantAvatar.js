import FastImage from '../ui/FastImage';
import React, { memo, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

// round: a circle (spirits — set apart from the room's own assistants).
function AssistantAvatar({ icon = 'zap', color = '#7B6EF6', uri: given, size = 40, onPress, round = false }) {
  const radius = round ? size / 2 : Math.round(size * 0.3);
  // A picture that cannot be read (its file gone, not downloaded yet): its icon
  // on its colour instead of an empty square (round 46 S1).
  const [broken, setBroken] = useState(null);
  const uri = given && given !== broken ? given : null;
  const body = (
    <View
      style={{
        // No colour under a photo: its anti-aliased rim showed as a thin
        // coloured edge around the picture.
        width: size, height: size, borderRadius: radius, backgroundColor: uri ? 'transparent' : color,
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
      }}
    >
      {uri
        ? <FastImage source={{ uri }} style={StyleSheet.absoluteFill} onError={() => setBroken(uri)} />
        : <Feather name={icon} size={Math.round(size * 0.42)} color="#fff" />}
    </View>
  );
  return onPress
    ? <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button">{body}</Pressable>
    : body;
}

export default memo(AssistantAvatar);
