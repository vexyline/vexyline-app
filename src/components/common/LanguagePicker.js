import { t as tx } from '../../i18n';
import React, { useState, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, Pressable, FlatList, TextInput,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';

import { LANGUAGES } from '../../constants/languages';
import { useTheme } from '../../theme';
import BottomSheet from '../ui/BottomSheet';

const ITEM_HEIGHT = 62; // paddingVertical 14 * 2 + ~34 content

function LanguageItem({ item, isSelected, onPress, theme }) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.item,
        isSelected && { backgroundColor: theme.colors.accentMuted },
        pressed && { backgroundColor: theme.colors.bgElevated },
      ]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${item.name}, ${item.nativeName}`}
    >
      <Text style={styles.flag}>{item.flag}</Text>
      <View style={styles.itemContent}>
        <Text
          style={[
            styles.itemName,
            { color: isSelected ? theme.colors.accent : theme.colors.textPrimary },
          ]}
          numberOfLines={1}
        >
          {item.name}
        </Text>
        <Text style={[styles.itemNative, { color: theme.colors.textSecondary }]} numberOfLines={1}>
          {item.nativeName}
        </Text>
      </View>
      {isSelected && (
        <Feather name="check" size={17} color={theme.colors.accent} />
      )}
    </Pressable>
  );
}

const MemoItem = React.memo(LanguageItem, (prev, next) =>
  prev.isSelected === next.isSelected && prev.item.code === next.item.code
);

export default function LanguagePicker({
  visible,
  selected,
  onSelect,
  onClose,
  title = 'Select language',
}) {
  const theme = useTheme();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      l =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName?.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q),
    );
  }, [search]);

  const handleSelect = useCallback((code) => {
    onSelect(code);
    setSearch('');
  }, [onSelect]);

  const handleClose = useCallback(() => {
    setSearch('');
    onClose();
  }, [onClose]);

  const keyExtractor = useCallback((item) => item.code, []);

  const getItemLayout = useCallback((_, index) => ({
    length: ITEM_HEIGHT,
    offset: ITEM_HEIGHT * index,
    index,
  }), []);

  const renderItem = useCallback(({ item }) => (
    <MemoItem
      item={item}
      isSelected={item.code === selected}
      onPress={() => handleSelect(item.code)}
      theme={theme}
    />
  ), [selected, handleSelect, theme]);

  const ItemSeparator = useCallback(() => (
    <View style={[styles.separator, { backgroundColor: theme.colors.border, marginLeft: 66 }]} />
  ), [theme.colors.border]);

  const header = (
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>{title}</Text>
      <Pressable onPress={handleClose} hitSlop={10} accessibilityLabel={tx('common.ui.languagePicker.close', 'Close')}>
        <Feather name="x" size={20} color={theme.colors.textSecondary} />
      </Pressable>
    </View>
  );

  const skeleton = (
    <View style={styles.skeletonWrap}>
      {[...Array(7)].map((_, i) => (
        <View
          key={i}
          style={[styles.skeletonRow, { opacity: 1 - i * 0.1 }]}
        >
          <View style={[styles.skeletonFlag, { backgroundColor: theme.colors.bgElevated }]} />
          <View style={styles.skeletonText}>
            <View style={[styles.skeletonLine, { width: 120, backgroundColor: theme.colors.bgElevated }]} />
            <View style={[styles.skeletonLine, { width: 80, backgroundColor: theme.colors.bgElevated, marginTop: 5 }]} />
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      snapTo={0.6}
      expandable
      header={header}
      skeleton={skeleton}
      handleVisible
      dismissOnBackdrop
    >
      {() => (
        <View style={styles.bodyWrap}>
          {/* Search */}
          <View style={[styles.searchWrap, { backgroundColor: theme.colors.bgInput, borderColor: theme.colors.border }]}>
            <Feather name="search" size={15} color={theme.colors.textSecondary} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: theme.colors.textPrimary }]}
              value={search}
              onChangeText={setSearch}
              placeholder={tx('common.ui.languagePicker.search', 'Search…')}
              placeholderTextColor={theme.colors.textGhost}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel={tx('common.ui.languagePicker.searchLanguages', 'Search languages')}
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel={tx('common.ui.languagePicker.clearSearch', 'Clear search')}>
                <Feather name="x-circle" size={15} color={theme.colors.textSecondary} />
              </Pressable>
            )}
          </View>

          {/* Language list */}
          <FlatList
            data={filtered}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            getItemLayout={getItemLayout}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={ItemSeparator}
            initialNumToRender={18}
            maxToRenderPerBatch={20}
            windowSize={5}
            removeClippedSubviews
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
                  No languages match "{search}"
                </Text>
              </View>
            }
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // Header (rendered in BottomSheet's drag area)
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 14,
    borderBottomWidth: 0.5,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },

  // Body content (rendered after contentReady)
  bodyWrap: { flex: 1 },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    marginHorizontal: 16,
    marginVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    height: 42,
  },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    fontSize: 15,
    padding: 0,
    height: 42,
  },

  // List items
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 14,
    height: ITEM_HEIGHT,
  },
  flag: { fontSize: 22, width: 32, textAlign: 'center' },
  itemContent: { flex: 1 },
  itemName: { fontSize: 15, fontWeight: '500' },
  itemNative: { fontSize: 12, marginTop: 2 },
  separator: { height: 0.5 },

  // Empty state
  empty: { paddingVertical: 48, alignItems: 'center' },
  emptyText: { fontSize: 14 },

  // Skeleton rows
  skeletonWrap: { paddingHorizontal: 20, paddingTop: 16, gap: 0 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  skeletonFlag: { width: 32, height: 28, borderRadius: 6 },
  skeletonText: { flex: 1 },
  skeletonLine: { height: 12, borderRadius: 6 },
});
