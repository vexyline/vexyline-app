/**
 * Notebook bar: title, search, or selection, all on BarKit.
 *
 * Subscribes to the selection store HERE, not in the screen: the count
 * changes on every tap, and re-rendering the screen for it would rebuild
 * every callback on it.
 */
import { t as tx } from '../../i18n';
import React, { memo, useCallback } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

import Logo from '../brand/Logo';
import { LogoOrCall } from '../chrome/CallMark';
import { useAppLock } from '../security/useAppLock';
import { lockNow } from '../../services/security/appLock';
import { PillButton, barStyles, BAR, LOGO_STYLE, LockButton, SpaceMark } from '../chrome/BarKit';
import { useSpace, setSpace } from '../../features/servers/spaceStore';
import { useSelectionActive, useSelectionCount } from '../../features/room/selectionStore';

const NotebookHeader = memo(function NotebookHeader({
  theme, tr, selection,
  hasArtifacts, canFilter, filterCount,
  searching, query, onQuery, onOpenSearch, onCloseSearch,
  onOpenFilters, onDeleteSelected, onShareSelected, onMoveSelected, onNewFolder, mode = 'list', onToggleMode, onSelectionMenu,
}) {
  const lockOn = useAppLock().enabled;   // lock button only when a PIN is set
  const space = useSpace({ now: true });   // server mode: the server where the logo was
  const b = barStyles(theme);
  const s = makeStyles(theme);
  const active = useSelectionActive();
  const count = useSelectionCount();
  const clear = useCallback(() => selection.clear(), [selection]);
  const clearQuery = useCallback(() => onQuery(''), [onQuery]);

  const filterButton = canFilter ? (
    <FilterButton theme={theme} tr={tr} s={s} count={filterCount} onPress={onOpenFilters} />
  ) : null;

  if (active) {
    return (
      <View style={b.bar}>
        <PillButton theme={theme} icon="x" label={tr('common.cancel', "Cancel")} onPress={clear} />
        <Text style={b.count} numberOfLines={1}>
          {tr('notebook.selectedCount', '{{count}} selected', { count })}
        </Text>
        <View style={b.actions}>
          {/* One menu for the selection (move, share, export, delete). */}
          {/* Delete at hand; the rest in the menu. */}
          <PillButton theme={theme} icon="trash-2" tint={theme.colors.danger} label={tr('common.delete', 'Delete')} onPress={onDeleteSelected} />
          <PillButton theme={theme} icon="more-vertical" label={tr('common.more', 'More')} onPress={onSelectionMenu} />
        </View>
      </View>
    );
  }

  if (searching) {
    return (
      <View style={b.bar}>
        <PillButton theme={theme} icon="chevron-left" label={tr('common.back', "Back")} onPress={onCloseSearch} />
        <View style={b.field}>
          <Feather name="search" size={15} color={theme.colors.textGhost} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={onQuery}
            placeholder={tr('notebook.search', "Search")}
            placeholderTextColor={theme.colors.textGhost}
            selectionColor={theme.colors.accent}
            style={b.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            spellCheck={false}
            underlineColorAndroid="transparent"
          />
          {!!query && (
            <Pressable
              onPress={clearQuery}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={tr('common.clear', 'Clear')}
            >
              <Feather name="x" size={16} color={theme.colors.textSecondary} />
            </Pressable>
          )}
        </View>
        {/* Search and filters combine, so the filter stays reachable here. */}
        {filterButton}
      </View>
    );
  }

  return (
    <View style={b.bar}>
      {space ? <SpaceMark theme={theme} space={space} /> : (<>
        <LogoOrCall size={BAR.logo} theme={theme} style={LOGO_STYLE}><Logo size={BAR.logo} theme={theme} style={LOGO_STYLE} /></LogoOrCall>
        <Text style={[b.plainTitle, s.screenTitle]} numberOfLines={1} accessibilityRole="header">
          {tr('notebook.title', 'Library')}
        </Text>
      </>)}
      <View style={b.actions}>
        {!!space && <PillButton theme={theme} icon="x" label={tr('space.exit', 'Leave server mode')} onPress={() => setSpace(null)} />}
        {lockOn && <LockButton theme={theme} onPress={lockNow} />}
        {/* List ↔ graph: a mode of this screen, not another screen. */}
        {!!onToggleMode && hasArtifacts && (
          <PillButton theme={theme} icon={mode === 'graph' ? 'list' : 'git-merge'}
            label={mode === 'graph' ? tx('notebook.mode.list', 'Show as list') : tx('notebook.mode.graph', 'Show as graph')} onPress={onToggleMode} />
        )}
        {filterButton}
        {hasArtifacts && (
          <PillButton theme={theme} icon="search" label={tr('notebook.search', "Search")} onPress={onOpenSearch} />
        )}
      </View>
    </View>
  );
});

export default NotebookHeader;

function FilterButton({ theme, tr, s, count, onPress }) {
  return (
    <View>
      <PillButton
        theme={theme}
        icon="sliders"
        label={count
          ? tr('notebook.filter.titleCount', 'Filters ({{count}})', { count })
          : tr('notebook.filter.title', 'Filters')}
        tint={count ? theme.colors.accent : undefined}
        onPress={onPress}
      />
      {count > 0 && (
        <View pointerEvents="none" style={s.badge}>
          <Text style={s.badgeText}>{count}</Text>
        </View>
      )}
    </View>
  );
}

const styleCache = new WeakMap();
function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) {
    const c = theme.colors;
    s = StyleSheet.create({
      screenTitle: { fontSize: 22, marginLeft: 4 },
      badge: {
        position: 'absolute', top: -2, right: -2,
        minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4,
        backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center',
      },
      badgeText: { fontSize: 10, fontWeight: '700', color: c.bgBase, fontVariant: ['tabular-nums'] },
    });
    styleCache.set(theme, s);
  }
  return s;
}
