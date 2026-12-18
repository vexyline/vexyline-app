import WaveStrip from './WaveStrip';
import ReAnimated, { useSharedValue, withTiming, useAnimatedStyle, runOnJS, Easing as REasing } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

const PEEK = 110;   // the tucked transcript: about four lines
let lastInlineW = 0;   // the entry wave's width last time
/**
 * Docked player: sits directly under the screen header, claims the player
 * slot so the floating mini bar stays hidden while it's on screen.
 *
 * Height is animated with useNativeDriver on translateY + opacity only. The
 * old mini bar animated `bottom`, which is a layout prop — that's the slow,
 * janky appearance.
 */
import { t as tx } from '../../i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, Animated, StyleSheet, ActivityIndicator, Easing, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useDispatch, useSelector } from 'react-redux';
import { useTheme } from '../../theme';
import audioService from '../../services/audioService';
import { loadTrack, seekRequested, setExpanded } from '../../store/slices/playerSlice';
import { useClaimPlayerSlot } from './usePlayerSlot';
import { useActiveCue } from '../../features/audio/useActiveCue';
import SeekBar from './SeekBar';
import TranscriptFollow from './TranscriptFollow';
import { Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';

const fmt = (ms = 0) => {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/**
 * Start an audio entry. The SAME track for the store and the service: the
 * service echoes its track back (useAudioBridge), and a bare one there
 * replaced this one — the full player then had no transcript.
 */
export function playArtifactAudio(dispatch, artifact, cues) {
  const track = {
    id: artifact.id, uri: artifact.uri, title: artifact.title, artifactId: artifact.id, cues, context: { kind: 'notebook' },
    text: !cues?.length && typeof artifact.content === 'string' ? artifact.content.slice(0, 20000) : null,
  };
  dispatch(loadTrack(track));
  audioService.play(track);
}

/** Seek within an audio entry (starting it first if another track is loaded). */
export function seekArtifactAudio(dispatch, artifact, cues, ms, isCurrent) {
  if (!isCurrent) playArtifactAudio(dispatch, artifact, cues);
  dispatch(seekRequested(ms));
  audioService.seek(ms);
}

export default function InlineAudioPlayer({ artifact, accent, cues, showTranscript = true, bottomInset = 0 }) {
  const theme = useTheme();
  const dispatch = useDispatch();
  const s = styles(theme);
  const isFocused = useIsFocused();

  useClaimPlayerSlot(`artifact:${artifact.id}`, isFocused);

  const isCurrent = useSelector(st => st.player.track?.id === artifact.id);
  const status = useSelector(st => (st.player.track?.id === artifact.id ? st.player.status : 'idle'));
  const position = useSelector(st => (st.player.track?.id === artifact.id ? st.player.positionMillis : 0));
  const buffered = useSelector(st => (
    st.player.track?.id === artifact.id && st.player.streaming ? st.player.bufferedMillis : null));
  const duration = useSelector(st => (
    (st.player.track?.id === artifact.id ? st.player.durationMillis : 0) || artifact.durationMillis || 0
  ));

  const playing = status === 'playing';
  const activeIndex = useActiveCue(isCurrent ? cues : null);

  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 220,
      easing: Easing.bezier(0.16, 1, 0.3, 1),   // fast out, soft landing
      useNativeDriver: true,
    }).start();
  }, [enter]);

  const load = useCallback(() => playArtifactAudio(dispatch, artifact, cues), [dispatch, artifact, cues]);

  const toggle = useCallback(() => {
    if (!isCurrent) return load();
    audioService.toggle();
  }, [isCurrent, load]);

  const seek = useCallback((ms) => {
    if (!isCurrent) { load(); }
    dispatch(seekRequested(ms));
    audioService.seek(ms);
  }, [isCurrent, load, dispatch]);

  const [following, setFollowing] = useState(true);
  // The waveform follows the position, eased between the player's updates.
  const [waveW, setWaveW] = useState(lastInlineW);   // last width seen: drawn in the first frame
  const prog = useSharedValue(0);
  // Right after a seek, positions from before it still arrive: they must not
  // pull the wave back for a moment.
  const seekGuard = useRef(null);
  const dragging = useSharedValue(0);   // a finger on the wave: it follows the finger only
  useEffect(() => {
    if (dragging.value) return;
    const f = duration ? Math.min(1, position / duration) : 0;
    const g = seekGuard.current;
    if (g && Date.now() - g.at < 900 && Math.abs(f - g.f) > 0.02) return;
    seekGuard.current = null;
    prog.value = withTiming(f, { duration: 260, easing: REasing.linear });
  }, [position, duration, prog]);
  const seekFromWave = useCallback((ms) => {
    seekGuard.current = { at: Date.now(), f: duration ? ms / duration : 0 };
    seek(ms);
  }, [duration, seek]);
  // The transcript fills the screen down to its bottom edge — measured from
  // where it starts, minus the system / tab bar (it ran under the navigation bar).
  const { height: screenH } = useWindowDimensions();
  const [transcriptTop, setTranscriptTop] = useState(null);
  const transcriptRef = useRef(null);
  const measureTranscript = useCallback(() => {
    transcriptRef.current?.measureInWindow?.((_x, y) => { if (y > 0) setTranscriptTop(y); });
  }, []);
  // The transcript EXTENDS IN PLACE to the whole screen (round 33 M5 — not a
  // sheet): a full-height panel slides up from where the peek sits, by
  // transform only (the page under it is never re-laid out), and back down.
  const safe = useSafeAreaInsets();
  const [tOpen, setTOpen] = useState(false);
  const grow = useSharedValue(0);
  const openFull = useCallback(() => {
    measureTranscript();
    setTOpen(true);
    grow.value = 0;
    grow.value = withTiming(1, { duration: 230, easing: REasing.out(REasing.cubic) });
  }, [grow, measureTranscript]);
  const closeFull = useCallback(() => {
    grow.value = withTiming(0, { duration: 190, easing: REasing.in(REasing.cubic) }, (done) => { if (done) runOnJS(setTOpen)(false); });
  }, [grow]);
  const fullTop = safe.top;
  const fullH = screenH - safe.top - safe.bottom;
  const startShift = Math.max(0, (transcriptTop ?? fullTop + 200) - fullTop - 40);
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - grow.value) * startShift }],
    opacity: 0.35 + 0.65 * grow.value,
  }), [startShift]);
  const shadeStyle = useAnimatedStyle(() => ({ opacity: grow.value }));
  const closeGesture = useMemo(() => Gesture.Pan().activeOffsetY([-10, 10]).onEnd((e) => {
    if (e.translationY > 40 || e.velocityY > 500) runOnJS(closeFull)();
  }), [closeFull]);
  const handleGesture = useMemo(() => Gesture.Exclusive(
    Gesture.Pan().activeOffsetY([-8, 8]).onEnd((e) => { if (e.translationY > 12 || e.velocityY > 300) runOnJS(openFull)(); }),
    Gesture.Tap().onEnd(() => { runOnJS(openFull)(); }),
  ), [openFull]);

  return (
    <Animated.View
      style={[
        s.wrap,
        {
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
        },
      ]}
    >
      <View style={[s.card, { borderColor: `${accent}2E`, backgroundColor: `${accent}0B` }]}>
        {/* A real round play button, the title and the time, then the seek
            bar across the full width with ±15 s. */}
        <View style={s.row}>
          <Pressable
            onPress={toggle}
            hitSlop={8}
            style={({ pressed }) => [s.play, pressed && { opacity: 0.6 }]}
            accessibilityRole="button" accessibilityLabel={playing ? tx('room.ui.inlineAudioPlayer.pause', 'Pause') : tx('room.ui.inlineAudioPlayer.play', 'Play')}
          >
            {/* SOLID glyphs in the accent, no circle — like the docked player (round 35 P10). */}
            {status === 'loading'
              ? <ActivityIndicator size="small" color={accent} />
              : <Ionicons name={playing ? 'pause' : 'play'} size={30} color={accent} style={!playing && { marginLeft: 2 }} />}
          </Pressable>
          <View style={s.mid}>
            <Text style={s.title} numberOfLines={1}>{artifact.title || tx('room.ui.inlineAudioPlayer.recording', 'Recording')}</Text>
            <Text style={s.time}>{`${fmt(position)} / ${fmt(duration)}`}</Text>
          </View>
          <Pressable onPress={() => dispatch(setExpanded(true))} hitSlop={8} style={s.expand} accessibilityLabel={tx('room.ui.inlineAudioPlayer.fullPlayer', 'Full player')}>
            <Feather name="maximize-2" size={15} color={theme.colors.textGhost} />
          </Pressable>
        </View>
        {/* −15 · the waveform (it IS the seek bar: tap or drag) · +15, one row. */}
        <View style={s.waveRow}>
          <Pressable onPress={() => seek(Math.max(0, position - 15000))} hitSlop={8} style={s.skip} accessibilityLabel={tx('room.ui.inlineAudioPlayer.back15Seconds', 'Back 15 seconds')}>
            <Feather name="rotate-ccw" size={14} color={theme.colors.textSecondary} />
            <Text style={s.skipTxt}>15</Text>
          </Pressable>
          <View style={s.wave} onLayout={e => { const x = Math.round(e.nativeEvent.layout.width); lastInlineW = x; setWaveW(x); }}>
            {waveW > 0 && (
              <WaveStrip seed={artifact.id} width={waveW} height={40} progress={prog} playing={playing && isFocused}
                tint={accent} tintEnd={accent} base={`${theme.colors.textGhost}40`} maxBar={0.9} />
            )}
            <SeekBar
              bare
              progress={prog}
              dragging={dragging}
              position={position}
              duration={duration}
              onSeek={seekFromWave}
              buffered={buffered}
            />
          </View>
          <Pressable onPress={() => seek(Math.min(duration || position + 15000, position + 15000))} hitSlop={8} style={s.skip} accessibilityLabel={tx('room.ui.inlineAudioPlayer.forward15Seconds', 'Forward 15 seconds')}>
            <Text style={s.skipTxt}>15</Text>
            <Feather name="rotate-cw" size={14} color={theme.colors.textSecondary} />
          </Pressable>
        </View>

        {/* The transcript, inside the card: a few lines by default (the page
            below stays readable); drag the handle DOWN to open it to the
            bottom of the screen, up to tuck it back. */}
        {showTranscript && !!cues?.length && (
          <>
            <View style={s.sep} />
            <View
              ref={transcriptRef}
              onLayout={measureTranscript}
              onTouchStart={() => setFollowing(false)}
              onTouchEnd={() => setTimeout(() => setFollowing(true), 3000)}
            >
              <View style={{ height: PEEK, overflow: 'hidden' }}>
                <TranscriptFollow
                  cues={cues}
                  activeIndex={activeIndex}
                  accent={accent}
                  follow={following}
                  onSeekToCue={seek}
                  maxHeight={PEEK}
                  viewHeight={PEEK}
                />
              </View>
            </View>
            <GestureDetector gesture={handleGesture}>
              <View style={s.handleZone} accessibilityRole="adjustable"
                accessibilityLabel={tx('room.ui.inlineAudioPlayer.openTranscript', 'Transcript — tap or drag down to read it all')}>
                <View style={[s.handle, { backgroundColor: theme.colors.borderStrong || theme.colors.border }]} />
              </View>
            </GestureDetector>
          </>
        )}
      </View>
      {tOpen && (
        <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={closeFull}>
          <ReAnimated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }, shadeStyle]} />
          <ReAnimated.View style={[{ position: 'absolute', left: 0, right: 0, top: fullTop, height: fullH, backgroundColor: theme.colors.bgBase, borderTopLeftRadius: 18, borderTopRightRadius: 18 }, panelStyle]}>
            <GestureDetector gesture={closeGesture}>
              <View style={s.fullHead}>
                <View style={[s.handle, { backgroundColor: theme.colors.borderStrong || theme.colors.border }]} />
                <View style={s.fullBar}>
                  <Text style={s.label}>{tx('room.ui.inlineAudioPlayer.transcript', 'Transcript')}</Text>
                  <Text style={[s.time, { flex: 1 }]} numberOfLines={1}>{`  ${artifact.title || ''}`}</Text>
                  <Pressable onPress={toggle} hitSlop={8} accessibilityRole="button" accessibilityLabel={playing ? tx('room.ui.inlineAudioPlayer.pause', 'Pause') : tx('room.ui.inlineAudioPlayer.play', 'Play')}>
                    <Ionicons name={playing ? 'pause' : 'play'} size={26} color={accent} />
                  </Pressable>
                  <Pressable onPress={closeFull} hitSlop={10} style={{ marginLeft: 12 }} accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')}>
                    <Feather name="chevron-down" size={22} color={theme.colors.textSecondary} />
                  </Pressable>
                </View>
              </View>
            </GestureDetector>
            <View style={{ flex: 1, paddingHorizontal: 16 }}>
              <TranscriptFollow
                cues={cues}
                activeIndex={activeIndex}
                accent={accent}
                follow
                onSeekToCue={seek}
                maxHeight={fullH - 70}
                viewHeight={fullH - 70}
              />
            </View>
          </ReAnimated.View>
        </Modal>
      )}
    </Animated.View>
  );
}

function styles(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    wrap: { paddingHorizontal: 16, paddingBottom: 8 },
    card: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    play: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    mid: { flex: 1, minWidth: 0, gap: 3 },
    title: { fontSize: 14.5, fontWeight: '700', color: c.textPrimary },
    time: { fontSize: 12.5, color: c.textSecondary, fontVariant: ['tabular-nums'] },
    expand: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
    skips: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -2 },
    skip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
    skipTxt: { fontSize: 12, color: c.textSecondary, fontVariant: ['tabular-nums'] },
    label: { fontSize: 11.5, fontWeight: '700', color: c.textGhost, textTransform: 'uppercase', letterSpacing: 0.4 },
    sep: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
    wave: { flex: 1, height: 40, borderRadius: 10, overflow: 'hidden' },
    handleZone: { height: 22, alignItems: 'center', justifyContent: 'center', marginBottom: -6 },
    fullHead: { paddingTop: 8, paddingBottom: 6, alignItems: 'center' },
    fullBar: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 16, paddingTop: 8 },
    handle: { width: 38, height: 4, borderRadius: 2 },
    waveRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  });
}
