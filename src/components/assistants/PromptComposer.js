import CharCount from '../ui/CharCount';
import { t as tx } from '../../i18n';
/**
 * Step one of creating an assistant: one free-text description.
 */
import React from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { kindOf } from '../../features/assistants/kinds';
import { assistantStyles } from './styles';

const EXAMPLES = [
  { kind: 'tutor', get text() { return tx('assistant.compose.example_tutor', 'A patient Spanish tutor for a beginner. Corrects my mistakes and remembers what I struggle with.'); } },
  { kind: 'coach', get text() { return tx('assistant.compose.example_coach', 'A nutrition coach that keeps track of what I eat and nudges me toward more protein.'); } },
  { kind: 'companion', get text() { return tx('assistant.compose.example_companion', 'A cheerful friend to talk to in the evenings, who remembers how my week is going.'); } },
  { kind: 'character', get text() { return tx('assistant.compose.example_character', 'A sarcastic detective in 1920s Chicago for a noir mystery roleplay.'); } },
];

const MIN_CHARS = 8;

export default function PromptComposer({
  value, onChange, onSubmit, working, onStop, failed, failedText, status, theme, t,
}) {
  const s = assistantStyles(theme);
  const c = theme.colors;
  const ready = value.trim().length >= MIN_CHARS;

  return (
    <View style={s.section}>
      <Text style={s.title}>
        {t('assistant.compose.title', 'Describe who you want to talk to')}
      </Text>
      <Text style={s.hint}>
        {t('assistant.compose.hint',
          'Say what it does, how it talks, and what it should remember about you. The rest is set up for you, and you can change anything after.')}
      </Text>

      <TextInput
        style={[s.input, s.multiline, s.composeInput]}
        value={value}
        onChangeText={onChange}
        placeholder={t('assistant.compose.placeholder', 'A tutor, a coach, a friend, a character…')}
        placeholderTextColor={c.textGhost}
        multiline
        scrollEnabled
        autoFocus
        maxLength={4000}
        editable={!working}
      />
      <CharCount value={value} max={4000} />

      <View style={s.chipRow}>
        {EXAMPLES.map(ex => (
          <Pressable
            key={ex.kind}
            style={s.chip}
            disabled={working}
            onPress={() => onChange(ex.text)}
          >
            <Feather name={kindOf(ex.kind).icon} size={13} color={c.textSecondary} />
            <Text style={s.chipText}>{kindOf(ex.kind).label}</Text>
          </Pressable>
        ))}
      </View>

      {failed && (
        <Text style={[s.hint, { color: c.danger }]}>
          {failedText || t('assistant.compose.failed', "Couldn't design it. Check your connection or model and try again.")}
        </Text>
      )}

      {working ? (
        <View style={s.workingRow}>
          <ActivityIndicator color={c.accent} />
          <View style={{ flex: 1 }}>
            <Text style={s.workingTxt}>{t('assistant.compose.working', 'Designing your assistant…')}</Text>
            <Text style={s.hint} numberOfLines={2}>
              {status || t('assistant.compose.inNotebook', 'You can leave this screen: it keeps going, and shows in the Library.')}
            </Text>
          </View>
          <Pressable onPress={onStop} hitSlop={10}>
            <Text style={s.link}>{t('common.stop', 'Stop')}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={() => onSubmit(value)}
          disabled={!ready}
          style={[s.primaryBtn, { opacity: ready ? 1 : 0.4 }]}
        >
          <Feather name="zap" size={16} color={c.bgBase} />
          <Text style={s.primaryTxt}>{t('assistant.compose.create', 'Create')}</Text>
        </Pressable>
      )}
    </View>
  );
}
