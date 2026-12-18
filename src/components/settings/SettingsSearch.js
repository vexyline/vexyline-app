/**
 * Search in Settings (round 58): the same search bar as Rooms and the Library.
 * The settings stay on screen while you type; the search runs from the button
 * or the keyboard's search key, and then follows what you type. Local, in the
 * app's language and in English (features/settings/settingsSearch).
 */
import React, { memo, useMemo } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, Keyboard } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { barStyles, PillButton } from '../chrome/BarKit';
import { SETTINGS_INDEX } from '../../generated/settingsIndex';
import { searchSettings, whereOf } from '../../features/settings/settingsSearch';

export const SettingsSearchBar = memo(function SettingsSearchBar({ theme, tr, query, onQuery, onRun, onClose }) {
  const b = barStyles(theme);
  const c = theme.colors;
  return (
    <View style={b.bar}>
      {/* Closing the search puts the keyboard away too (round 68). */}
      <PillButton theme={theme} icon="chevron-left" label={tr('common.back', 'Back')} onPress={() => { Keyboard.dismiss(); onClose?.(); }} />
      <View style={b.field}>
        <Feather name="search" size={15} color={c.textGhost} />
        <TextInput
          autoFocus
          value={query}
          onChangeText={onQuery}
          onSubmitEditing={onRun}
          placeholder={tr('settings.search.placeholder', 'Search settings')}
          placeholderTextColor={c.textGhost}
          selectionColor={c.accent}
          style={b.input}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          underlineColorAndroid="transparent"
        />
        {!!query && (
          <Pressable onPress={() => onQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.clear', 'Clear')}>
            <Feather name="x" size={16} color={c.textSecondary} />
          </Pressable>
        )}
      </View>
      <PillButton theme={theme} icon="arrow-right" label={tr('settings.search.run', 'Search')} onPress={onRun} disabled={!query.trim()} />
    </View>
  );
});

export const SettingsSearchResults = memo(function SettingsSearchResults({ theme, tr, query, scope, onOpen, bottomInset = 0 }) {
  const c = theme.colors;
  const results = useMemo(() => searchSettings(query, SETTINGS_INDEX, { t: tr, scope }), [query, scope, tr]);
  if (!results.length) {
    return (
      <View style={[st.empty, { paddingBottom: bottomInset }]}>
        <Feather name="search" size={28} color={c.textGhost} />
        <Text style={[st.emptyText, { color: c.textSecondary }]}>{tr('settings.search.none', 'No setting matches “{{q}}”', { q: query.trim() })}</Text>
      </View>
    );
  }
  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 16, paddingBottom: bottomInset + 16 }}>
      <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
        {results.map(({ entry }, i) => {
          const where = whereOf(entry, tr);
          const hint = entry.hint ? tr(entry.hint[0], entry.hint[1]) : '';
          return (
            <Pressable key={entry.id} onPress={() => onOpen(entry)} accessibilityRole="button"
              style={({ pressed }) => [st.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }, pressed && { backgroundColor: c.bgBase }]}>
              <View style={[st.icon, { backgroundColor: c.bgBase }]}>
                <Feather name={entry.icon || 'settings'} size={16} color={c.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{tr(entry.title[0], entry.title[1])}</Text>
                {!!(where || hint) && (
                  <Text style={[st.sub, { color: c.textSecondary }]} numberOfLines={1}>{where || hint}</Text>
                )}
              </View>
              <Feather name="chevron-right" size={16} color={c.textGhost} />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
});

const st = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  icon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '600' },
  sub: { fontSize: 12.5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 40 },
  emptyText: { fontSize: 14, textAlign: 'center' },
});
