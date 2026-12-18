/**
 * SpokenText — the playing message's text with the current word highlighted.
 *
 * Mounted only in the bubble whose audio is the current track. The selector
 * returns the word INDEX, not the position, so this re-renders when the
 * highlighted word changes rather than on every 250 ms position tick, and
 * only the two Words whose state changed re-render inside it.
 */
import React, { memo, useMemo } from 'react';
import { Text } from 'react-native';
import { useSelector } from 'react-redux';
import { useTrackCues } from '../../../features/audio/usePlayerState';
import { wordCues, wordAt } from '../../../utils/wordCues';
import { hexToRgba } from '../../../utils/colors';

const Word = memo(function Word({ text, state, styles }) {
  return <Text style={styles[state]}>{text}</Text>;
});

function SpokenText({ fallback, style, accent, dimColor }) {
  const cues = useTrackCues();
  const words = useMemo(() => wordCues(cues), [cues]);
  const index = useSelector(st => wordAt(words, st.player.positionMillis));

  const styles = useMemo(() => {
    const isHex = typeof accent === 'string' && accent.startsWith('#');
    return {
      past: null,
      active: {
        color: accent,
        borderRadius: 3,
        ...(isHex ? { backgroundColor: hexToRgba(accent, 22) } : null),
      },
      future: dimColor ? { color: dimColor } : { opacity: 0.55 },
    };
  }, [accent, dimColor]);

  if (!words.length) return fallback ?? null;

  return (
    <Text style={style}>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <Word
            text={w.text}
            styles={styles}
            state={i < index ? 'past' : i === index ? 'active' : 'future'}
          />
          {i < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </Text>
  );
}

export default memo(SpokenText);
