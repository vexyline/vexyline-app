/**
 * EDIT A SKILL (round 36 K3) — its title, "When" words, one-line summary,
 * parent (a branch of another skill) and the guidance itself (Markdown).
 * Saved back as the entry's text (services/skills/guides skillMarkdown);
 * assistants read it from the next turn. Built-in skills are copied first
 * ("Make my own").
 */
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, StyleSheet, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { useKeyboardOverlap } from '../../hooks/useKeyboardHeight';
import { useDispatch, useSelector } from 'react-redux';
import { ScreenHeader } from '../../components/chrome/BarKit';
import { instantBack } from '../../features/navigation/instantBack';
import { parseSkill, skillMarkdown, allSkills } from '../../services/skills/guides';
import { patchArtifact, addArtifact } from '../../store/slices/notebookSlice';
import { notify } from '../../ui/notifyStore';
import useScreenInsets from '../../navigation/useScreenInsets';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

export default function SkillEditScreen({ navigation, route }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const insets = useScreenInsets({ tabBar: false });   // a root-stack screen: no tab bar under it (round 43 U9)
  const dispatch = useDispatch();
  const id = route?.params?.artifactId;
  // A NEW skill comes as a draft (round 43 U9): it opens here at once and joins
  // the list only when saved — the list no longer flashes a row first.
  const draft = route?.params?.draft || null;
  const stored = useSelector(st => (st.notebook?.artifacts || []).find(a => a.id === id)) || null;
  const entry = stored || draft;
  const s0 = useMemo(() => parseSkill(entry?.content || '', id), [entry?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [title, setTitle] = useState(s0.title);
  const [when, setWhen] = useState(s0.when.join(', '));
  const [summary, setSummary] = useState(s0.summary);
  const [parent, setParent] = useState(s0.parent || '');
  const [body, setBody] = useState(s0.body);
  const [busy, setBusy] = useState(false);
  // The guidance field (round 38 B4): while typing in it, it is exactly the
  // room above the keyboard and scrolls inside itself — a long text used to
  // grow under the keyboard where nothing could reach it.
  const { height: winH } = useWindowDimensions();
  const [bodyFocus, setBodyFocus] = useState(false);
  const kb = useKeyboardOverlap(winH, bodyFocus);
  const scrollRef = useRef(null);
  const bodyY = useRef(0);
  const HEADER = 64; const FOOTER = 76;
  const bodyH = bodyFocus && kb > 0 ? Math.max(140, winH - kb - insets.top - HEADER - FOOTER - 24) : null;
  // Skills a branch can hang from: the top ones (no parent of their own).
  const parents = useMemo(() => allSkills(entry?.serverId || null).filter(x => !x.parent && x.title !== title).map(x => x.title).slice(0, 40), [entry?.serverId, title]);
  if (!entry) {
    return (
      <View style={[st.fill, { backgroundColor: c.bgBase, paddingTop: insets.top }]}>
        <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} title={t('skills.edit.title', 'Edit skill')} icon="award" />
        <Text style={{ padding: 20, color: c.textGhost }}>{t('skills.edit.gone', 'This skill is not there any more.')}</Text>
      </View>
    );
  }
  const save = () => {
    if (!title.trim()) return;
    setBusy(true);
    const content = skillMarkdown({ title: title.trim(), when: when.split(','), summary: summary.trim(), body, parent: parent.trim() || null });
    if (stored) dispatch(patchArtifact({ id: entry.id, title: title.trim().slice(0, 80), content, updatedAt: new Date().toISOString() }));
    else dispatch(addArtifact({ ...draft, title: title.trim().slice(0, 80), content, updatedAt: new Date().toISOString() }));
    setBusy(false);
    notify({ kind: 'ok', icon: 'check', text: t('skills.edit.saved', 'Skill saved — assistants use it from their next turn') });
    instantBack(navigation);
  };
  const field = [st.input, { color: c.textPrimary, borderColor: c.border }];
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[st.fill, { backgroundColor: c.bgBase, paddingTop: insets.top }]}>
      <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} backLabel={t('common.close', 'Close')}
        title={t('skills.edit.title', 'Edit skill')} subtitle={entry.title} icon="award" />
      <ScrollView ref={scrollRef} contentContainerStyle={[st.body, { paddingBottom: 14 + (bodyFocus ? kb : 0) }]} keyboardShouldPersistTaps="handled">
        <Text style={[st.label, { color: c.textSecondary }]}>{t('skills.edit.name', 'Title')}</Text>
        <TextInput value={title} onChangeText={setTitle} maxLength={80} style={field} />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('skills.edit.when', 'When it applies (words, separated by commas)')}</Text>
        <TextInput value={when} onChangeText={setWhen} placeholder={t('skills.edit.whenPlaceholder', 'invoice, billing, payment')} placeholderTextColor={c.textGhost} style={field} autoCapitalize="none" />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('skills.edit.summary', 'One-line summary')}</Text>
        <TextInput value={summary} onChangeText={setSummary} maxLength={200} style={field} />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('skills.edit.parent', 'Part of (optional)')}</Text>
        <View style={st.chips}>
          {['', ...parents].map(p => {
            const on = (parent || '') === p;
            return (
              <Pressable key={p || 'none'} onPress={() => setParent(p)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: on ? c.accent : c.textSecondary }} numberOfLines={1}>{p || t('skills.edit.noParent', 'A skill of its own')}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[st.label, { color: c.textSecondary }]}>{t('skills.edit.body', 'The guidance (Markdown)')}</Text>
        <TextInput value={body} onChangeText={setBody} multiline textAlignVertical="top" scrollEnabled
          onLayout={(e) => { bodyY.current = e.nativeEvent.layout.y; }}
          onFocus={() => { setBodyFocus(true); setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current - 8), animated: true }), 250); }}
          onBlur={() => setBodyFocus(false)}
          style={[field, st.bodyInput, { fontFamily: theme.typography?.fontFamilyMono }, bodyH ? { height: bodyH, minHeight: 0 } : null]} />
      </ScrollView>
      <View style={[st.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable onPress={save} disabled={busy || !title.trim()} style={[st.cta, { backgroundColor: c.accent, opacity: title.trim() ? 1 : 0.5 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 16 }}>{t('common.save', 'Save')}</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: 20, paddingVertical: 14, gap: 8 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 8 },
  input: { minHeight: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  bodyInput: { minHeight: 260, paddingTop: 12, fontSize: 13.5, lineHeight: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: 1, justifyContent: 'center', maxWidth: 220 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
  cta: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
