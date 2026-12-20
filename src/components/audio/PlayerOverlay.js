/**
 * Full-screen player, at the app root (AudioPlayerHost), above every screen.
 *
 * NOT a Modal any more:
 *  - a Modal is a separate native window: gesture-handler gestures inside it
 *    need their own root view, so the seek bar (a gesture-handler pan/tap)
 *    did nothing in the full player;
 *  - creating that window on each open was the visible lag.
 * Now it is an absolutely positioned layer that stays mounted after the first
 * open and only slides (native driver); hidden, it takes no touches. Android
 * back closes it.
 *
 * Shows the following transcript when the track carries cues; otherwise the
 * track's text (a spoken entry or message); otherwise the artwork.
 */
import { afterInteractions } from '../../utils/afterInteractions';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, Easing, ScrollView, PanResponder, Dimensions, BackHandler, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { t as tx } from '../../i18n';
import { useDispatch, useSelector } from 'react-redux';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme';
import audioService from '../../services/audioService';
import { setExpanded, stopPlayback, loadTrack, setOrder, ORDER_MODES } from '../../store/slices/playerSlice';
import { notify } from '../../ui/notifyStore';
import { neighboursOf, trackFor } from '../../features/audio/audioQueue';
import { Scrubber, usePlayerActions } from './PlayerChrome';
import { useSleepTimer, setSleepTimer, nextSleepStep } from '../../features/audio/sleepTimer';
import TranscriptFollow from './TranscriptFollow';
import { useActiveCue } from '../../features/audio/useActiveCue';
import { useTrackTitle, useTrackCues, useTrackText, useHasTrack, usePlayerStatus, useIsPlaying } from '../../features/audio/usePlayerState';

const { height: SCREEN_H } = Dimensions.get('window');
const SPRING = {
  stiffness: 260, damping: 30, mass: 0.9,
  restDisplacementThreshold: 0.4, restSpeedThreshold: 0.4,
  useNativeDriver: true,
};

export default function PlayerOverlay({ visible, accent }) {
  const dispatch = useDispatch();
  const hasTrack = useHasTrack();
  const show = !!visible && hasTrack;

  const [mounted, setMounted] = useState(show);
  const [ready, setReady] = useState(false);
  const y = useRef(new Animated.Value(SCREEN_H)).current;
  const gen = useRef(0);

  const close = useCallback(() => dispatch(setExpanded(false)), [dispatch]);
  const closeRef = useRef(close);
  closeRef.current = close;

  // Open: position and spring in the same commit. Close: slide out; the
  // layer stays mounted (hidden) so the next open starts at once.
  useLayoutEffect(() => {
    const g = ++gen.current;
    if (show) {
      if (!mounted) { setMounted(true); y.setValue(SCREEN_H); }
      Animated.spring(y, { toValue: 0, ...SPRING }).start();
    } else if (mounted) {
      Animated.timing(y, {
        toValue: SCREEN_H,
        duration: 220,
        easing: Easing.bezier(0.32, 0.72, 0, 1),
        useNativeDriver: true,
      }).start(({ finished }) => {
        // No track any more (stopped): the layer goes entirely.
        if (finished && gen.current === g && !hasTrack) { setMounted(false); setReady(false); }
      });
    }
  }, [show, y]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Heavy content lands after the spring has started.
  useEffect(() => {
    if (!mounted || ready) return undefined;
    let r1, r2, task;
    r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        task = afterInteractions(() => setReady(true));
      });
    });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); task?.cancel?.(); };
  }, [mounted, ready]);

  // Android back closes the player (a Modal did this through onRequestClose).
  useEffect(() => {
    if (!show) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeRef.current(); return true; });
    return () => sub.remove();
  }, [show]);

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderGrant: () => y.stopAnimation(),
    onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > SCREEN_H * 0.2 || g.vy > 0.8) closeRef.current();
      else Animated.spring(y, { toValue: 0, velocity: g.vy * 1000, ...SPRING }).start();
    },
    onPanResponderTerminate: () => Animated.spring(y, { toValue: 0, ...SPRING }).start(),
  })).current;

  if (!mounted) return null;

  const backdrop = y.interpolate({
    inputRange: [0, SCREEN_H], outputRange: [1, 0], extrapolate: 'clamp',
  });

  return (
    <View style={[StyleSheet.absoluteFill, st.layer]} pointerEvents={show ? 'auto' : 'none'}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: backdrop }]}
      />
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: y }] }]}>
        {hasTrack && <PlayerBody accent={accent} ready={ready} onClose={close} dragHandlers={pan.panHandlers} />}
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  layer: { zIndex: 2000, elevation: 2000 },
});

function PlayerBody({ accent, ready, onClose, dragHandlers }) {
  const theme = useTheme();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const s = styles(theme);

  const title = useTrackTitle();
  const cues = useTrackCues();
  const text = useTrackText();
  const activeIndex = useActiveCue(cues);
  const { seek, skip } = usePlayerActions();
  const [following, setFollowing] = useState(true);

  // Clear the resume-follow timer so it can't fire after unmount or stack up.
  const followTimer = useRef(null);
  useEffect(() => () => clearTimeout(followTimer.current), []);
  const pauseFollow = useCallback(() => {
    clearTimeout(followTimer.current);
    setFollowing(false);
  }, []);
  const resumeFollowSoon = useCallback(() => {
    clearTimeout(followTimer.current);
    followTimer.current = setTimeout(() => setFollowing(true), 3000);
  }, []);

  const stop = useCallback(() => {
    audioService.stop();
    dispatch(stopPlayback());
  }, [dispatch]);

  const tint = accent || theme.colors.accent;

  return (
    <View style={[s.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}>
      <View style={s.topRow} {...dragHandlers}>
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={12}>
          <Feather name="chevron-down" size={24} color={theme.colors.textSecondary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.stop', 'Stop')} onPress={stop} hitSlop={12}>
          <Feather name="x" size={22} color={theme.colors.textSecondary} />
        </Pressable>
      </View>

      <Text style={s.title} numberOfLines={2}>{title}</Text>

      {cues?.length ? (
        <View style={s.transcript} onTouchStart={pauseFollow} onTouchEnd={resumeFollowSoon}>
          {ready ? (
            <TranscriptFollow
              cues={cues}
              activeIndex={activeIndex}
              accent={tint}
              follow={following}
              onSeekToCue={seek}
              maxHeight={420}
            />
          ) : null}
        </View>
      ) : text ? (
        // No timings: the text it speaks, to read along.
        <View style={s.transcript}>
          {ready ? (
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={s.text}>{text}</Text>
            </ScrollView>
          ) : null}
        </View>
      ) : (
        <View style={[s.art, { backgroundColor: theme.colors.bgElevated }]}>
          <Feather name="mic" size={54} color={tint} />
        </View>
      )}

      {/* Scrubber and controls stay exactly as they are now */}
      <Scrubber accent={tint} tall />
      {/* ONE row (round 60), the play button in its exact centre: what happens at the end · previous
          · −15 · PLAY · +15 · next · sleep timer. Plain solid icons — no circles, no words. */}
      <View style={s.controls}>
        <View style={s.slot}><OrderButton theme={theme} tint={tint} /></View>
        <View style={s.slot}><PrevNext dir={-1} theme={theme} /></View>
        <View style={s.slot}>
          <Pressable onPress={() => skip(-15000)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('player.back15', 'Back 15 seconds')}>
            <Feather name="rotate-ccw" size={24} color={theme.colors.textSecondary} />
          </Pressable>
        </View>
        <View style={s.playSlot}><PlainPlay color={theme.colors.textPrimary} /></View>
        <View style={s.slot}>
          <Pressable onPress={() => skip(15000)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('player.forward15', 'Forward 15 seconds')}>
            <Feather name="rotate-cw" size={24} color={theme.colors.textSecondary} />
          </Pressable>
        </View>
        <View style={s.slot}><PrevNext dir={1} theme={theme} /></View>
        <View style={s.slot}><SleepButton theme={theme} tint={tint} /></View>
      </View>
    </View>
  );
}

/**
 * What happens at the end of a track (round 36 A1) — tap to cycle:
 * stop · the next · shuffle · repeat this · repeat all. Lit when not "stop".
 */
const ORDER_ICON = { once: 'arrow-right', order: 'list', shuffle: 'shuffle', one: 'repeat', all: 'repeat' };
function OrderButton({ theme, tint }) {
  const dispatch = useDispatch();
  const order = useSelector(st => st.player.order) || 'once';
  const labels = {
    once: tx('player.order.once', 'Stop after this one'),
    order: tx('player.order.order', 'Then the next'),
    shuffle: tx('player.order.shuffle', 'Shuffle'),
    one: tx('player.order.one', 'Repeat this one'),
    all: tx('player.order.all', 'Repeat all'),
  };
  const label = labels[order];
  const next = () => {
    const i = ORDER_MODES.indexOf(order);
    const n = ORDER_MODES[(i + 1) % ORDER_MODES.length];
    dispatch(setOrder(n));
  };
  const on = order !== 'once';
  // Icon only (round 60): lit in the track's colour when something follows; a short note says
  // what it now does when it is tapped.
  const tap = () => {
    next();
    const i = ORDER_MODES.indexOf(order);
    const n = ORDER_MODES[(i + 1) % ORDER_MODES.length];
    notify({ kind: 'info', icon: ORDER_ICON[n], text: labels[n] });
  };
  return (
    <Pressable onPress={tap} hitSlop={10} accessibilityRole="button" accessibilityLabel={label}>
      <Feather name={ORDER_ICON[order]} size={22} color={on ? tint : theme.colors.textGhost} />
      {order === 'one' && <Text style={{ position: 'absolute', fontSize: 8, fontWeight: '900', color: tint, top: 7, left: 8.5 }}>1</Text>}
    </Pressable>
  );
}

/** Play / pause as a plain solid glyph — no circle behind it (round 60). */
function PlainPlay({ color }) {
  const status = usePlayerStatus();
  const playing = useIsPlaying();
  const { toggle } = usePlayerActions();
  return (
    <Pressable onPress={toggle} hitSlop={14} accessibilityRole="button"
      accessibilityLabel={playing ? tx('room.ui.playerChrome.pause', 'Pause') : tx('room.ui.playerChrome.play', 'Play')}
      style={({ pressed }) => ({ width: 64, height: 64, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      {status === 'loading'
        ? <ActivityIndicator size="large" color={color} />
        // The play triangle's weight sits left of its box: 3 px right puts it in the optical centre.
        : <Ionicons name={playing ? 'pause' : 'play'} size={52} color={color} style={playing ? null : { marginLeft: 3 }} />}
    </Pressable>
  );
}

/** Sleep timer: off → 15 → 30 → 60 minutes → 2 hours → off. Lit with its time while it runs — the
 *  mark itself says it (round 82: no notice on each tap). */
function SleepButton({ theme, tint }) {
  const m = useSleepTimer();
  const tap = () => {
    const n = nextSleepStep(m);
    setSleepTimer(n);
  };
  return (
    <Pressable onPress={tap} hitSlop={10} accessibilityRole="button"
      accessibilityLabel={m ? tx('player.sleep.label', 'Sleep timer: {{n}} minutes', { n: m }) : tx('player.sleep.none', 'Sleep timer')}>
      <Feather name="moon" size={22} color={m ? tint : theme.colors.textGhost} />
      {!!m && <Text style={{ position: 'absolute', right: -11, top: -6, fontSize: 9, fontWeight: '800', color: tint }}>{m >= 60 ? `${m / 60}h` : m}</Text>}
    </Pressable>
  );
}

/**
 * Previous / next audio where the track was started (the room, or the
 * Notebook) — dimmed when there is none.
 */
function PrevNext({ dir, theme }) {
  const dispatch = useDispatch();
  const track = useSelector(st => st.player.track);
  const artifacts = useSelector(st => st.notebook.artifacts);
  const target = useMemo(() => { const n = neighboursOf(track, artifacts); return dir < 0 ? n.prev : n.next; }, [track, artifacts, dir]);
  const go = useCallback(() => {
    if (!target) return;
    const t = trackFor(target, track?.context || (track?.artifactId ? { kind: 'notebook' } : null));
    dispatch(loadTrack(t));
    audioService.play(t);
  }, [target, track, dispatch]);
  return (
    <Pressable onPress={go} disabled={!target} hitSlop={12} accessibilityRole="button"
      accessibilityLabel={dir < 0 ? tx('player.prev', 'Previous') : tx('player.next', 'Next')}
      style={{ opacity: target ? 1 : 0.3 }}>
      <Feather name={dir < 0 ? 'skip-back' : 'skip-forward'} size={24} color={theme.colors.textPrimary} />
    </Pressable>
  );
}

function styles(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bgBase, paddingHorizontal: 24 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontSize: 20, fontWeight: '700', color: c.textPrimary, paddingVertical: 16 },
    transcript: { flex: 1, paddingBottom: 16 },
    text: { fontSize: 17, lineHeight: 26, color: c.textPrimary },
    art: {
      flex: 1, marginVertical: 24, borderRadius: 28,
      alignItems: 'center', justifyContent: 'center',
    },
    // Seven slots, the middle one wider: equal slots either side keep PLAY on the centre line.
    controls: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: 6, paddingTop: 14, alignSelf: 'center', width: '100%', maxWidth: 380,
    },
    slot: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
    playSlot: { width: 72, height: 64, alignItems: 'center', justifyContent: 'center' },
  });
}
