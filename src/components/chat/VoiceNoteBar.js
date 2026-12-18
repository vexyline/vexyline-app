/**
 * The voice message in the message box (round 38 V1, reworked in 39 V2):
 * the same size as the message box. Holding: a dot, the timer, the Skia wave.
 * Locked: a small bin inline instead of the dot. Stopping: the timer stops
 * (the spinner is where Stop was). Then: the bin, a play button to listen,
 * the length — Send on the right, Redo on the left (where + is).
 *
 * `HoldMic` is the mic itself: tap → voice mode (speaking, transcribed); hold
 * → a voice message (sound only); slide up → lock; slide left → cancel.
 * Subscribes to the note's own store, so the composer does not re-render.
 */
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { runOnJS, useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import VoiceWave from './VoiceWave';
import { useNoFocusSteal } from '../../hooks/useNoFocusSteal';
import { useVoiceNoteState } from '../../features/room/useVoiceNote';
import audioService from '../../services/audioService';
import { t as tx } from '../../i18n';

const LOCK_AT = -70;
const CANCEL_AT = -110;

const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The running timer; frozen once `until` is set (stopping). */
function Timer({ since, until, color }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (until) return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [until]);
  return <Text style={[st.timer, { color }]}>{clock((until || now) - since)}</Text>;
}

function Listen({ note, color }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => audioService.subscribe((x) => {
    if (x?.type === 'finished' || (x?.type === 'track' && x.track?.id !== `voice-review-${note.reviewUri()}`)) setPlaying(false);
  }), [note]);
  const toggle = () => {
    const uri = note.reviewUri();
    if (!uri) return;
    if (playing) { audioService.pause(); setPlaying(false); return; }
    audioService.play({ id: `voice-review-${uri}`, uri, title: tx('room.voiceNote.fileName', 'Voice message') });
    setPlaying(true);
  };
  return (
    <Pressable onPress={toggle} hitSlop={8} accessibilityLabel={playing ? tx('common.pause', 'Pause') : tx('room.voiceNote.listen', 'Listen')}>
      <Feather name={playing ? 'pause' : 'play'} size={17} color={color} />
    </Pressable>
  );
}

export const VoiceNoteBar = memo(function VoiceNoteBar({ note, theme, color }) {
  const s = useVoiceNoteState(note.store);
  const c = theme.colors;
  if (s.phase === 'idle') return null;
  const locked = s.phase === 'locked';
  const stopping = s.phase === 'stopping';
  const review = s.phase === 'review';
  return (
    <View style={[st.bar, { backgroundColor: c.bgInput, borderColor: c.border }]}>
      {locked || review ? (
        <Pressable onPress={note.cancel} hitSlop={10} accessibilityLabel={tx('room.voiceNote.discard', 'Discard')}>
          <Feather name="trash-2" size={15} color={c.danger} />
        </Pressable>
      ) : <View style={[st.dot, { backgroundColor: stopping ? c.textGhost : c.danger }]} />}
      {review ? <Listen note={note} color={color} /> : null}
      {review
        ? <Text style={[st.timer, { color: c.textSecondary }]}>{clock(s.durationMillis)}</Text>
        : <Timer since={s.startedAt} until={stopping ? s.stoppedAt : 0} color={c.textSecondary} />}
      <View style={st.mid}>
        {s.phase === 'rec' || locked ? <VoiceWave width={88} height={22} color={color} /> : null}
        <Text style={[st.live, { color: c.textGhost }]} numberOfLines={1}>
          {review ? tx('room.voiceNote.ready', 'Voice message')
            : stopping ? ''
              : locked ? tx('room.voiceNote.lockedHint', 'Hands free')
                : tx('room.voiceNote.hint', '‹ Slide to cancel · up to lock')}
        </Text>
      </View>
    </View>
  );
});

/** The mic: tap → voice mode; hold → a voice message (slide up locks, left cancels). */
export const HoldMic = memo(function HoldMic({ note, onTap, color, theme }) {
  const s = useVoiceNoteState(note.store);
  const c = theme.colors;
  const decided = useSharedValue(-1);   // -1 not started, 0 holding, 1 locked, 2 cancelled
  const lift = useSharedValue(0);
  const holding = s.phase === 'rec';

  // Built once (round 81): a new gesture object on each render — the mic turns red the moment it
  // starts — re-attached the handler in the middle of the hold. A hold that fails is never a tap
  // either (maxDuration): it had switched the composer away under the finger.
  // The note's functions through a ref: the room re-renders while it streams, and `note` is a new
  // object each time — the gesture must not follow it.
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  const noteRef = useRef(note);
  noteRef.current = note;
  const micRef = useNoFocusSteal();   // web: holding the mic keeps the keyboard up (round 84)
  const gesture = useMemo(() => {
    const fireTap = () => tapRef.current?.();
    const act = (k) => noteRef.current?.[k]?.();
    const pan = Gesture.Pan()
      .activateAfterLongPress(220)
      .onBegin(() => { 'worklet'; decided.value = -1; })
      .onStart(() => { 'worklet'; decided.value = 0; lift.value = 0; runOnJS(act)('start'); })
      .onUpdate((e) => {
        'worklet';
        if (decided.value) return;
        lift.value = Math.min(0, e.translationY);
        if (e.translationY < LOCK_AT) { decided.value = 1; runOnJS(act)('lock'); }
        else if (e.translationX < CANCEL_AT) { decided.value = 2; runOnJS(act)('cancel'); }
      })
      .onFinalize(() => {
        'worklet';
        lift.value = withTiming(0, { duration: 140 });
        // Let go — or the system took the touch: the review, as after a release. A hold that never
        // started (-1) has nothing to release.
        if (decided.value === 0) runOnJS(act)('release');
        decided.value = -1;
      });
    const tap = Gesture.Tap().maxDuration(200).onEnd(() => { 'worklet'; runOnJS(fireTap)(); });
    return Gesture.Exclusive(pan, tap);
  }, [decided, lift]);

  const lockStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value * 0.5 }], opacity: 1 + lift.value / 140 }));

  return (
    <View>
      {holding && (
        <Reanimated.View pointerEvents="none" style={[st.lockPill, { backgroundColor: c.bgElevated, borderColor: c.border }, lockStyle]}>
          <Feather name="lock" size={13} color={c.textSecondary} />
          <Feather name="chevron-up" size={13} color={c.textGhost} />
        </Reanimated.View>
      )}
      <GestureDetector gesture={gesture}>
        <View
          ref={micRef}
          focusable={false}
          accessibilityRole="button"
          accessibilityLabel={tx('room.voiceNote.micLabel', 'Microphone: tap to talk, hold to send a voice message')}
          style={[st.circle, { backgroundColor: holding ? c.danger : c.bgElevated, transform: [{ scale: holding ? 1.18 : 1 }] }]}>
          <Feather name="mic" size={18} color={holding ? '#fff' : color} />
        </View>
      </GestureDetector>
    </View>
  );
});

const st = StyleSheet.create({
  bar: { flex: 1, minHeight: 40, borderRadius: 20, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  timer: { fontSize: 13, fontVariant: ['tabular-nums'], minWidth: 34 },
  mid: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, overflow: 'hidden' },
  live: { flex: 1, fontSize: 12.5 },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  lockPill: { position: 'absolute', bottom: 50, left: 4, width: 30, paddingVertical: 6, borderRadius: 15, borderWidth: 1, alignItems: 'center', gap: 2 },
});
