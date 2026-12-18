/**
 * Karaoke transcript. One Text per cue (so the active line can be scrolled
 * to), and word-level highlighting inside the active line only.
 *
 * Re-render budget per position tick:
 *   - TranscriptFollow: only when the active SENTENCE changes (activeIndex).
 *   - ActiveLine: only when the active WORD changes (selector returns an index).
 *   - Word: only the one leaving and the one arriving.
 *
 * Styling rule: the active line is bold as a whole, and words only change
 * color/background. Changing weight per word would re-wrap the line on every
 * word and make the transcript twitch.
 */
import React, { memo, useEffect, useRef, useCallback, useMemo } from 'react';
import { ScrollView, Text, Pressable, StyleSheet, View } from 'react-native';
import { useSelector } from 'react-redux';
import { useTheme } from '../../theme';
import { wordCues, wordAt } from '../../utils/wordCues';
import { hexToRgba } from '../../utils/colors';

const Word = memo(function Word({ text, state, wordStyles, onPress }) {
  return <Text style={wordStyles[state]} onPress={onPress}>{text}</Text>;
});

const ActiveLine = memo(function ActiveLine({ cue, s, wordStyles, onSeek }) {
  const words = useMemo(() => wordCues([cue]), [cue]);
  const index = useSelector(st => wordAt(words, st.player.positionMillis));

  if (!words.length) return <Text style={[s.line, s.lineActive]}>{cue.text}</Text>;

  return (
    <Text style={[s.line, s.lineActive]}>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <Word
            text={w.text}
            state={i < index ? 'past' : i === index ? 'active' : 'future'}
            wordStyles={wordStyles}
            onPress={onSeek ? () => onSeek(Math.round(w.startMillis)) : undefined}
          />
          {i < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </Text>
  );
});

const CueLine = memo(function CueLine({ cue, active, s, wordStyles, onPress, onSeek, onLayout }) {
  return (
    <Pressable onPress={onPress} onLayout={onLayout}>
      {active ? (
        <ActiveLine cue={cue} s={s} wordStyles={wordStyles} onSeek={onSeek} />
      ) : (
        <Text style={s.line}>{cue.text}</Text>
      )}
    </Pressable>
  );
});

function TranscriptFollow({ cues, activeIndex, accent, onSeekToCue, maxHeight = 220, viewHeight = null, follow = true }) {
  const seen = viewHeight || maxHeight;   // the part on screen (the rest may be clipped)
  const theme = useTheme();
  const s = useMemo(() => styles(theme), [theme]);
  const scroller = useRef(null);
  const offsets = useRef([]);

  const tint = accent || theme.colors.accent;
  const wordStyles = useMemo(() => {
    const isHex = typeof tint === 'string' && tint.startsWith('#');
    return {
      past: { color: tint },
      active: {
        color: tint,
        ...(isHex ? { backgroundColor: hexToRgba(tint, 22) } : null),
      },
      future: { color: theme.colors.textSecondary },
    };
  }, [tint, theme]);

  // Active line about a third down, so the next line stays visible.
  useEffect(() => {
    if (!follow || activeIndex < 0) return;
    const y = offsets.current[activeIndex];
    if (y == null) return;
    scroller.current?.scrollTo({ y: Math.max(0, y - seen / 3), animated: true });
  }, [activeIndex, follow, seen]);

  // Stable per-index handlers, so inactive CueLines never re-render.
  const handlers = useRef([]);
  const seekRef = useRef(onSeekToCue);
  seekRef.current = onSeekToCue;

  const handlersFor = useCallback((i, cue) => {
    let h = handlers.current[i];
    if (!h || h.cue !== cue) {
      h = {
        cue,
        onLayout: (e) => { offsets.current[i] = e.nativeEvent.layout.y; },
        onPress: () => seekRef.current?.(cue.startMillis, i),
      };
      handlers.current[i] = h;
    }
    return h;
  }, []);

  const onSeekWord = useCallback((ms) => seekRef.current?.(ms), []);

  if (!cues?.length) return null;

  return (
    <ScrollView
      ref={scroller}
      style={[s.wrap, { height: maxHeight }]}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={64}
    >
      {cues.map((cue, i) => {
        const h = handlersFor(i, cue);
        const active = i === activeIndex;
        return (
          <CueLine
            key={i}
            cue={cue}
            active={active}
            s={s}
            wordStyles={wordStyles}
            onLayout={h.onLayout}
            onPress={h.onPress}
            onSeek={active ? onSeekWord : undefined}
          />
        );
      })}
      <View style={{ height: 8 }} />
    </ScrollView>
  );
}

function styles(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    wrap: { alignSelf: 'stretch' },
    content: { gap: 8, paddingVertical: 4 },
    line: { fontSize: 15, lineHeight: 23, color: c.textGhost },
    lineActive: { fontWeight: '600' },
  });
}

export default memo(TranscriptFollow);
