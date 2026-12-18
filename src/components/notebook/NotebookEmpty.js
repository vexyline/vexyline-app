import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

/** No artifacts at all. */
export function NotebookEmpty({ theme, tr, bottomInset = 0 }) {
  const s = makeStyles(theme);
  return (
    <View style={[s.empty, { paddingBottom: bottomInset }]}>
      <View style={s.icon}>
        <Feather name="book" size={32} color={theme.colors.textGhost} />
      </View>
      <Text style={s.title}>{tr('notebook.empty.title', "Nothing saved yet")}</Text>
      <Text style={s.subtitle}>{tr('notebook.empty.subtitle', "Documents, photos, audio and what assistants write for you appear here.")}</Text>
    </View>
  );
}

/** Artifacts exist, but search or filters hide all of them. Always offers a way back. */
export function NotebookNoMatches({ theme, tr, hasFilters, hasQuery, onClearFilters, onClearQuery, bottomInset = 0 }) {
  const s = makeStyles(theme);
  // Round 95: centred in what is visible, like the empty Library.
  return (
    <View style={[s.noMatch, { paddingBottom: bottomInset }]}>
      <Text style={s.subtitle}>{tr('notebook.noMatches', "Nothing matches your search.")}</Text>
      <View style={s.actions}>
        {hasQuery && (
          <Pressable onPress={onClearQuery} hitSlop={8} accessibilityRole="button">
            <Text style={s.link}>{tr('notebook.clearSearch', 'Clear search')}</Text>
          </Pressable>
        )}
        {hasFilters && (
          <Pressable onPress={onClearFilters} hitSlop={8} accessibilityRole="button">
            <Text style={s.link}>{tr('notebook.filter.clear', 'Clear filters')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styleCache = new WeakMap();
function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) {
    const c = theme.colors;
    const ty = theme.typography;
    s = StyleSheet.create({
      empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 12 },
      icon: {
        width: 72, height: 72, borderRadius: 36, borderWidth: 1, borderColor: c.borderStrong,
        alignItems: 'center', justifyContent: 'center', marginBottom: 4,
      },
      title: { fontSize: ty.sizeLg, fontWeight: ty.weightSemibold, color: c.textPrimary },
      subtitle: { fontSize: ty.sizeSm, color: c.textSecondary, textAlign: 'center', lineHeight: 20 },
      noMatch: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 12 },
      actions: { flexDirection: 'row', gap: 20 },
      link: { fontSize: ty.sizeSm, fontWeight: '600', color: c.accent },
    });
    styleCache.set(theme, s);
  }
  return s;
}
