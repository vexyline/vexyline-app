/** Vocabulary: content.words[] of { word, translation, example? }. */
import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { bodyStyles } from './styles';

export const normalize = (artifact) => {
  const content = artifact.contentJson ?? artifact.content;
  const words = Array.isArray(content?.words) ? content.words : null;
  return { words, isEmpty: !words?.length };
};

export const Body = memo(function WordsBody({ data, theme, accent }) {
  const s = bodyStyles(theme);
  return (
    <View style={s.block}>
      {data.words.map((w, i) => (
        <View key={w.id || `${w.word}-${i}`} style={s.wordCard}>
          <Text style={[s.word, { color: accent }]} selectable>{w.word}</Text>
          <Text style={s.translation} selectable>{w.translation}</Text>
          {!!w.example && <Text style={s.example} selectable>{w.example}</Text>}
        </View>
      ))}
    </View>
  );
});

export const toPlainText = (data) =>
  (data.words || [])
    .map(w => [w.word, w.translation].filter(Boolean).join(' — ') + (w.example ? `\n${w.example}` : ''))
    .join('\n\n');
