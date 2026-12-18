/**
 * Transport controls, no layout opinion. The parent decides whether this sits
 * in a docked bar, a mini bar, or a full-screen overlay.
 *
 * Seeking goes through `seekRequested` first so the bar shows the target
 * immediately and stale position ticks from the service get dropped for a
 * short window (see playerSlice).
 */
import { t as tx } from '../../i18n';
import React, { useCallback } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';
import audioService from '../../services/audioService';
import { seekRequested } from '../../store/slices/playerSlice';
import { useTheme } from '../../theme';
import SeekBar from './SeekBar';
import {
  usePlayerStatus, useIsPlaying, usePosition, useDuration, fmtTime,
} from '../../features/audio/usePlayerState';

export function usePlayerActions() {
  const dispatch = useDispatch();
  const toggle = useCallback(() => audioService.toggle(), []);
  const seek = useCallback((ms) => {
    dispatch(seekRequested(ms));
    audioService.seek(ms);
  }, [dispatch]);
  const skip = useCallback((by) => audioService.skip?.(by), []);
  return { toggle, seek, skip };
}

/** Round play/pause button. `size` drives the whole thing. */
export function PlayButton({ accent, size = 42, onPress }) {
  const theme = useTheme();
  const status = usePlayerStatus();
  const playing = useIsPlaying();
  const { toggle } = usePlayerActions();

  return (
    <Pressable
      onPress={onPress || toggle}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={playing ? tx('room.ui.playerChrome.pause', 'Pause') : tx('room.ui.playerChrome.play', 'Play')}
      style={({ pressed }) => [
        styles.play,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: accent },
        pressed && { opacity: 0.85 },
      ]}
    >
      {status === 'loading'
        ? <ActivityIndicator size="small" color={theme.colors.bgBase} />
        : <Feather
            name={playing ? 'pause' : 'play'}
            size={Math.round(size * 0.44)}
            color={theme.colors.bgBase}
          />}
    </Pressable>
  );
}

/** Seek bar plus elapsed/total. `tall` gives it a knob and a bigger hit area. */
export function Scrubber({ accent, tall, showTimes = true }) {
  const theme = useTheme();
  const position = usePosition();
  const duration = useDuration();
  const { seek } = usePlayerActions();
  // While the audio is still being generated: how much is ready.
  const buffered = useSelector(st => (st.player.streaming ? st.player.bufferedMillis : null));

  return (
    <View>
      <SeekBar
        position={position}
        duration={duration}
        onSeek={seek}
        color={accent}
        trackColor={theme.colors.border}
        tall={tall}
        buffered={buffered}
      />
      {showTimes && (
        <View style={styles.times}>
          <Text style={[styles.time, { color: theme.colors.textGhost }]}>{fmtTime(position)}</Text>
          <Text style={[styles.time, { color: theme.colors.textGhost }]}>
            {buffered != null
              // Still being generated: the total is an estimate.
              ? tx('room.ui.playerChrome.v0Generating', '~{{v0}} · generating', { v0: fmtTime(duration) })
              : fmtTime(duration)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  play: { alignItems: 'center', justifyContent: 'center' },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -2 },
  time: { fontSize: 11, fontVariant: ['tabular-nums'] },
});
