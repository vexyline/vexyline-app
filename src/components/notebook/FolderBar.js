/**
 * The Notebook's folder strip — a TREE you walk: at the top, + and the top
 * folders; inside a folder, its path first (‹ back to the parent, the
 * folder highlighted) and then its subfolders. Tapping a folder opens it
 * (the list shows its entries); tapping the open one goes back up.
 * Long-press → rename, move, who can see it, delete. Always shown (even with
 * no folders: the + is how you make the first one).
 */
import React, { memo, useMemo } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { childrenOf, pathOf } from '../../features/notebook/folderTree';

/**
 * Search mode (round 56): `query` — no +; with words, every folder at any depth whose name
 * matches, flat (its path as a hint); without, the tree as usual.
 */
function FolderBar({ folders, counts, selectedId, onSelect, onAdd, onLongPress, theme, tr, query = null }) {
  const c = theme.colors;
  const path = useMemo(() => pathOf(folders, selectedId), [folders, selectedId]);
  const here = path[path.length - 1] || null;
  const q = String(query || '').trim().toLowerCase();
  const matching = useMemo(() => (q ? folders.filter(f => String(f.name || '').toLowerCase().includes(q)) : null), [folders, q]);
  const kids = useMemo(() => matching || childrenOf(folders, here?.id || null), [folders, here, matching]);
  const Chip = ({ f, on, sub }) => (
    <Pressable
      onPress={() => onSelect(on ? (f.parentId || null) : f.id)}
      onLongPress={() => onLongPress(f)}
      style={({ pressed }) => [st.chip, {
        borderColor: on ? c.accent : c.border,
        backgroundColor: on ? c.accentMuted : c.bgElevated,
      }, pressed && { opacity: 0.8 }]}
      accessibilityRole="button" accessibilityState={{ selected: on }}
    >
      <Feather name={on ? 'folder-minus' : sub ? 'folder-plus' : 'folder'} size={15} color={on ? c.accent : c.textSecondary} />
      <Text style={[st.name, { color: on ? c.accent : c.textPrimary }]} numberOfLines={1}>{f.name}</Text>
      <Text style={[st.count, { color: c.textGhost }]}>{counts[f.id] || 0}</Text>
      {!!f.access && <Feather name="lock" size={11} color={c.textGhost} />}
    </Pressable>
  );
  // Round 159: no folders yet → a plain row, so the hint WRAPS (in the scrolling strip it ran past the edge).
  if (!matching && !here && !kids.length && onAdd) {
    return (
      <View style={[st.wrap, st.row, st.flat]}>
        <Pressable onPress={onAdd} style={({ pressed }) => [st.add, { borderColor: c.border }, pressed && { opacity: 0.7 }]}
          accessibilityRole="button" accessibilityLabel={tr('notebook.folders.new', 'New folder')}>
          <Feather name="plus" size={18} color={c.textSecondary} />
        </Pressable>
        <Pressable onPress={onAdd} hitSlop={6} style={st.hint}><Text style={{ color: c.textGhost, fontSize: 13 }}>{tr('notebook.folders.hint', 'Folders keep your work in order — tap + to make one')}</Text></Pressable>
      </View>
    );
  }
  return (
    <View style={st.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.row} keyboardShouldPersistTaps="handled">
        {matching ? null : here ? (
          <Pressable onPress={() => onSelect(here.parentId || null)} hitSlop={6} style={({ pressed }) => [st.back, { borderColor: c.border }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button" accessibilityLabel={tr('notebook.folders.up', 'Up one folder')}>
            <Feather name="chevron-left" size={18} color={c.textSecondary} />
          </Pressable>
        ) : onAdd ? (
          <Pressable onPress={onAdd} style={({ pressed }) => [st.add, { borderColor: c.border }, pressed && { opacity: 0.7 }]}
            accessibilityLabel={tr('notebook.folders.new', 'New folder')}>
            <Feather name="plus" size={18} color={c.textSecondary} />
          </Pressable>
        ) : null}
        {/* The way here: parents as small crumbs, the open folder as a chip. */}
        {!matching && path.slice(0, -1).map(p => (
          <Pressable key={p.id} onPress={() => onSelect(p.id)} hitSlop={4} style={st.crumb}>
            <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{p.name}</Text>
            <Feather name="chevron-right" size={13} color={c.textGhost} />
          </Pressable>
        ))}
        {!matching && !!here && <Chip f={here} on />}
        {!matching && !!here && kids.length > 0 && <View style={[st.sep, { backgroundColor: c.border }]} />}
        {kids.map(f => <Chip key={f.id} f={f} sub={!!here} on={!!matching && f.id === selectedId} />)}
        {matching && !matching.length && (
          <Text style={{ color: c.textGhost, fontSize: 13 }}>{tr('notebook.folders.noMatch', 'No folder with "{{q}}"', { q: query })}</Text>
        )}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { paddingVertical: 6 },
  row: { gap: 8, paddingHorizontal: 16, alignItems: 'center' },
  flat: { flexDirection: 'row' },
  hint: { flex: 1, minWidth: 0 },
  add: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  back: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: 2, maxWidth: 120 },
  sep: { width: StyleSheet.hairlineWidth, height: 22, marginHorizontal: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, maxWidth: 200 },
  name: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  count: { fontSize: 12, fontVariant: ['tabular-nums'] },
});

export default memo(FolderBar);
