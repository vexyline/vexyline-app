/**
 * One info row under every entry's header — the same for documents, photos,
 * audio, summaries: type · date · size (words / duration / dimensions), and
 * small action pills on the right (Select text, Speak for text entries). Round 186: the 🌐 is a bare icon
 * right after the line's text, as on a message bubble (it was a "Translate" pill at the far right).
 * The date appears HERE only; renderers no longer print their own.
 */
import { t as tx } from '../../i18n';
import { formatDate, formatTime, formatNumber } from '../../utils/format';
import React, { memo } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

const fmtDate = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${formatDate(d, { year: !sameYear })}, ${formatTime(d)}`;
};

export function sizeOf(artifact, plainText) {
  if (artifact.type === 'image' && artifact.width && artifact.height) return `${artifact.width}×${artifact.height}`;
  if (artifact.durationMillis) { const sec = Math.round(artifact.durationMillis / 1000); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
  const words = (String(plainText || '').match(/\S+/g) || []).length;
  return words ? `${formatNumber(words)} words` : null;
}

function Pill({ icon, label, on, onPress, theme }) {
  const c = theme.colors;
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: !!on }}
      style={({ pressed }) => [st.pill, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }, pressed && { opacity: 0.7 }]}>
      <Feather name={icon} size={12} color={on ? c.accent : c.textSecondary} />
      <Text style={{ fontSize: 12, fontWeight: '600', color: on ? c.accent : c.textSecondary }}>{label}</Text>
    </Pressable>
  );
}

/** The 🌐 after the info text: grey; the accent while a translation is shown; a small spinner while one is
 *  being made. Its words (the language, the progress) are for screen readers. */
function Globe({ language, theme }) {
  const c = theme.colors;
  return (
    <Pressable onPress={language.onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={language.label}
      accessibilityState={{ selected: !!language.on, busy: !!language.busy }}
      style={({ pressed }) => [st.globe, pressed && { opacity: 0.6 }]}>
      <Feather name="globe" size={12} color={language.on ? c.accent : c.textGhost} />
      {!!language.busy && <ActivityIndicator size={10} color={c.accent} style={st.spin} />}
    </Pressable>
  );
}

function ArtifactMetaRow({ artifact, typeLabel, plainText, theme, selecting, onToggleSelect, onSpeak, hint, language = null }) {
  const c = theme.colors;
  const bits = [typeLabel, fmtDate(artifact.createdAt), sizeOf(artifact, plainText)].filter(Boolean);
  return (
    <View style={st.row}>
      <View style={st.lead}>
        <Text style={[st.meta, { color: c.textGhost }]} numberOfLines={2}>
          {bits.join(' · ')}{hint ? `\n${hint}` : ''}
        </Text>
        {/* Round 177: 🌐 — translate the entry, or switch between its translations and the original. */}
        {!!language && <Globe language={language} theme={theme} />}
      </View>
      <View style={st.pills}>
        {!!onSpeak && <Pill theme={theme} icon="volume-2" label={tx('notebook.ui.artifactMetaRow.speak', 'Speak')} onPress={onSpeak} />}
        {!!onToggleSelect && <Pill theme={theme} icon="type" label={selecting ? tx('notebook.ui.artifactMetaRow.selecting', 'Selecting') : tx('notebook.ui.artifactMetaRow.select', 'Select')} on={selecting} onPress={onToggleSelect} />}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10 },
  lead: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  meta: { flexShrink: 1, fontSize: 12, lineHeight: 17 },
  globe: { flexDirection: 'row', alignItems: 'center', height: 17, paddingLeft: 4 },
  spin: { marginLeft: 2, transform: [{ scale: 0.6 }] },
  pills: { flexDirection: 'row', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
});

export default memo(ArtifactMetaRow);
