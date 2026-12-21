/**
 * Imported documents. The artifact holds only a preview; the full extracted
 * text is a file (artifact.textUri), read when the viewer opens. Very long
 * documents render their first part — the index covers all of it.
 * Round 147: one that came from a host (another device's, or a shared link) has its text in
 * `content` — shown as itself, not as "could not be displayed in its usual form".
 */
import React, { memo, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { bodyStyles } from './styles';
import { Prose } from './prose';
import { readText } from '../../../services/documents/storage';



export const normalize = (artifact) => ({
  preview: artifact.preview || '',
  textUri: artifact.textUri || null,
  content: typeof artifact.content === 'string' && artifact.content ? artifact.content : null,
  warning: artifact.warning || null,
  needsOcr: !!artifact.needsOcr,
  // Round 178: the words are on the entry's info line just above — said once, not twice.
  meta: [
    artifact.format && artifact.format.toUpperCase(),
    artifact.pages && `${artifact.pages} page${artifact.pages === 1 ? '' : 's'}`,
  ].filter(Boolean).join(' · '),
  isEmpty: !artifact.preview && !artifact.textUri && !artifact.warning && !(typeof artifact.content === 'string' && artifact.content),
});

export const Body = memo(function DocumentBody({ data, theme }) {
  const s = bodyStyles(theme);
  const c = theme.colors;
  const [text, setText] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!data.textUri) { setText(data.content || data.preview); return undefined; }
    readText(data.textUri)
      .then(t => { if (alive) setText(t || data.content || data.preview); })
      .catch(() => { if (alive) setText(data.content || data.preview); });
    return () => { alive = false; };
  }, [data.textUri, data.preview, data.content]);

  return (
    <View style={{ gap: 14 }}>
      {!!data.meta && <Text style={[s.block, { color: c.textGhost, fontSize: 12 }]}>{data.meta}</Text>}
      {!!data.warning && (
        <View style={[s.block, { flexDirection: 'row', gap: 8 }]}>
          <Feather name="alert-triangle" size={15} color={c.warning || c.accent} />
          <Text style={[s.para, { flex: 1, color: c.textSecondary, fontSize: 13 }]}>{data.warning}</Text>
        </View>
      )}
      {text === null
        ? <Text style={[s.block, s.empty]}>…</Text>
        : <Prose text={text} theme={theme} />}
    </View>
  );
});

export const toPlainText = (data) => data.content || data.preview || '';
