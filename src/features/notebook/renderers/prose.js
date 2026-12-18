/**
 * Prose: summary, notes, transcript. Also the fallback for any type whose
 * payload didn't come through in the expected shape.
 */
import React, { memo } from 'react';
import { View } from 'react-native';
import { bodyStyles } from './styles';
import LongText from './LongText';

export const normalize = (artifact) => {
  const content = artifact.contentJson ?? artifact.content;
  const text = typeof content === 'string' ? content : (content?.text || '');
  return { text, isEmpty: !text.trim() };
};

/**
 * The SAME renderer as assistant messages (MessageContent): markdown
 * headings, lists, quotes, tables with horizontal scroll, fenced code with
 * copy, and selectable text. Artifacts used to have their own approximate
 * renderer, so a table or a code block looked different here.
 */
export const Prose = memo(function Prose({ text, theme }) {
  const s = bodyStyles(theme);
  if (!String(text || '').trim()) return null;
  return (
    <View style={s.block}>
      {/* LongText: the same renderer as messages, paged so a long document
          opens instantly instead of laying out thousands of paragraphs. */}
      <LongText text={text} theme={theme} style={s.para} />
    </View>
  );
});

export const Body = memo(function ProseBody({ data, theme }) {
  return <Prose text={data.text} theme={theme} />;
});

export const toPlainText = (data) => data.text || '';
