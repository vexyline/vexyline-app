import WaveStrip from './WaveStrip';
/**
 * DockedPlayerBar — optimized seekable pill.
 *
 *   ╭──────────────────────────────────────────────╮
 *   │  (▶)  Track title ░░░▓▓▓│        0:42 / 3:10  ✕ │
 *   ╰──────────────────────────────────────────────╯
 *         gradient fill  thin playhead
 *
 * Key changes from previous version:
 *
 *  GRADIENT FILL
 *  - Played region uses an SVG LinearGradient (via react-native-svg) instead
 *    of a flat tint. No extra native module needed — react-native-svg is
 *    already in the project. On drag, the gradient saturates (opacity 0.15→0.34)
 *    for clear feedback. The SVG fill is a full-width absolute view that is
 *    scaleX'd from the left, same as the previous flat fill.
 *
 *  PLAY BUTTON
 *  - Icon is now 58% of button diameter (was 44%). Background is the accent
 *    with a semi-transparent white inner ring: frosted-glass solid circle.
 *    Size is slightly larger (28px vs 26px) to feel more tap-able.
 *
 *  RE-RENDER ISOLATION (the big one)
 *  - <ProgressAndTime> is the only component that subscribes to position.
 *    It is memo-wrapped and communicates outward ONLY through shared values
 *    and the api ref — no state bubbles up to Bar or its parent.
 *  - The scrub label updates via a shared value → useAnimatedProps on
 *    Animated.Text, so mid-drag label changes are UI-thread prop mutations,
 *    not JS re-renders.
 *  - Bar itself never re-renders due to position changes. Animated styles
 *    read only from shared values it owns.
 *
 *  SEEKING SMOOTHNESS
 *  - All drift-correction math stays in worklet scope. runOnJS is only called
 *    for haptics and the final seek dispatch.
 *  - The playhead snaps to touch immediately on pan start (no JS round-trip).
 *  - fillOpacity springs on drag start/end, entirely on the UI thread.
 *
 * Requires:
 *   react-native-reanimated >= 3.5
 *   react-native-gesture-handler >= 2.14
 *   react-native-svg (already in project — used for the gradient fill)
 *   expo-haptics
 *   @expo/vector-icons (Feather)
 */

import { t as tx } from '../../i18n';
import React, {
  memo, useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import Animated, { useSharedValue, useDerivedValue, useAnimatedStyle, withTiming, withSpring, withSequence, cancelAnimation, runOnJS, runOnUI, Easing, ReduceMotion, useReducedMotion, FadeOut } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useIsFocused } from '@react-navigation/native';
import { useTheme } from '../../theme';
import audioService from '../../services/audioService';
import { setExpanded, stopPlayback } from '../../store/slices/playerSlice';
import { useClaimPlayerSlot } from './usePlayerSlot';
import {
  useHasTrack, useTrackTitle, useTrackId, usePosition, useDuration, fmtTime,
} from '../../features/audio/usePlayerState';

// ─── Layout ───────────────────────────────────────────────────────────────────
export const DOCKED_PLAYER_H = 44;
const CARD_H   = 36;
const GUTTER   = 10;
const PLAY_SIZE  = 28;
const CLOSE_SIZE = 28;
// The waveform spans the WHOLE card, from its left end to its right end
// (clipped by the rounded ends); it runs along the bottom edge, under the button.
const WAVE_L = 0;
const WAVE_R = 0;

// ─── Feel ─────────────────────────────────────────────────────────────────────
const FILL_OPACITY_IDLE   = 0.15;
const FILL_OPACITY_ACTIVE = 0.34;
const LABEL_MS = 33; // scrub-label refresh cap (~30 fps)

const SEEK_GUARD_MS  = 2500;
const SEEK_SLACK_MS  = 500;
const RATE_FIRST_MS  = 400;
const RATE_WINDOW_MS = 4000;
const DRIFT_PX    = 1.5;
const JUMP_PX     = 24;
const CONVERGE_MS = 1000;
const CATCHUP_MS  = 280;
const WATCHDOG_MIN_MS = 1200;
const WATCHDOG_MAX_MS = 4000;

const SNAP   = { damping: 20, stiffness: 300, mass: 0.6 };
const BOUNCE = { damping: 18, stiffness: 240, mass: 0.6 };
const GLIDE  = { damping: 24, stiffness: 190, mass: 0.8 };
const LINEAR   = Easing.linear;
const EASE_OUT = Easing.out(Easing.cubic);


const selectPlaying = (st) => st.player.status === 'playing';
const selectStatus  = (st) => st.player.status;

// ─── Worklets ─────────────────────────────────────────────────────────────────
function clamp01(v) {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function rubberPx(overPx) {
  'worklet';
  const dim = 10;
  return (1 - 1 / ((overPx * 0.55) / dim + 1)) * dim;
}
function stopOnUI(sv) {
  'worklet';
  cancelAnimation(sv);
}

// ─── Hex helpers ──────────────────────────────────────────────────────────────
function hexAlpha(hex, alpha) {
  const h = hex.replace('#', '');
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16).padStart(2, '0');
  return `#${h}${a}`;
}
function hexDarken(hex, amount) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return [r, g, b]
    .map((c) => Math.round(c * (1 - amount)).toString(16).padStart(2, '0'))
    .reduce((acc, v) => acc + v, '#');
}

// ─── Progress follower ────────────────────────────────────────────────────────
function useProgressFollower(progress, api) {
  const ref = useRef(null);
  if (ref.current === null) {
    ref.current = {
      rate: 0, base: null, lastT: 0, interval: 500,
      anchorR: 0, anchorT: 0, slope: 0, timer: null,
    };
  }
  const clk = ref.current;

  return useMemo(() => {
    const stopUI = runOnUI(stopOnUI);

    const stopWatchdog = () => {
      if (clk.timer) { clearTimeout(clk.timer); clk.timer = null; }
    };
    const halt = () => {
      stopWatchdog();
      clk.slope = 0;
      stopUI(progress);
    };
    const armWatchdog = () => {
      stopWatchdog();
      const ms = Math.min(WATCHDOG_MAX_MS, Math.max(WATCHDOG_MIN_MS, clk.interval * 2.5));
      clk.timer = setTimeout(() => {
        clk.timer = null;
        clk.base  = null;
        halt();
      }, ms);
    };

    const predicted = (now) =>
      clamp01(clk.anchorR + (now - clk.anchorT) * clk.slope);

    const glide = (r, now, easeMs, easing) => {
      const d = api.current.duration;
      const slope = d > 0 && clk.rate > 0 ? clk.rate / d : 0;
      if (slope <= 0) return false;
      const land = Math.min(1, r + easeMs * slope);
      progress.value = withSequence(
        withTiming(land, { duration: easeMs, easing, reduceMotion: ReduceMotion.Never }),
        withTiming(1, {
          duration: Math.max(0, (1 - land) / slope),
          easing: LINEAR,
          reduceMotion: ReduceMotion.Never,
        }),
      );
      clk.anchorR = r;
      clk.anchorT = now;
      clk.slope   = slope;
      armWatchdog();
      return true;
    };

    const sampleRate = (p, now) => {
      const b = clk.base;
      if (!b || p < b.p) { clk.base = { p, t: now }; return; }
      const dt = now - b.t;
      if (p > b.p && dt >= (clk.rate > 0 ? RATE_WINDOW_MS : RATE_FIRST_MS)) {
        clk.rate = (p - b.p) / dt;
        clk.base = { p, t: now };
      }
    };

    const report = (position, duration, playing, kind) => {
      const now = Date.now();
      const r   = duration > 0 ? clamp01(position / duration) : 0;
      const dt  = now - clk.lastT;
      clk.lastT = now;
      if (dt > 0 && dt < 5000) clk.interval += (dt - clk.interval) * 0.3;

      if (kind === 'track' || kind === 'retime') clk.slope = 0;
      if (kind) clk.base = null;

      if (!playing || duration <= 0) {
        stopWatchdog();
        clk.slope = 0;
        clk.base  = null;
        progress.value = kind === 'track' ? r : withSpring(r, GLIDE);
        return;
      }

      sampleRate(position, now);

      if (kind === 'track') {
        if (!glide(r, now, 0, LINEAR)) { stopWatchdog(); progress.value = r; }
        return;
      }

      if (clk.slope > 0) {
        const w    = api.current.width || 300;
        const errPx = Math.abs(r - predicted(now)) * w;
        if (errPx <= DRIFT_PX) { armWatchdog(); return; }
        if (errPx <= JUMP_PX && glide(r, now, CONVERGE_MS, LINEAR)) return;
      }
      if (glide(r, now, CATCHUP_MS, EASE_OUT)) return;

      // Rate not yet known — step between reports.
      stopWatchdog();
      clk.slope = 0;
      progress.value = withTiming(r, {
        duration: Math.min(1000, Math.max(16, dt)),
        easing: LINEAR,
      });
    };

    const follow = (r) => {
      clk.base = null;
      if (!(api.current.playing && glide(r, Date.now(), 0, LINEAR))) {
        stopWatchdog();
        clk.slope = 0;
      }
    };

    const resync = () => {
      if (api.current.playing && clk.slope > 0) {
        const now = Date.now();
        glide(predicted(now), now, 200, EASE_OUT);
      }
    };

    return { report, follow, resync, dispose: stopWatchdog, rate: () => clk.rate };
  }, [progress, api, clk]);
}

// ─── Scrub label (UI-thread text, zero JS re-renders while dragging) ──────────

// ─── Progress + time label ────────────────────────────────────────────────────
/**
 * The ONLY component subscribed to position ticks.
 * Lives in its own memo boundary so nothing above it re-renders on position
 * updates during normal playback.
 */
const ProgressAndTime = memo(function ProgressAndTime({
  progress, dur, api, s, tint,
}) {
  const position = usePosition();
  const duration = useDuration();
  const trackId  = useTrackId();
  const playing  = useSelector(selectPlaying);

  const [override, setOverride]   = useState(null);
  const [scrubbing, setScrubbing] = useState(false);

  const follower = useProgressFollower(progress, api);
  const seen = useRef({});

  api.current.duration = duration;
  api.current.playing  = playing;

  useEffect(() => {
    const label = (r) => setOverride(fmtTime(r * api.current.duration));
    Object.assign(api.current, {
      scrubStart:  (r) => { setScrubbing(true);  label(r); },
      scrubMove:   (r) => { label(r); },
      scrubEnd:    (r) => { setScrubbing(false); label(r); follower.follow(r); },
      scrubCancel: ()  => { setScrubbing(false); setOverride(null); follower.resync(); },
    });
    return follower.dispose;
  }, [api, follower]);

  useEffect(() => { dur.value = duration > 0 ? duration : 0; }, [duration, dur]);

  useEffect(() => {
    const A = api.current;
    if (A.scrubbing) return;

    const S = seen.current;
    let kind;
    if (S.trackId !== trackId) {
      kind = 'track';
      A.guard = null;
      setOverride(null);
    } else if (S.duration !== duration) {
      kind = 'retime';
    }

    if (A.guard) {
      const { r, at } = A.guard;
      const now   = Date.now();
      const rate  = follower.rate();
      const slack = rate > 0
        ? rate * (now - at + SEEK_SLACK_MS)
        : duration * 0.005;
      const settled = Math.abs(position - r * duration) <=
        Math.max(slack, duration * 0.002);
      if (!settled && now - at < SEEK_GUARD_MS) return;
      A.guard = null;
      setOverride(null);
      kind = kind || 'rebase';
    }

    S.trackId  = trackId;
    S.duration = duration;
    follower.report(position, duration, playing, kind);
  }, [position, duration, trackId, playing, api, follower]);

  return (
    <Text style={[s.time, scrubbing && { color: tint }]} numberOfLines={1}>
      {override ?? fmtTime(position)} / {fmtTime(duration)}
    </Text>
  );
});

// ─── Play button ──────────────────────────────────────────────────────────────
/**
 * Just the icon: a solid play / pause glyph in the accent (the theme's, or
 * the assistant's) — no circle behind it. The play triangle gets a tiny
 * rightward nudge because Feather's is optically left-heavy.
 */
export function DockedPlayButton({ accent, size = 28, iconRatio = 0.72, onPress }) {
  const theme   = useTheme();
  const playing = useSelector(selectPlaying);
  const status  = useSelector(selectStatus);
  const toggle  = useCallback(() => audioService.toggle(), []);
  const color   = accent || theme.colors.accent;

  return (
    <Pressable
      onPress={onPress || toggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={playing ? tx('room.ui.dockedPlayerBar.pause', 'Pause') : tx('room.ui.dockedPlayerBar.play', 'Play')}
      style={({ pressed }) => [playBtnStyles.btn, { width: size, height: size }, pressed && { opacity: 0.6 }]}
    >
      {status === 'loading' ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        // Ionicons: SOLID glyphs (Feather's are outlines).
        <Ionicons
          name={playing ? 'pause' : 'play'}
          size={Math.round(size * iconRatio)}
          color={color}
          style={playing ? undefined : { marginLeft: Math.round(size * 0.05) }}
        />
      )}
    </Pressable>
  );
}

const playBtnStyles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
});

let lastBarW = 0;   // the docked bar's width last time (it is the same in every room)

// ─── Public export ────────────────────────────────────────────────────────────
export default function DockedPlayerBar({ id, accent }) {
  const hasTrack  = useHasTrack();
  const isFocused = useIsFocused();
  useClaimPlayerSlot(id, isFocused && hasTrack);

  const mountedWithTrack = useRef(hasTrack);
  useEffect(() => { if (!hasTrack) mountedWithTrack.current = false; }, [hasTrack]);

  if (!hasTrack) return null;
  return <Bar accent={accent} animateIn={!mountedWithTrack.current} isFocused={isFocused} />;
}

// ─── Bar ──────────────────────────────────────────────────────────────────────
function Bar({ accent, animateIn, isFocused }) {
  const theme        = useTheme();
  const s            = dockedStyles(theme);
  const dispatch     = useDispatch();
  const title        = useTrackTitle();
  const reduceMotion = useReducedMotion();
  const tint         = accent || theme.colors.accent;
  const playing      = useSelector(selectPlaying);
  // The waveform's shape: stable per track (the audio entry shows the same one).
  const waveSeed     = useSelector(st => st.player.track?.id) || title || 'audio';
  const voice        = useSelector(st => !!st.player.track?.voice);   // a voice message: a mic and who said it (round 80)

  // Gradient stop colors — recomputed only when tint changes.
  const gradStops = useMemo(() => ({
    start: hexAlpha(tint, 0.92),
    end:   hexAlpha(hexDarken(tint, 0.22), 0.68),
  }), [tint]);

  // The bar's width from the last time it was on screen: the wave draws in the
  // FIRST frame on entering a room, not after a layout pass (round 33 M3).
  const [ready, setReady] = useState(lastBarW > 0);

  // Where the player IS, from the first frame: a bar mounted by the next
  // screen started at 0 and slid back — the wave's played part blinked away
  // on every navigation (round 39 P2).
  const storeApi    = useStore();
  const startAt     = useMemo(() => {
    const p = storeApi.getState().player || {};
    return p.durationMillis ? Math.min(1, Math.max(0, (p.positionMillis || 0) / p.durationMillis)) : 0;
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const W           = useSharedValue(lastBarW || 0);
  const progress    = useSharedValue(startAt);
  const dur         = useSharedValue(0);
  const dragging    = useSharedValue(false);
  const scrub       = useSharedValue(0);
  const startR      = useSharedValue(0);
  const pull        = useSharedValue(0);
  const bucket      = useSharedValue(0);
  const atEdge      = useSharedValue(false);
  const lastLabelAt = useSharedValue(0);
  const fillOpacity = useSharedValue(FILL_OPACITY_IDLE);
  const active      = useSharedValue(0);
  const pressed     = useSharedValue(0);
  const enter       = useSharedValue(animateIn && !reduceMotion ? 0 : 1);

  const shown = useDerivedValue(() =>
    clamp01(dragging.value ? scrub.value : progress.value));

  const api = useRef({
    duration: 0, playing: false, width: 0, scrubbing: false, guard: null,
    scrubStart: null, scrubMove: null, scrubEnd: null, scrubCancel: null,
  });

  useEffect(() => {
    if (enter.value < 1) {
      enter.value = withTiming(1, { duration: 220, easing: EASE_OUT });
    }
  }, [enter]);

  // ── JS callbacks (stable references) ──────────────────────────────────────
  const beginScrub = useCallback((r) => {
    api.current.scrubbing = true;
    api.current.guard     = null;
    api.current.scrubStart?.(r);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const moveScrub = useCallback((r) => {
    api.current.scrubMove?.(r);
  }, []);

  const endScrub = useCallback((r) => {
    const A = api.current;
    const d = A.duration;
    A.scrubbing = false;
    if (d <= 0) { A.scrubCancel?.(); return; }
    A.guard = { r, at: Date.now() };
    try {
      Promise.resolve(audioService.seek(r * d)).catch(() => {});
    } catch { /* guard times out and bar resyncs */ }
    A.scrubEnd?.(r);
  }, []);

  const cancelScrub = useCallback(() => {
    api.current.scrubbing = false;
    api.current.scrubCancel?.();
  }, []);

  const hTick = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
  }, []);
  const hEdge = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const openPlayer = useCallback(() => dispatch(setExpanded(true)),  [dispatch]);
  const stop       = useCallback(() => {
    audioService.stop();
    dispatch(stopPlayback());
  }, [dispatch]);

  // ── Pan gesture (everything in worklet scope except haptics + seek) ────────
  const pan = useMemo(() => Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .hitSlop({ vertical: 6 })
    .onStart(() => {
      if (W.value <= 0 || dur.value <= 0) return;
      cancelAnimation(progress);
      cancelAnimation(pull);

      const p = clamp01(progress.value);
      startR.value      = p;
      scrub.value       = p;
      bucket.value      = Math.min(9, Math.floor(p * 10));
      atEdge.value      = false;
      lastLabelAt.value = 0;
      dragging.value    = true;

      active.value      = withSpring(1, SNAP);
      fillOpacity.value = withTiming(FILL_OPACITY_ACTIVE, { duration: 120 });
      runOnJS(beginScrub)(p);
    })
    .onUpdate((e) => {
      if (!dragging.value) return;
      // Same scale as the waveform: a drag across it moves through the whole track.
      const raw = startR.value + e.translationX / Math.max(1, W.value - WAVE_L - WAVE_R);
      const c   = clamp01(raw);
      scrub.value = c;

      const over = raw - c;
      pull.value  = over === 0 ? 0
        : Math.sign(over) * rubberPx(Math.abs(over) * W.value);

      const b = Math.min(9, Math.floor(c * 10));
      if (b !== bucket.value) { bucket.value = b; runOnJS(hTick)(); }

      const edgeNow = over !== 0;
      if (edgeNow && !atEdge.value) runOnJS(hEdge)();
      atEdge.value = edgeNow;

      const now = Date.now();
      if (now - lastLabelAt.value >= LABEL_MS) {
        lastLabelAt.value = now;
        runOnJS(moveScrub)(c);
      }
    })
    .onEnd(() => {
      if (!dragging.value) return;
      const r = scrub.value;
      progress.value    = r;
      dragging.value    = false;
      pull.value        = withSpring(0, BOUNCE);
      fillOpacity.value = withTiming(FILL_OPACITY_IDLE, { duration: 220 });
      runOnJS(endScrub)(r);
    })
    .onFinalize(() => {
      active.value      = withSpring(0, SNAP);
      fillOpacity.value = withTiming(FILL_OPACITY_IDLE, { duration: 220 });
      if (dragging.value) {
        dragging.value = false;
        pull.value     = withSpring(0, BOUNCE);
        runOnJS(cancelScrub)();
      }
    }),
  [W, dur, progress, pull, startR, scrub, bucket, atEdge, lastLabelAt,
    dragging, active, fillOpacity,
    beginScrub, moveScrub, endScrub, cancelScrub, hTick, hEdge]);

  const tap = useMemo(() => Gesture.Tap()
    .maxDistance(8)
    .onBegin(() => { pressed.value = withTiming(1, { duration: 80 }); })
    .onFinalize(() => { pressed.value = withTiming(0, { duration: 160 }); })
    .onEnd((_e, success) => { if (success) runOnJS(openPlayer)(); }),
  [pressed, openPlayer]);

  // ── Animated styles ────────────────────────────────────────────────────────
  const cardStyle = useAnimatedStyle(() => {
    const e     = enter.value;
    const press = pressed.value * (1 - clamp01(active.value));
    return {
      opacity: e,
      transform: [
        { translateY: (1 - e) * -4 },
        { translateX: pull.value },
        { scale: 0.985 + 0.015 * e - 0.015 * press },
      ],
    };
  });


  const timeStyle = useAnimatedStyle(() => ({
    opacity: 0.82 + 0.18 * clamp01(active.value),
  }));

  const [barW, setBarW] = useState(lastBarW);
  useEffect(() => { if (lastBarW) { W.value = lastBarW; api.current.width = lastBarW; } }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const onLayout = useCallback((e) => {
    const w = e.nativeEvent.layout.width;
    lastBarW = Math.round(w);
    setBarW(Math.round(w));
    W.value = w;
    api.current.width = w;
    setReady(w > 0);
  }, [W]);

  const exiting = useMemo(
    // Not on the web (round 84): the leaving copy Reanimated keeps there loses the Skia wave and the
    // theme's colours — it faded through WHITE when the bar was closed or a room was left.
    () => (reduceMotion || Platform.OS === 'web' ? undefined : FadeOut.duration(140)),
    [reduceMotion],
  );

  return (
    <Animated.View style={s.wrap} exiting={exiting}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[s.card, cardStyle]}>

          {/* Track background + fill + playhead */}
          <View
            style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: CARD_H / 2 }]}
            pointerEvents="none"
            onLayout={onLayout}
          >
            {/* The waveform along the bottom edge: a Winamp-like spectrum while
                playing, the played part in the accent (that fill is the progress —
                no playhead line). Skia, UI thread; the audio entry shares it. */}
            {/* Faint on purpose: the title and time sit on top and must read clearly. */}
            {ready && barW > 20 && (
              <View style={{ position: 'absolute', left: WAVE_L, top: 0, bottom: 0, width: barW - WAVE_L - WAVE_R }}>
                <WaveStrip seed={waveSeed} width={barW - WAVE_L - WAVE_R} height={CARD_H} progress={shown} playing={playing && isFocused}
                  tint={hexAlpha(tint, 0.32)} tintEnd={hexAlpha(gradStops.end, 0.32)} base={hexAlpha(theme.colors.textGhost, 0.12)} maxBar={0.5} align="bottom" />
              </View>
            )}
          </View>

          {/* Play / pause */}
          <View style={s.play}>
            <DockedPlayButton accent={tint} size={PLAY_SIZE} />
          </View>

          {/* Title — tap opens full player */}
          <GestureDetector gesture={tap}>
            <View style={s.body}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                {voice ? <Feather name="mic" size={12} color={s.title.color} /> : null}
                <Text style={[s.title, { flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
              </View>
            </View>
          </GestureDetector>

          {/* Time label */}
          <Animated.View style={[s.timeWrap, timeStyle]} pointerEvents="none">
            <ProgressAndTime
              progress={progress}
              dur={dur}
              api={api}
              s={s}
              tint={tint}
            />
          </Animated.View>

          {/* Stop / dismiss */}
          <Pressable
            onPress={stop}
            hitSlop={8}
            style={({ pressed: p }) => [s.close, p && s.closePressed]}
            accessibilityRole="button"
            accessibilityLabel={tx('room.ui.dockedPlayerBar.stopPlayback', 'Stop playback')}
          >
            <Feather name="x" size={15} color={theme.colors.textSecondary} />
          </Pressable>

        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styleCache = new WeakMap();

function dockedStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) { s = buildStyles(theme); styleCache.set(theme, s); }
  return s;
}

function buildStyles(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    wrap: {
      height: DOCKED_PLAYER_H,
      paddingHorizontal: GUTTER,
      justifyContent: 'center',
    },
    card: {
      height: CARD_H,
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 5,
      paddingRight: 4,
      gap: 10,
      borderRadius: CARD_H / 2,
      backgroundColor: c.bgElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      overflow: 'hidden',
    },
    trackLine: {
      position: 'absolute',
      left: 0, right: 0, top: 0, bottom: 0,
      backgroundColor: c.border,
      opacity: 0.35,
    },
    head: {
      position: 'absolute',
      left: -1,
      top: 0,
      bottom: 0,
      width: 2.5,
      borderRadius: 1.5,
    },
    play: {
      width: PLAY_SIZE,
      height: PLAY_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    body: {
      flex: 1,
      minWidth: 0,
      alignSelf: 'stretch',
      justifyContent: 'center',
    },
    title: {
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '600',
      letterSpacing: -0.1,
      color: c.textPrimary,
    },
    timeWrap: {
      flexShrink: 0,
      justifyContent: 'center',
      paddingHorizontal: 7,
      height: 20,
      borderRadius: 10,
      backgroundColor: hexAlpha(c.bgBase, 0.75),
    },
    time: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '400',
      color: c.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    close: {
      width: CLOSE_SIZE + 4,
      height: CLOSE_SIZE + 4,
      borderRadius: (CLOSE_SIZE + 4) / 2,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      backgroundColor: hexAlpha(c.bgBase, 0.85),
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    closePressed: { backgroundColor: c.bgBase },
  });
}
