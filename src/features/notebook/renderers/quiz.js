/**
 * Quiz: content.questions[] of { question, options[], correctIndex }.
 *
 * Answers stay hidden until tapped. The original painted correctIndex in the
 * accent colour on mount, which gave every answer away before you'd read the
 * question.
 */
import React, { memo, useCallback, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { bodyStyles } from './styles';

export const normalize = (artifact) => {
  const content = artifact.contentJson ?? artifact.content;
  const questions = Array.isArray(content?.questions) ? content.questions : null;
  return { questions, isEmpty: !questions?.length };
};

export const Body = memo(function QuizBody({ data, theme, accent, tr }) {
  const s = bodyStyles(theme);
  const { questions } = data;
  const [revealed, setRevealed] = useState(() => new Set());

  const toggle = useCallback((key) => {
    setRevealed(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);

  const allShown = revealed.size === questions.length;
  const toggleAll = useCallback(() => {
    setRevealed(prev =>
      prev.size === questions.length ? new Set() : new Set(questions.map((q, i) => q.id ?? i))
    );
  }, [questions]);

  return (
    <View style={s.block}>
      <Pressable onPress={toggleAll} hitSlop={8} style={s.revealAll} accessibilityRole="button">
        <Feather name={allShown ? 'eye-off' : 'eye'} size={13} color={accent} />
        <Text style={[s.revealAllText, { color: accent }]}>
          {allShown ? tr('notebook.quiz.hideAll', "Hide all answers") : tr('notebook.quiz.revealAll', "Show all answers")}
        </Text>
      </Pressable>

      {questions.map((q, i) => {
        const key = q.id ?? i;
        const shown = revealed.has(key);
        return (
          <Pressable
            key={key}
            onPress={() => toggle(key)}
            style={({ pressed }) => [s.qCard, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityState={{ expanded: shown }}
            accessibilityLabel={q.question}
          >
            <View style={s.qHead}>
              <Text style={[s.qNum, { color: accent }]}>{i + 1}</Text>
              <Text style={s.qText} selectable>{q.question}</Text>
            </View>

            {q.options?.map((opt, j) => {
              const correct = shown && j === q.correctIndex;
              return (
                <View key={j} style={[s.option, correct && { backgroundColor: `${accent}1A` }]}>
                  <Text style={[s.optionLetter, correct && { color: accent }]}>
                    {String.fromCharCode(65 + j)}
                  </Text>
                  <Text
                    style={[s.optionText, correct && { color: accent, fontWeight: '600' }]}
                    selectable
                  >
                    {opt}
                  </Text>
                  {correct && <Feather name="check" size={14} color={accent} />}
                </View>
              );
            })}

            {!shown && <Text style={s.qHint}>{tr('notebook.quiz.reveal', "Show answer")}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
});

export const toPlainText = (data) =>
  (data.questions || [])
    .map((q, i) => {
      const opts = (q.options || [])
        .map((o, j) => `${String.fromCharCode(65 + j)}. ${o}${j === q.correctIndex ? ' ✓' : ''}`)
        .join('\n');
      return `${i + 1}. ${q.question}${opts ? `\n${opts}` : ''}`;
    })
    .join('\n\n');
