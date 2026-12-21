/**
 * ChatInput — voice/text composer.
 *
 * Layout:
 *   [banner]        editing notice
 *   [attach row]    horizontal chips
 *   [grabber]       drag target: up = expand, down = back to rest
 *   [row]           text: + | input | send/mic     voice: lang | mic | keyboard
 *
 * Sizing:
 *  - Collapsed, the input grows with its content up to MAX_LINES, then scrolls.
 *  - Dragging owns `sheetH` (px). While sheetH > 0 it wins over the measured
 *    height; coming back down it springs to the measured height and resets to
 *    0 so content-growth takes over again seamlessly.
 *  - maxH is derived from the keyboard overlap, NOT a constant. With a fixed
 *    guess, "expanded" was taller than the visible area and the row of buttons
 *    ended up underneath the keyboard.
 *  - `measured` is seeded from the text synchronously. onContentSizeChange
 *    fires once with pre-layout metrics when the value is set programmatically
 *    (restoring a draft) and then never again, which is why a multi-line draft
 *    opened as a single line. The measured value is taken as a floor, not as
 *    the truth.
 *
 * The TTS toggle used to live in the left voice slot; it moved to settings and
 * the slot now holds the language button, which previously floated over the
 * mic as a badge.
 */
import { t as tx } from '../../i18n';
import VoiceWave from './VoiceWave';
import { VoiceNoteBar, HoldMic } from './VoiceNoteBar';
import { useNoFocusSteal } from '../../hooks/useNoFocusSteal';
import React, {
  useState, useRef, useCallback, useEffect, useMemo, memo,
} from 'react';
import {
  Text, View, TextInput, Pressable, ScrollView, StyleSheet, Keyboard, AppState, ActivityIndicator,
  Animated as RNAnimated, Easing, useWindowDimensions, Platform,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  useSharedValue, useDerivedValue, useAnimatedStyle, withSpring, runOnJS,
} from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import AssistantAvatar from '../assistants/AssistantAvatar';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getLanguage } from '../../constants/languages';
import { resumedAt } from '../../services/keyboardResume';
import { useTheme } from '../../theme';
import { resolveInputActions } from '../../features/room/inputActions';
import { useKeyboardOverlapSV } from './KeyboardShell';

import { useReduceMotion } from '../../ui/motion';
const CANCEL_SLOP = 90;
const MIN_HOLD_MS = 250;

const MIN_H = 40;                 // one line
const LINE_H = 20;
const V_PAD = 20;                 // paddingTop + paddingBottom on the input
const MAX_LINES = 3;

const ROW_H = 48;

const COLLAPSED_MAX = MIN_H + (MAX_LINES - 1) * LINE_H;   // 80
// Everything in the bar that is not the input: row chrome, grabber, borders.
const CHROME = 34;
const SPRING = { damping: 22, stiffness: 240, mass: 0.6, overshootClamping: true };

function clamp(v, lo, hi) {
  'worklet';   // the pan gesture calls this on the UI runtime
  return Math.min(Math.max(v, lo), hi);
}

/** Rough line count, good enough to seed a height before the first layout. */
function estimateH(text, width) {
  if (!text) return MIN_H;
  const perLine = Math.max(12, Math.floor((width || 260) / 8));
  let lines = 0;
  for (const para of String(text).split('\n')) {
    lines += Math.max(1, Math.ceil(para.length / perLine));
  }
  return Math.min(COLLAPSED_MAX, Math.max(MIN_H, lines * LINE_H + V_PAD));
}

/* ── language button ───────────────────────────────────────────────────── */
/**
 * Same 38px circle as the keyboard button opposite it, so the mic — in the
 * flex:1 slot between two equal weights — lands dead centre.
 */
function LangButton({ lang, onPress, theme }) {
  const info = lang ? getLanguage(lang) : null;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={info ? tx('room.ui.chatInput.speechLang', 'The language you speak: {{name}}', { name: info.nativeName || info.name || lang }) : tx('room.ui.chatInput.speechLangPick', 'Choose the language you speak')}
      style={[s.circleBtn, {
        backgroundColor: theme.colors.bgElevated,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }]}
    >
      {info?.flag
        ? <Text style={s.langFlag}>{info.flag}</Text>
        : <Feather name="globe" size={16} color={theme.colors.textSecondary} />}
    </Pressable>
  );
}

/* ── mic ───────────────────────────────────────────────────────────────── */
const MicButton = memo(function MicButton({
  mode, isRecording, waveValues, onStart, onStop, onCancel, onToggle,
  accentColor, theme,
}) {
  const color = accentColor || theme.colors.accent;
  const startY = useRef(0);
  const startedAt = useRef(0);
  const cancelled = useRef(false);
  const [slidingAway, setSlidingAway] = useState(false);

  const hold = mode === 'hold';
  // Round 96: hands-free is a tap to start the conversation and a tap to end it — never a hold.
  const hands = mode === 'hands';

  const btnRef = useNoFocusSteal();   // web: the keyboard stays up (round 84)
  // A soft ring breathing round the button while hands-free listens (on the native driver).
  const ring = useRef(new RNAnimated.Value(0)).current;
  const calm = useReduceMotion();
  useEffect(() => {
    if (!(hands && isRecording)) { ring.stopAnimation(); ring.setValue(0); return undefined; }
    if (calm) { ring.setValue(0.4); return undefined; }
    const loop = RNAnimated.loop(RNAnimated.timing(ring, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }));
    loop.start();
    return () => loop.stop();
  }, [hands, isRecording, ring, calm]);

  const handlers = hold ? {
    onPressIn: (e) => {
      startY.current = e.nativeEvent.pageY;
      startedAt.current = Date.now();
      cancelled.current = false;
      setSlidingAway(false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      onStart?.();
    },
    onTouchMove: (e) => {
      const dy = startY.current - e.nativeEvent.pageY;
      const away = dy > CANCEL_SLOP;
      if (away !== cancelled.current) {
        cancelled.current = away;
        setSlidingAway(away);   // one render per flip, not per touch event
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    },
    onPressOut: () => {
      const tooShort = Date.now() - startedAt.current < MIN_HOLD_MS;
      if (cancelled.current || tooShort) onCancel?.();
      else onStop?.();
      cancelled.current = false;
      setSlidingAway(false);
    },
    delayLongPress: 10000,      // never promote to a long press
  } : { onPress: onToggle };

  const active = isRecording && !slidingAway;
  const tint = slidingAway ? theme.colors.danger : color;

  return (
    <View style={s.micWrap}>
      {hold && isRecording && (
        <Text style={[s.hint, {
          color: slidingAway ? theme.colors.danger : theme.colors.textGhost,
        }]}>
          {slidingAway ? tx('room.ui.chatInput.releaseToCancel', 'Release to cancel') : tx('room.ui.chatInput.slideUpToCancel', 'Slide up to cancel')}
        </Text>
      )}
      {hands && (
        // What the button does now, in a small glass pill above it.
        <View pointerEvents="none" style={[s.handsPill, { backgroundColor: theme.colors.bgElevated + 'E6', borderColor: isRecording ? color + '66' : theme.colors.border }]}>
          <View style={[s.handsDot, { backgroundColor: isRecording ? color : theme.colors.textGhost }]} />
          <Text style={[s.handsTxt, { color: isRecording ? theme.colors.textPrimary : theme.colors.textSecondary }]} numberOfLines={1}>
            {isRecording ? tx('room.ui.chatInput.handsOn', 'Listening · each pause sends') : tx('room.ui.chatInput.handsOff', 'Hands-free · tap to start')}
          </Text>
        </View>
      )}
      {hands && isRecording && (
        <RNAnimated.View pointerEvents="none" style={[s.handsRing, {
          borderColor: color,
          opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
          transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
        }]} />
      )}
      <Pressable
        ref={btnRef}
        {...handlers}
        hitSlop={8}
        focusable={false}
        accessibilityRole="button"
        accessibilityLabel={tx('room.ui.chatInput.mic', 'Microphone')}
        accessibilityState={{ busy: !!isRecording }}
        style={[s.micBtn, {
          backgroundColor: active ? tint + '22' : theme.colors.bgElevated,
          borderColor: isRecording ? tint : theme.colors.borderStrong,
        }]}
      >
        {isRecording ? (
          // The real microphone level, drawn on the UI thread (Skia).
          <VoiceWave width={34} height={24} color={tint} />
        ) : (
          <Feather name="mic" size={22} color={hands ? color : theme.colors.textSecondary} />
        )}
      </Pressable>
    </View>
  );
});

/* ── attach chips ──────────────────────────────────────────────────────────
   A plain row, not a horizontal ScrollView: three chips always fit, and the
   ScrollView never scrolled here anyway (the composer's pan gesture claims
   horizontal drags first). If the row ever outgrows the screen, use
   react-native-gesture-handler's ScrollView so it can win the gesture.
   ------------------------------------------------------------------------ */
// A paste that brings the text past this becomes an attached document
// (onLongPaste) instead of a giant message — the way Claude handles it.
const LONG_TEXT = 4000;
const PASTE_JUMP = 1500;

// ONE line that scrolls sideways (it used to wrap to two), padded above too (round 33 M7).
const AttachRow = memo(function AttachRow({ actions, context, theme, spirit }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={[s.attachRow, { flexDirection: 'row' }]}>
      {/* The spirit: tap to ask it (only you see the answer), long-press to
          choose a different one. */}
      {!!spirit && (
        <Pressable
          onPress={spirit.onAsk}
          onLongPress={spirit.onChoose}
          delayLongPress={320}
          accessibilityRole="button"
          accessibilityLabel={spirit.asking
            ? tx('room.ui.chatInput.askingNameTapToStop', 'Asking {{name}}. Tap to stop.', { name: spirit.name })
            : tx('room.ui.chatInput.askNamePrivatelyLongPress', 'Ask {{name}} privately. Long-press to change.', { name: spirit.name })}
          style={({ pressed }) => [
            s.spiritBtn,
            {
              borderColor: spirit.asking ? (spirit.color || theme.colors.llm) : theme.colors.border,
              backgroundColor: spirit.asking ? `${spirit.color || theme.colors.llm}22` : theme.colors.bgElevated,
            },
            pressed && { opacity: 0.7 },
          ]}
        >
          <AssistantAvatar icon={spirit.icon || 'zap'} color={spirit.color || theme.colors.llm} uri={spirit.uri} size={22} round />
          {spirit.asking && (
            <Text style={[s.chipTxt, { color: spirit.color || theme.colors.llm }]} numberOfLines={1}>
              {spirit.name}
            </Text>
          )}
        </Pressable>
      )}
      {actions.map(a => a.separator ? (
        <View key={a.id} style={[s.attachSep, { backgroundColor: theme.colors.border }]} />
      ) : (
        <Pressable
          key={a.id}
          onPress={() => a.run?.(context)}
          accessibilityRole="button"
          style={({ pressed }) => [
            s.chip,
            {
              backgroundColor: a.ai ? theme.colors.llmSurface : theme.colors.bgElevated,
              borderColor: a.ai ? theme.colors.llm : theme.colors.border,
            },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Feather name={a.icon} size={14} color={a.ai ? theme.colors.llm : theme.colors.textSecondary} />
          <Text style={[s.chipTxt, { color: a.ai ? theme.colors.llm : theme.colors.textSecondary }]}>
            {a.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
});

const NO_SUB = () => () => {};
const IDLE_PHASE = () => 'idle';

/* ── composer ──────────────────────────────────────────────────────────── */
export default function ChatInput({
  mode = 'voice', onModeChange,
  micMode = 'tap',
  langAuto = false,   // round 96: speech to text that detects the language itself — no picker
  isRecording = false,
  onRecordToggle, onRecordStart, onRecordStop, onRecordCancel,
  waveValues,
  inputText = '', onInputChange, onSend, onLongPaste,
  hasAttachments = false,   // photos waiting: sending them alone is allowed
  onAttach, showAttach = false, attachContext,
  placeholder = 'Message…',
  showVoiceSwitch = true,
  accentColor, detectedLang, onLangBadgePress,
  isGenerating = false, onStop,
  editing = null, onCancelEdit,
  spirit,
  voiceNote = null,          // hold the mic for a voice message (round 38 V1)
  focusKey = null,           // round 177: a new value (the room opened) puts the cursor in the field
}) {
  const notePhase = React.useSyncExternalStore(
    voiceNote ? voiceNote.store.subscribe : NO_SUB,
    voiceNote ? () => voiceNote.store.get().phase : IDLE_PHASE,
  );
  const noting = notePhase !== 'idle';
  // Detect a long PASTE (a jump in length, not typing) and hand it off.
  const prevLen = React.useRef(0);
  const lastPaste = React.useRef({ text: '', at: 0 });
  const handleChange = React.useCallback((next) => {
    const jump = next.length - prevLen.current;
    if (onLongPaste && next.length > LONG_TEXT && jump > PASTE_JUMP) {
      // The field reports one paste several times (the text is put back
      // after each): ONE attachment per paste, not one per report — it made
      // four jobs out of one paste.
      const now = Date.now();
      if (!(lastPaste.current.text.length === next.length && now - lastPaste.current.at < 3000)) {
        lastPaste.current = { text: next, at: now };
        onLongPaste(next);
      }
      return;                      // the composer keeps what was there before
    }
    prevLen.current = next.length;
    onInputChange?.(next);
  }, [onInputChange, onLongPaste]);
  React.useEffect(() => { prevLen.current = (inputText || '').length; }, [inputText]);

  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const inputRef = useRef(null);

  // Published by KeyboardInset. Null if this bar is ever used outside one.
  const kbOverlap = useKeyboardOverlapSV();

  const color = accentColor || theme.colors.accent;
  const canSend = !!inputText.trim() || hasAttachments;
  const actions = useMemo(() => resolveInputActions(attachContext || {}), [attachContext]);

  const [inputW, setInputW] = useState(0);
  const [measured, setMeasured] = useState(() => estimateH(inputText, 0));
  const [expanded, setExpanded] = useState(false);

  const baseH = useSharedValue(measured);  // mirror of `measured`
  const sheetH = useSharedValue(0);        // 0 = follow baseH, >0 = drag owns it
  const startH = useSharedValue(0);
  const winHSV = useSharedValue(winH);
  const topSV = useSharedValue(insets.top);

  useEffect(() => { baseH.value = measured; }, [measured, baseH]);
  useEffect(() => { winHSV.value = winH; topSV.value = insets.top; },
    [winH, insets.top, winHSV, topSV]);

  // Whatever is left of the screen once the keyboard and the top inset are
  // gone, minus the bar's own chrome. Derived, so dragging while the keyboard
  // animates can't overshoot into the covered area.
  const maxH = useDerivedValue(() => {
    const covered = kbOverlap ? kbOverlap.value : 0;
    return Math.max(COLLAPSED_MAX, winHSV.value - topSV.value - covered - CHROME - 72);
  });

  // An expanded sheet must shrink when the keyboard comes up, or the buttons
  // sit underneath it.
  useDerivedValue(() => {
    if (sheetH.value > maxH.value) sheetH.value = withSpring(maxH.value, SPRING);
  });

  /**
   * Floor, not truth: a programmatic value change reports pre-layout metrics
   * on Android and then goes quiet, so we keep the larger of what we measured
   * and what we estimated from the text.
   */
  const applyH = useCallback((h) => {
    setMeasured((prev) => {
      const next = Math.min(COLLAPSED_MAX, Math.max(MIN_H, h));
      return Math.abs(next - prev) < 1 ? prev : next;
    });
  }, []);

  // Empty text is one line, whatever Android reports: clearing the box (send,
  // or leaving edit mode) reported the OLD tall size a frame later — the box
  // shrank, grew back to three lines, and shrank again.
  const textRef = useRef(inputText);
  textRef.current = inputText;
  // One press = one send (round 57), however late the taps arrive.
  const lastPress = useRef(0);
  const sendOnce = useCallback(() => {
    const now = Date.now();
    if (now - lastPress.current < 600) return;
    lastPress.current = now;
    onSend?.();
  }, [onSend]);
  const onContentSize = useCallback((e) => {
    if (!textRef.current) { setMeasured(MIN_H); return; }
    applyH(Math.ceil(e.nativeEvent.contentSize.height));
  }, [applyH]);
  useEffect(() => { if (!inputText) setMeasured(MIN_H); }, [inputText]);

  const onInputLayout = useCallback((e) => {
    const w = e.nativeEvent.layout.width;
    setInputW((prev) => (Math.abs(w - prev) < 2 ? prev : w));
  }, []);

  // Re-seed whenever the text arrives from outside (draft restore, edit) and
  // whenever we learn the real width.
  useEffect(() => {
    if (!inputW) return;
    applyH(Math.max(estimateH(inputText, inputW), MIN_H));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputW, editing?.id]);

  const flagExpanded = useCallback((v) => setExpanded(v), []);

  const collapse = useCallback(() => {
    setExpanded(false);
    sheetH.value = 0;
  }, [sheetH]);

  const pan = useMemo(() => Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .onStart(() => {
      startH.value = sheetH.value > 0 ? sheetH.value : baseH.value;
    })
    .onUpdate((e) => {
      sheetH.value = clamp(startH.value - e.translationY, MIN_H, maxH.value);
    })
    .onEnd((e) => {
      const full = maxH.value;
      const rest = baseH.value;
      const midpoint = (full + rest) / 2;
      const up = e.velocityY < -350 || (e.velocityY < 350 && sheetH.value > midpoint);
      if (up) {
        sheetH.value = withSpring(full, SPRING);
        runOnJS(flagExpanded)(true);
      } else {
        sheetH.value = withSpring(rest, SPRING, (finished) => {
          'worklet';
          if (finished) sheetH.value = 0;
        });
        runOnJS(flagExpanded)(false);
      }
    }),
  [baseH, sheetH, maxH, startH, flagExpanded]);

  const sheetStyle = useAnimatedStyle(() => ({
    height: sheetH.value > 0 ? sheetH.value : baseH.value,
  }));

  // Leaving text mode or losing the keyboard returns to rest — otherwise the
  // sheet stayed full-height over an empty screen.
  useEffect(() => { if (mode !== 'text') collapse(); }, [mode, collapse]);
  // The keyboard closed (back gesture, tap outside): the input lets go of
  // focus too. Left focused, a later touch in a scrolling child — the code of
  // an approval card, a code block — made Android bring the keyboard back.
  useEffect(() => {
    // Not when the app is going to the background: Android hides the keyboard
    // then, and blurring here made it vanish again right after coming back.
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (AppState.currentState !== 'active') return;
      // Just back in the foreground: Android hides and re-shows the keyboard
      // on its own; blurring now made it hide for good (the flicker).
      if (Date.now() - resumedAt() < 1200) return;
      collapse(); inputRef.current?.blur?.();
    });
    return () => sub.remove();
  }, [collapse]);

  // Round 177: opening a room on a computer, the cursor is in the field — unless another field
  // (a search, a sheet) already has it.
  useEffect(() => {
    if (!focusKey || Platform.OS !== 'web') return undefined;
    const at = setTimeout(() => {
      const busy = typeof document !== 'undefined' && document.activeElement
        && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName || '')
        && document.activeElement !== inputRef.current;
      if (!busy) inputRef.current?.focus?.();
    }, 220);
    return () => clearTimeout(at);
  }, [focusKey]);

  const switchToText = useCallback(() => {
    onModeChange?.('text');
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [onModeChange]);

  useEffect(() => {
    if (editing) {
      onModeChange?.('text');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);

  const scrolls = expanded || measured >= COLLAPSED_MAX;

  return (
    <View style={{ backgroundColor: theme.colors.bgBase }}>
      {!!editing && (
        <View style={[s.banner, {
          backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border,
        }]}>
          <Feather name="edit-3" size={13} color={theme.colors.accent} />
          <View style={{ flex: 1 }}>
            <Text style={[s.bannerTitle, { color: theme.colors.accent }]}>{tx('room.ui.chatInput.editingMessage', 'Editing message')}</Text>
            <Text style={[s.bannerBody, { color: theme.colors.textGhost }]} numberOfLines={1}>
              {editing.originalText}
            </Text>
          </View>
          <Pressable onPress={onCancelEdit} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx('room.ui.chatInput.cancelEdit', 'Stop editing')}>
            <Feather name="x" size={16} color={theme.colors.textSecondary} />
          </Pressable>
        </View>
      )}

      {showAttach && <AttachRow actions={actions} context={attachContext} theme={theme} spirit={spirit} />}

      <View style={[s.bar, { borderTopColor: theme.colors.border }]}>
        {mode === 'text' && (
          <GestureDetector gesture={pan}>
            <View style={s.grabZone}>
              <View style={[s.grab, { backgroundColor: theme.colors.borderStrong }]} />
            </View>
          </GestureDetector>
        )}

        {mode === 'text' ? (
          <View style={s.row}>
            {notePhase === 'review' ? (
              <Pressable style={[s.circleBtn, { backgroundColor: theme.colors.bgElevated }]} onPress={voiceNote.redo}
                accessibilityLabel={tx('room.voiceNote.redo', 'Record again')}>
                <Feather name="rotate-ccw" size={17} color={theme.colors.textSecondary} />
              </Pressable>
            ) : noting ? null : <Pressable
              style={[s.circleBtn, {
                backgroundColor: (showAttach || expanded)
                  ? theme.colors.accentMuted : theme.colors.bgElevated,
              }]}
              onPress={expanded ? collapse : onAttach}
              accessibilityRole="button"
              accessibilityLabel={expanded ? tx('room.ui.chatInput.collapse', 'Make the message box smaller') : showAttach ? tx('room.ui.chatInput.closeAttach', 'Close the attachments') : tx('room.ui.chatInput.attach', 'Attach')}
            >
              <Feather
                name={expanded ? 'chevron-down' : showAttach ? 'x' : 'plus'}
                size={18}
                color={(showAttach || expanded) ? theme.colors.accent : theme.colors.textSecondary}
              />
            </Pressable>}

            {/* The field stays exactly where it is while a voice message records
                (rounds 47–48): unmounting it, or moving it away, made the keyboard
                close and reopen. The recording bar is laid OVER it. */}
            <View style={s.inputSlot}>
            <Reanimated.View
              onLayout={onInputLayout}
              style={[s.inputWrap, {
                backgroundColor: theme.colors.bgInput,
                borderColor: theme.colors.border,
              }, sheetStyle, noting && { opacity: 0 }]}
              pointerEvents={noting ? 'none' : 'auto'}
            >
              <TextInput
                ref={inputRef}
                style={[s.input, { color: theme.colors.textPrimary }]}
                value={inputText}
                onChangeText={handleChange}
                onContentSizeChange={onContentSize}
                placeholder={placeholder}
                placeholderTextColor={theme.colors.textGhost}
                multiline
                scrollEnabled={scrolls}
                textAlignVertical="top"
                maxLength={LONG_TEXT * 4}
                blurOnSubmit={false}
                returnKeyType="default"
                onKeyPress={Platform.OS === 'web' ? (e) => {
                  // The web (round 77, asked for): Enter starts a new line — on a phone's browser it had sent
                  // half-written messages; Shift+Enter (or Ctrl/⌘+Enter) sends. Typing with an input method
                  // (Japanese, Chinese…) keeps Enter for choosing the word.
                  const ne = e.nativeEvent || {};
                  if (ne.key === 'Enter' && (ne.shiftKey || ne.ctrlKey || ne.metaKey) && !ne.isComposing && !ne.altKey) {
                    e.preventDefault?.();
                    sendOnce();
                  }
                } : undefined}
              />
            </Reanimated.View>
            {noting && <View style={[StyleSheet.absoluteFill, s.noteOver]}><VoiceNoteBar note={voiceNote} theme={theme} color={color} /></View>}
            </View>

            {/* Working, and you typed: Send (it reads it at its next step); empty: Stop (round 38 V3). */}
            {notePhase === 'locked' || notePhase === 'stopping' ? (
              <Pressable
                style={[s.circleBtn, { backgroundColor: color }]}
                onPress={voiceNote.finish}
                disabled={notePhase === 'stopping'}
                accessibilityLabel={tx('room.voiceNote.stop', 'Stop recording')}
              >
                {notePhase === 'stopping' ? <ActivityIndicator size="small" color="#fff" /> : <View style={[s.stopSquare, { backgroundColor: '#fff' }]} />}
              </Pressable>
            ) : notePhase === 'review' ? (
              <Pressable
                style={[s.circleBtn, { backgroundColor: color }]}
                onPress={voiceNote.sendReview}
                accessibilityLabel={tx('room.voiceNote.send', 'Send voice message')}
              >
                <Feather name="arrow-up" size={18} color="#fff" />
              </Pressable>
            ) : isGenerating && !canSend && !noting ? (
              <Pressable
                style={[s.circleBtn, {
                  backgroundColor: theme.colors.danger + '22',
                  borderWidth: 1, borderColor: theme.colors.danger,
                }]}
                onPress={onStop}
                accessibilityLabel={tx('room.ui.chatInput.stopGenerating', 'Stop generating')}
              >
                <View style={[s.stopSquare, { backgroundColor: theme.colors.danger }]} />
              </Pressable>
            ) : (canSend || editing) && !noting ? (
              <Pressable
                style={[s.circleBtn, { backgroundColor: canSend ? color : theme.colors.bgElevated }]}
                onPress={sendOnce}
                disabled={!canSend}
                accessibilityRole="button"
                accessibilityLabel={editing ? tx('room.ui.chatInput.saveEdit', 'Save the change') : tx('room.ui.chatInput.send', 'Send')}
                accessibilityState={{ disabled: !canSend }}
              >
                <Feather
                  name={editing ? 'check' : 'arrow-up'}
                  size={18}
                  color={canSend ? '#fff' : theme.colors.textGhost}
                />
              </Pressable>
            ) : showVoiceSwitch ? (
              // Empty input: one button, not two. Send takes its place as soon
              // as there is something to send. Tap → voice mode; hold → a
              // voice message (round 38 V1).
              voiceNote ? (
                <HoldMic note={voiceNote} theme={theme} color={color}
                  onTap={() => { Keyboard.dismiss(); onModeChange?.('voice'); }} />
              ) : <Pressable
                style={[s.circleBtn, { backgroundColor: theme.colors.bgElevated }]}
                onPress={() => { Keyboard.dismiss(); onModeChange?.('voice'); }}
                accessibilityRole="button"
                accessibilityLabel={tx('room.ui.chatInput.voiceMode', 'Voice mode')}
              >
                <Feather name="mic" size={18} color={color} />
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={s.row}>
            {/* Round 96: a speech to text that hears every language needs no language picked. */}
            {langAuto ? <View style={s.circleBtn} /> : <LangButton lang={detectedLang} onPress={onLangBadgePress} theme={theme} />}

            <View style={s.micSlot}>
              <MicButton
                mode={micMode}
                isRecording={isRecording}
                waveValues={waveValues}
                onToggle={onRecordToggle}
                onStart={onRecordStart}
                onStop={onRecordStop}
                onCancel={onRecordCancel}
                accentColor={color}
                theme={theme}
              />
            </View>

            <Pressable
              style={[s.circleBtn, { backgroundColor: theme.colors.bgElevated }]}
              onPress={switchToText}
              accessibilityRole="button"
              accessibilityLabel={tx('room.ui.chatInput.typeInstead', 'Type instead')}
            >
              <Feather name="type" size={17} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  spiritBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 160,
    borderWidth: 1, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 5, marginRight: 2,
  },
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 10, marginBottom: 6,
    paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 12, borderWidth: 1,
  },
  bannerTitle: { fontSize: 11, fontWeight: '700' },
  bannerBody: { fontSize: 12, marginTop: 1 },

  attachRow: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 8, gap: 8, alignItems: 'center' },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 7,
    borderRadius: 999, borderWidth: 1,
  },
  chipTxt: { fontSize: 12, fontWeight: '600' },
  attachSep: { width: StyleSheet.hairlineWidth, height: 20, marginHorizontal: 2 },

  // No fixed height: the input decides. Equal padding top and bottom.
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
  },
  // Absolute, so the grabber overlays the top of the bar instead of adding
  // layout height above the row and unbalancing the padding.
  grabZone: {
    position: 'absolute', top: 0, left: 0, right: 0,
    height: 16, alignItems: 'center', paddingTop: 3, zIndex: 2,
  },
  grab: { width: 32, height: 3, borderRadius: 2, opacity: 0.6 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',       
    gap: 8,
    minHeight: ROW_H,
  },
  circleBtn: {
    width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  stopSquare: { width: 12, height: 12, borderRadius: 3 },

  inputSlot: { flex: 1, flexDirection: 'row' },
  noteOver: { flexDirection: 'row', alignItems: 'flex-end' },
  inputWrap: {
    flex: 1, borderRadius: 20, borderWidth: 1,
    justifyContent: 'center', overflow: 'hidden',
    minHeight: MIN_H,
  },
  input: {
    flex: 1, width: '100%',
    paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10,
    fontSize: 15, lineHeight: LINE_H,
  },

  micSlot: { flex: 1, alignItems: 'center' },
  micWrap: { alignItems: 'center' },
  micBtn: {
    width: 48, height: 48, borderRadius: 24, borderWidth: 1.5,
    alignItems: 'center', justifyContent: 'center',
  },
  hint: {
    position: 'absolute', bottom: 54, alignSelf: 'center',
    fontSize: 10, width: 160, textAlign: 'center',
  },
  // Round 96: hands-free — a glass pill above the mic saying what it does, and a breathing ring.
  handsPill: {
    position: 'absolute', bottom: 56, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
  },
  handsDot: { width: 6, height: 6, borderRadius: 3 },
  handsTxt: { fontSize: 11, fontWeight: '600', maxWidth: 200 },
  handsRing: { position: 'absolute', top: 0, width: 48, height: 48, borderRadius: 24, borderWidth: 2 },
  waveRow: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 28 },
  waveBar: { width: 3.5, borderRadius: 2 },

  langFlag: { fontSize: 16 },
});
