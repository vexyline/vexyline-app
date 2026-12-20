/**
 * Pick an assistant: avatar, name, its one-line description, and a search
 * field once the list is long. Used for "Add an assistant" in a room and for
 * choosing the spirit in the composer.
 *
 * Opened only AFTER the sheet that asked for it has closed: two native
 * Modals opening at once left this one behind the other.
 */
import React, { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, FlatList, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import AssistantAvatar from '../assistants/AssistantAvatar';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import { t as tx } from '../../i18n';

const SEARCH_FROM = 6;   // show the field only when it helps

function Row({ item, selected, locked = false, theme, onSelect }) {
  const c = theme.colors;
  const press = useCallback(() => onSelect(item), [onSelect, item]);
  return (
    <Pressable
      onPress={press}
      disabled={locked}
      style={({ pressed }) => [st.row, selected && { backgroundColor: `${c.accent}14` }, locked && { opacity: 0.55 }, pressed && { opacity: 0.7 }]}
    >
      <AssistantAvatar icon={item.avatarIcon || 'zap'} color={item.avatarColor || c.llm} uri={item.avatarUri} size={34} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.name, { color: c.textPrimary }]} numberOfLines={1}>{item.name}</Text>
        {!!item.description && (
          <Text style={[st.desc, { color: c.textGhost }]} numberOfLines={1}>{item.description}</Text>
        )}
      </View>
      {selected && <Feather name="check" size={17} color={c.accent} />}
    </Pressable>
  );
}

/**
 * multiple: tick several, then "Add N" (onConfirm(ids)); `selectedIds` are
 * already chosen (in the room) — shown ticked and not offered again.
 */
function AssistantPickerSheet({ visible, assistants, selectedId, title, subtitle, onSelect, onClose, multiple = false, selectedIds = EMPTY_IDS, onConfirm }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: false });
  const c = theme.colors;
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(() => new Set());
  React.useEffect(() => { if (visible) setPicked(new Set()); }, [visible]);
  const toggle = useCallback((a) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(a.id)) next.delete(a.id); else next.add(a.id);
    return next;
  }), []);

  const data = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (assistants || []).filter(a => !q
      || (a.name || '').toLowerCase().includes(q)
      || (a.description || '').toLowerCase().includes(q));
  }, [assistants, query]);

  const header = useMemo(() => (
    <View style={st.head}>
      <View style={{ flex: 1 }}>
        <Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>
        {!!subtitle && <Text style={[st.sub, { color: c.textGhost }]}>{subtitle}</Text>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10}><Feather name="x" size={19} color={c.textSecondary} /></Pressable>
    </View>
  ), [c, title, subtitle, onClose]);

  const renderItem = useCallback(({ item }) => (multiple
    ? <Row item={item} selected={picked.has(item.id) || selectedIds.includes(item.id)} locked={selectedIds.includes(item.id)} theme={theme} onSelect={toggle} />
    : <Row item={item} selected={item.id === selectedId} theme={theme} onSelect={onSelect} />
  ), [multiple, picked, selectedIds, toggle, selectedId, theme, onSelect]);

  return (
    // Expandable: drag up for the whole list (a long list did not scroll far enough).
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.68} header={header} expandable>
      {(assistants || []).length >= SEARCH_FROM && (
        <View style={[st.search, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
          <Feather name="search" size={15} color={c.textGhost} />
          <TextInput
            style={[st.input, { color: c.textPrimary }]}
            value={query}
            onChangeText={setQuery}
            placeholder={t('rooms.searchAssistants', 'Search assistants')}
            placeholderTextColor={c.textGhost}
          />
          {!!query && <Pressable accessibilityRole="button" accessibilityLabel={tx('common.clear', 'Clear')} onPress={() => setQuery('')} hitSlop={8}><Feather name="x" size={15} color={c.textGhost} /></Pressable>}
        </View>
      )}
      <FlatList
        style={{ flex: 1 }}
        data={data}
        keyExtractor={a => a.id}
        renderItem={renderItem}
        extraData={picked}
        initialNumToRender={10}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: (multiple ? 72 : 16) + insets.bottom }}
        ListEmptyComponent={(
          <Text style={[st.desc, { color: c.textGhost, padding: 16, textAlign: 'center' }]}>
            {t('rooms.noAssistants', 'No assistant matches.')}
          </Text>
        )}
      />
      {multiple && (
        <View style={[st.footer, { borderTopColor: c.border, backgroundColor: c.bgBase }]}>
          <Pressable
            disabled={!picked.size}
            onPress={() => onConfirm?.([...picked])}
            style={[st.addBtn, { backgroundColor: c.accent, opacity: picked.size ? 1 : 0.45 }]}
            accessibilityRole="button"
          >
            <Text style={{ color: c.bgBase, fontWeight: '800' }}>
              {picked.size ? t('rooms.addCount', 'Add {{n}}', { n: picked.size }) : t('rooms.pickSome', 'Pick assistants')}
            </Text>
          </Pressable>
        </View>
      )}
    </BottomSheet>
  );
}

const EMPTY_IDS = [];

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8,
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 40,
  },
  input: { flex: 1, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  name: { fontSize: 15, fontWeight: '600' },
  desc: { fontSize: 12.5, marginTop: 1 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth },
  addBtn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});

export default memo(AssistantPickerSheet);
