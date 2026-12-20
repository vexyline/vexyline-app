import React, { memo, useEffect, useRef } from 'react';
import { View, Text, Pressable, ActivityIndicator, Animated, Easing } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../../i18n/useT';
import { stylesFor } from './styles';

import { useReduceMotion } from '../../../ui/motion';
import { t as tx } from '../../../i18n';
/** Sliding 35% sliver. Used until the engine reports real progress. */
const Indeterminate = memo(function Indeterminate({ color }) {
  const x = useRef(new Animated.Value(0)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (calm) { x.setValue(0.5); return undefined; }   // round 139: the sliver rests in the middle
    const loop = Animated.loop(   // Endless loops are not "interactions" (they'd stall InteractionManager)
      Animated.timing(x, {
      toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), isInteraction: false, useNativeDriver: true,
    }));
    loop.start();
    return () => loop.stop();
  }, [x, calm]);
  return (
    <Animated.View style={{
      position: 'absolute', left: 0, top: 0, bottom: 0, width: '35%',
      borderRadius: 2, backgroundColor: color,
      transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-40, 120] }) }],
    }} />
  );
});

function AudioRow({ audio, theme, onPlay, onCancel, isCurrent, isPlaying }) {
  const s = stylesFor(theme);
  const t = useT();
  if (!audio) return null;

  const busy = audio.status === 'pending' || audio.status === 'generating';

  if (busy) {
    const p = audio.progress || 0;
    // Part of it is ready: it can be played while the rest is generated.
    const playable = audio.segments > 0;
    return (
      <View style={s.audioWrap}>
        {playable ? (
          <Pressable onPress={onPlay} hitSlop={10} accessibilityRole="button"
            accessibilityLabel={t('room.audio.playPartial', 'Play what is ready')}>
            <Feather name={isCurrent && isPlaying ? 'pause' : 'play'} size={15} color={theme.colors.accent} />
          </Pressable>
        ) : (
          <ActivityIndicator size="small" color={theme.colors.accent} />
        )}
        <View style={[s.barTrack, { overflow: 'hidden' }]}>
          {p > 0 ? (
            <View style={[s.barFill, {
              width: `${Math.max(4, Math.round(p * 100))}%`,
              backgroundColor: theme.colors.accent,
            }]} />
          ) : (
            <Indeterminate color={theme.colors.accent} />
          )}
        </View>
        <Text style={s.audioLabel}>
          {playable
            ? t('room.audio.playableAt', '{{v0}}s ready · {{v1}}%', { v0: Math.round((audio.readyMillis || 0) / 1000), v1: Math.round(p * 100) })
            : p > 0
              ? `${Math.round(p * 100)}%`
              : t('room.audio.generating', 'Generating speech')}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.cancel', 'Cancel')} onPress={onCancel} hitSlop={8}>
          <Feather name="x" size={14} color={theme.colors.textGhost} />
        </Pressable>
      </View>
    );
  }

  if (audio.status === 'error') {
    return (
      <Pressable style={s.audioWrap} onPress={onPlay}>
        <Feather name="alert-circle" size={13} color={theme.colors.danger} />
        <Text style={[s.audioLabel, { color: theme.colors.danger }]}>
          {audio.error || t('room.audio.failed', 'Speech failed — tap to retry')}
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable style={s.audioWrap} onPress={onPlay}>
      <Feather name={isCurrent && isPlaying ? 'pause' : 'play'} size={13} color={theme.colors.accent} />
      <Text style={s.audioLabel}>
        {audio.durationMillis ? `${Math.round(audio.durationMillis / 1000)}s` : t('room.audio.audio', 'Audio')}
      </Text>
      {!!audio.skipped?.length && (
        <Text style={[s.audioLabel, { color: theme.colors.warning || '#E0A100' }]} numberOfLines={1}>
          {t('room.audio.skipped', 'no voice: {{v0}}', { v0: audio.skipped.map(x => x.lang).join(', ') })}
        </Text>
      )}
      <Feather name="headphones" size={12} color={theme.colors.textGhost} />
    </Pressable>
  );
}

export default memo(AudioRow);
