/**
 * Markdown for artifacts, rendered PROGRESSIVELY.
 *
 * A long document (an imported PDF, a podcast script) is thousands of
 * paragraphs; rendering them all took seconds and made the screen jerky.
 * This renders the first CHUNK_CHARS and appends another chunk per tap, so
 * opening is instant and scrolling stays smooth. The whole text is still
 * copied, shared and indexed — only the view is paged.
 *
 * Chunks break at a paragraph boundary, so nothing is cut mid-sentence.
 */
import { t as tx } from '../../../i18n';
import SelectableText from '../../../components/ui/SelectableText';
import React, { memo, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import MessageContent from '../../../components/room/bubble/MessageContent';
import { bodyStyles } from './styles';
import { useArtifactView } from './viewContext';

const CHUNK_CHARS = 8000;

const cutAt = (text, from, size) => {
  const hard = Math.min(text.length, from + size);
  if (hard >= text.length) return text.length;
  const nl = text.lastIndexOf('\n\n', hard);
  return nl > from + size * 0.5 ? nl : hard;
};

function LongText({ text, theme, style }) {
  const s = bodyStyles(theme);
  const full = String(text || '');
  const [end, setEnd] = useState(() => cutAt(full, 0, CHUNK_CHARS));
  // Markdown renders as separate blocks, and the system can only select
  // inside one block — so "select text" switches this part to one plain,
  // selectable block where a selection can run across lines.
  // "Select" mode is set from the entry's info row (ArtifactViewContext).
  const { selecting: plain, onTextPick } = useArtifactView();
  const shown = useMemo(() => full.slice(0, end), [full, end]);
  const left = full.length - end;

  return (
    <View style={{ gap: 12 }}>
      {plain
        ? <SelectableText text={shown} theme={theme} style={[style || s.para, { lineHeight: 22 }]} onPick={onTextPick} />
        : <MessageContent text={shown} role="assistant" theme={theme} style={style || s.para} codeExpanded />}
      {left > 0 && (
        <Pressable
          onPress={() => setEnd(e => cutAt(full, e, CHUNK_CHARS))}
          style={({ pressed }) => [{
            alignSelf: 'flex-start', borderWidth: 1, borderColor: theme.colors.border,
            borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8,
          }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: theme.colors.accent, fontWeight: '700', fontSize: 13 }}>
            {tx('notebook.ui.longText.showMoreV0KCharacters', 'Show more · {{v0}}k characters left', { v0: Math.round(left / 1000) })}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export default memo(LongText);
