/**
 * RoomSearchLayer — search results, absolutely over the normal lists.
 *
 * Mounted lazily on the first search and then never unmounted, only hidden
 * with `display: 'none'`. Two reasons:
 *  - closing search is instant: no remount, no row re-measure.
 *  - the lists underneath are untouched, so they keep their scroll offset.
 *    Filtering the main list in place sent it back to the top every time.
 *
 * `display` rather than opacity: a transparent list still lays out and still
 * draws, which is exactly the cost we're avoiding.
 *
 * One list, two row kinds. Rooms and message hits are the same height and the
 * same shape (see MessageHitCard), so this is a flat list with section
 * headers rather than two stacked lists — which means one scroll, and message
 * hits that don't sit below a screenful of dead space.
 *
 * The empty placeholder only shows while there is genuinely nothing: as soon
 * as message hits land, they replace it.
 */
import { t as tx } from '../../i18n';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, ScrollView } from 'react-native';
import Skeleton from '../ui/Skeleton';
import EntityBubble from './EntityBubble';
import { SectionDivider } from './EntityBar';

const groupOf = (e) => (e.type === 'assistant' ? 0 : e.type === 'server' ? 2 : 1);
/** Matching entities in the bar's order, a divider where the kind changes. */
function withDividers(list) {
  const sorted = list.slice().sort((a, b) => groupOf(a) - groupOf(b));
  const out = [];
  sorted.forEach((e, i) => {
    if (i && groupOf(e) !== groupOf(sorted[i - 1])) out.push({ key: `div:${i}`, divider: true });
    out.push({ key: e.id, e });
  });
  return out;
}
import Feather from '@expo/vector-icons/Feather';

import { useTheme } from '../../theme';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import { ROOM_CARD_H, SEP_H, BAR_H } from '../../features/rooms/constants';
import RoomCard from './RoomCard';
import MessageHitCard from './MessageHitCard';
import RoomsListEmpty from './RoomsListEmpty';
import AssistantSearch from './AssistantSearch';
import { ServerSearch, AppSearch } from './DirectorySearch';

const ROW_H = ROOM_CARD_H + SEP_H;
const HEAD_H = 34;
const ACTION_H = 52;

const RoomSearchLayer = memo(function RoomSearchLayer({
  visible, query, rooms = [], hits, loading,
  onSearchMessages, onOpenRoom, onLongPressRoom, onOpenHit,
  bottomInset = 0, style,
  entities = [], onSelectEntity,   // assistants (later contacts, servers) matching the query
  assistants = false, onOpenAssistant = null,   // round 42 R1: the Rooms / Assistants switch
  onOpenServer = null,                           // round 43 U5: Servers and Apps too
}) {
  const theme = useTheme();
  const [mode, setMode] = useState('rooms');   // 'rooms' | 'assistants' | 'servers' | 'apps'
  const { s: rs } = useRoomsStyles();
  const c = theme.colors;

  // Lazy first mount: costs nothing until the user searches once.
  const everShown = useRef(visible);
  if (visible) everShown.current = true;

  const listRef = useRef(null);

  // A new query starts at the top. Leaving search doesn't need a reset — the
  // layer is about to be hidden anyway.
  useEffect(() => {
    if (visible) listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [visible, query]);

  /**
   * Flattened rows. Building this array is cheap next to rendering, and it
   * keeps getItemLayout honest: every entry declares its own height.
   */
  const data = useMemo(() => {
    const out = [];
    const hasHits = Array.isArray(hits) && hits.length > 0;
    const searched = hits !== null && hits !== undefined;

    if (rooms.length) {
      // Only label the section when there's a second one to distinguish it from.
      if (hasHits) out.push({ _t: 'head', id: 'h:rooms', label: tx('home.ui.roomSearchLayer.conversations', 'Rooms'), h: HEAD_H });
      for (const r of rooms) out.push({ _t: 'room', id: `r:${r.id}`, room: r, h: ROW_H });
    }

    if (hasHits) {
      out.push({ _t: 'head', id: 'h:msgs', label: tx('home.ui.roomSearchLayer.messages', 'Messages'), h: HEAD_H });
      for (const m of hits) out.push({ _t: 'hit', id: `m:${m.id}`, hit: m, h: ROW_H });
    }

    // The "search in messages" affordance, until it has been used.
    if (!searched && !loading) {
      out.push({ _t: 'action', id: 'a:search', h: ACTION_H });
    }
    // Round 96: the shape of the messages coming (cards like the found ones), not a spinner.
    if (loading) out.push({ _t: 'loading', id: 'a:loading', h: ROW_H * 3 });

    // Nothing anywhere — and we've already looked in messages.
    if (!rooms.length && searched && !hasHits && !loading) {
      out.push({ _t: 'empty', id: 'a:empty', h: 0 });
    }
    return out;
  }, [rooms, hits, loading]);

  const renderItem = useCallback(({ item }) => {
    switch (item._t) {
      case 'room':
        return <RoomCard room={item.room} onPress={onOpenRoom} onLongPress={onLongPressRoom} />;
      case 'hit':
        return <MessageHitCard hit={item.hit} query={query} onPress={onOpenHit} />;
      case 'head':
        return (
          <View style={[s.head, { height: HEAD_H }]}>
            <Text style={[s.headTxt, { color: c.textGhost }]}>{item.label.toUpperCase()}</Text>
          </View>
        );
      case 'action':
        return (
          <Pressable
            onPress={onSearchMessages}
            style={({ pressed }) => [s.action, { height: ACTION_H }, pressed && { opacity: 0.6 }]}
          >
            <Feather name="search" size={15} color={c.accent} />
            <Text style={[s.actionTxt, { color: c.accent }]}>{tx('home.ui.roomSearchLayer.searchInMessages', 'Search in messages')}</Text>
          </Pressable>
        );
      case 'loading':
        return (
          <View style={{ height: ROW_H * 3 }}>
            <Skeleton.Rows rows={3} rowH={ROOM_CARD_H} gap={SEP_H} avatar={48} />
          </View>
        );
      case 'empty':
        return <RoomsListEmpty hasQuery isGuest={false} />;
      default:
        return null;
    }
  }, [query, onOpenRoom, onLongPressRoom, onOpenHit, onSearchMessages, c]);

  const keyExtractor = useCallback(item => item.id, []);

  // Heights come off the items themselves, so mixed row kinds still get a
  // correct offset and the list can jump without measuring.
  const getItemLayout = useCallback((rows, index) => {
    let offset = 0;
    for (let i = 0; i < index; i += 1) offset += rows[i].h;
    return { length: rows[index].h, offset, index };
  }, []);

  const separator = useCallback(() => <View style={rs.sep} />, [rs]);

  const contentStyle = useMemo(
    () => ({ paddingBottom: bottomInset + BAR_H + 8 }),
    [bottomInset]
  );

  if (!everShown.current) return null;

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: c.bgBase }, style, !visible && s.hidden]}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      {/* What to look for (round 42 R1 → round 43 U5): shown as soon as search
          opens — chats, assistants, servers, apps (the last three never above
          the maturity you allow). */}
      {assistants && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={s.modes}>
          {[['rooms', 'message-square', tx('rooms.searchModeChats', 'Chats')], ['assistants', 'zap', tx('rooms.searchModeAssistants', 'Assistants')],
            ['servers', 'hash', tx('rooms.searchModeServers', 'Servers')], ['apps', 'box', tx('rooms.searchModeApps', 'Apps')]].map(([id, icon, label]) => {
            const on = mode === id;
            return (
              <Pressable key={id} onPress={() => setMode(id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={[s.mode, { backgroundColor: on ? c.accent : c.bgElevated }]}>
                <Feather name={icon} size={13} color={on ? c.bgBase : c.textSecondary} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: on ? c.bgBase : c.textSecondary }}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {assistants && mode === 'servers' ? (
        <ServerSearch query={query} bottomInset={bottomInset} onOpenServer={onOpenServer} />
      ) : assistants && mode === 'apps' ? (
        <AppSearch query={query} bottomInset={bottomInset} />
      ) : assistants && mode === 'assistants' ? (
        <AssistantSearch query={query} bottomInset={bottomInset} onOpen={(a) => onOpenAssistant?.(a)} />
      ) : !String(query || '').trim() ? (
        <Text style={[s.empty, { color: c.textGhost }]}>{tx('rooms.searchChatsHint', 'Type to find chats, people and messages.')}</Text>
      ) : (
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={entities.length ? undefined : getItemLayout}
        ItemSeparatorComponent={separator}
        // Matching assistants first: the search layer covers the entity bar,
        // so the bar's own filtering was never visible while typing.
        // The entity bar, copied (round 35 P8): the same bubbles in the same
        // row, its sections (assistants · people · servers) parted by the
        // bar's divider — no titles.
        ListHeaderComponent={entities.length ? (
          <View style={{ height: BAR_H }}>
            <FlatList
              horizontal
              data={withDividers(entities)}
              keyExtractor={e => e.key}
              keyboardShouldPersistTaps="handled"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={rs.barScroll}
              renderItem={({ item }) => (item.divider
                ? <SectionDivider color={theme.colors.borderStrong || theme.colors.border} />
                : <EntityBubble entity={item.e} onPress={onSelectEntity} />)}
            />
          </View>
        ) : null}
        contentContainerStyle={contentStyle}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
        removeClippedSubviews
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
      />
      )}
    </View>
  );
});

const s = StyleSheet.create({
  hidden: { display: 'none' },
  empty: { fontSize: 13, padding: 16, textAlign: 'center' },
  modes: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 8 },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 14, borderRadius: 16 },
  head: { justifyContent: 'flex-end', paddingHorizontal: 14, paddingBottom: 6 },
  headTxt: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionTxt: { fontSize: 13, fontWeight: '600' },
});

export default RoomSearchLayer;
