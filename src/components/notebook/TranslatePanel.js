/**
 * Round 177 — Translate, inside the entry's ⋯ sheet (and opened by the 🌐 on its info line): the
 * original and the translations already made, to switch between them; under them every language, with a
 * search, to translate into. The language list is IN the sheet — no second sheet over the first.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { getLanguage } from '../../constants/languages';
import { languageChoices, translationsOf } from '../../features/notebook/entryTranslation';
import { currentLocale } from '../../i18n';

export default function TranslatePanel({ theme, tr, artifact, viewLang, translating, onShow, onTranslate }) {
  const c = theme.colors;
  const s = styles(theme);
  const [q, setQ] = useState('');
  const have = translationsOf(artifact).map((x) => x.lang);
  const choices = useMemo(() => languageChoices(q, have, currentLocale()), [q, have.join('|')]);   // eslint-disable-line react-hooks/exhaustive-deps
  const pct = translating?.total ? Math.round((translating.done / translating.total) * 100) : 0;
  const row = (key, { flag, label, hint, on, busy, onPress }) => (
    <Pressable key={key} onPress={onPress}
      style={({ pressed }) => [s.row, pressed && s.rowPressed]} accessibilityRole="button" accessibilityState={{ selected: !!on, busy: !!busy }}>
      <Text style={s.flag}>{flag}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.label, on && { color: c.accent, fontWeight: '700' }]} numberOfLines={1}>{label}</Text>
        {!!hint && <Text style={s.hint} numberOfLines={1}>{hint}</Text>}
      </View>
      {busy ? (
        <View style={s.busy}><ActivityIndicator size="small" color={c.accent} /><Text style={s.pct}>{`${pct}%`}</Text></View>
      ) : on ? <Feather name="check" size={17} color={c.accent} /> : null}
    </Pressable>
  );
  return (
    <View style={{ gap: 10 }}>
      {have.length > 0 && (
        <View style={s.group}>
          {row('original', { flag: '📄', label: tr('notebook.translate.original', 'Original'), on: !viewLang, onPress: () => onShow(null) })}
          {have.map((lang) => {
            const l = getLanguage(lang);
            return row(`have-${lang}`, { flag: l.flag, label: l.name, hint: l.nativeName && l.nativeName !== l.name ? l.nativeName : null, on: viewLang === lang && translating?.lang !== lang, busy: translating?.lang === lang, onPress: () => onShow(lang) });
          })}
        </View>
      )}
      <View style={[s.search, { borderColor: c.border, backgroundColor: c.bgBase }]}>
        <Feather name="globe" size={16} color={c.textGhost} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('notebook.translate.to', 'Translate to…')} placeholderTextColor={c.textGhost}
          style={[s.input, { color: c.textPrimary }]} autoCorrect={false} autoCapitalize="none" accessibilityLabel={tr('notebook.translate.search', 'Search languages')} />
        {!!q && <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel={tr('common.clear', 'Clear')}><Feather name="x" size={15} color={c.textGhost} /></Pressable>}
      </View>
      <View style={s.group}>
        {choices.length ? choices.map((l) => row(`to-${l.code}`, {
          flag: l.flag, label: l.name, hint: l.nativeName && l.nativeName !== l.name ? l.nativeName : null,
          busy: translating?.lang === l.code, onPress: () => onTranslate(l.code),
        })) : (
          <Text style={[s.hint, { padding: 16 }]}>{tr('notebook.translate.noMatch', 'No language by that name')}</Text>
        )}
      </View>
    </View>
  );
}

function styles(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    group: { borderRadius: 14, backgroundColor: c.bgBase, overflow: 'hidden' },
    row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
    rowPressed: { backgroundColor: c.bgElevated },
    flag: { fontSize: 18, width: 24, textAlign: 'center' },
    label: { fontSize: 15, color: c.textPrimary },
    hint: { fontSize: 12.5, color: c.textGhost, marginTop: 1 },
    busy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    pct: { fontSize: 12, color: c.textSecondary, fontVariant: ['tabular-nums'] },
    search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14 },
    input: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: 0 },
  });
}
