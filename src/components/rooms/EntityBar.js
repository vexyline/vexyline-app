import React, { useCallback, useEffect, useRef, memo, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import EntityReorderStrip from './EntityReorderStrip';
import { reorderContacts } from '../../store/slices/contactsSlice';
import { View, Text, Pressable, FlatList, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import Animated from 'react-native-reanimated';
import { useT } from '../../i18n/useT';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import EntityBubble, { createSelectedStore } from './EntityBubble';
import { BAR_H } from '../../features/rooms/constants';

/**
 * Contacts, assistants and servers. Always mounted in every mode: unmounting it
 * removed its height from the layout and shifted the whole list.
 *
 * It doesn't animate itself. The parent block translates; the header's drag
 * moves that block.
 *
 * A WINDOWED horizontal list, not a ScrollView: with many contacts the
 * ScrollView laid out (and kept measured) every bubble, which is what made
 * the first sideways swipe stutter. Bubbles are a fixed 54 + 8 wide, so
 * getItemLayout is exact and no measurement pass is needed. The bar owns its
 * touches — no gesture wrapper (see the history in the previous version).
 */
const ITEM_W = 54;          // s.bubbleWrap width (its spacing included — no list gap, round 52)
const DIVIDER_W = 22;       // the separator's touch strip
const FOLD = 4;             // a long section shows this many, then "+N"

// Which sections are open, across screens and visits (folded by default when long).
const openSections = new Map();   // section id → true (open) | false (folded)
// How many a folded section shows (round 48): "+N" shows 5 more each time, not everything.
const shownCounts = new Map();   // section id → count
const MORE_STEP = 5;

/**
 * SECTIONS (round 33 E6): assistants · people · servers — in a server:
 * members · spaces. A long section shows its first few and a "+N" bubble;
 * the SEPARATOR after a section folds it (slide left, or tap) and opens it
 * (slide right), so the next section is always a short swipe away.
 */
const Separator = memo(function Separator({ sectionId, folded, onFold, color }) {
  const fold = useCallback((v) => onFold(sectionId, v), [onFold, sectionId]);
  const gesture = useMemo(() => Gesture.Exclusive(
    Gesture.Pan().activeOffsetX([-10, 10]).failOffsetY([-12, 12]).onEnd((e) => {
      if (e.translationX < -12) runOnJS(fold)(true);
      else if (e.translationX > 12) runOnJS(fold)(false);
    }),
    Gesture.Tap().onEnd(() => { runOnJS(fold)(!folded); }),
  ), [fold, folded]);
  return (
    <GestureDetector gesture={gesture}>
      <View style={sepSt.hit} collapsable={false} accessibilityRole="button" accessibilityState={{ expanded: !folded }}>
        <SectionDivider color={color} folded={folded} foldable />
      </View>
    </GestureDetector>
  );
});

/**
 * The line between sections (round 35 P9): a fading hairline with, when the
 * section before it folds, a small round knob showing which way it goes.
 */
export const SectionDivider = memo(function SectionDivider({ color, folded = false, foldable = false }) {
  return (
    <View style={sepSt.col} pointerEvents="none">
      <View style={[sepSt.fadeTop, { backgroundColor: color }]} />
      {foldable ? (
        <View style={[sepSt.knob, { borderColor: color }]}>
          <Feather name={folded ? 'chevron-right' : 'chevron-left'} size={11} color={color} />
        </View>
      ) : <View style={[sepSt.dot, { backgroundColor: color }]} />}
      <View style={[sepSt.fadeBottom, { backgroundColor: color }]} />
    </View>
  );
});
const sepSt = StyleSheet.create({
  hit: { width: 22, height: 54, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  col: { width: 22, height: 54, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', gap: 3 },
  fadeTop: { width: StyleSheet.hairlineWidth * 2, height: 12, borderRadius: 1, opacity: 0.45 },
  fadeBottom: { width: StyleSheet.hairlineWidth * 2, height: 12, borderRadius: 1, opacity: 0.45 },
  knob: { width: 18, height: 18, borderRadius: 9, borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, opacity: 0.6 },
});

function EntityBar({ contacts, servers, sections: sectionsProp = null, mode = 'main', selectedId, onSelect, onAdd, gesture, contentStyle, selecting = null, reorderItems = null, onReorder = null, onStartSelect, onToggleSelect }) {
  const { s, theme } = useRoomsStyles();
  const t = useT();
  const listRef = useRef(null);

  // SELECTING WAS SLOW: `selectedId` was in renderItem, so a tap re-rendered
  // every bubble — and the ring only showed once the list had swapped (a
  // transition). Now the ring moves on the tap itself (two bubbles), and the
  // list swap follows.
  const selectedStore = useMemo(() => createSelectedStore(selectedId), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Also on a MODE change (round 36 B2): tapping a server set the store to it
  // while the prop stayed null (in server mode nothing is "selected"), so
  // back in the main bar the server still showed the ring.
  useEffect(() => { selectedStore.set(selectedId); }, [selectedId, mode, selectedStore]);
  // Long-press an entity: SELECTION mode (the parent holds it: `selecting`
  // is the Set of picked ids, null outside it) — pick, drag to reorder.
  const dispatch = useDispatch();
  const reordering = !!selecting;
  const startReorder = useCallback((e) => onStartSelect?.(e), [onStartSelect]);
  const scrollX = useRef(0);
  const onBarScroll = useCallback((e) => { scrollX.current = e.nativeEvent.contentOffset.x; }, []);
  // Folding a section near the end shortens the list: scrolled past the new
  // end, it showed blank space — bring the last bubble back to the edge (P5).
  const viewW = useRef(0);
  const onListLayout = useCallback((e) => { viewW.current = e.nativeEvent.layout.width; }, []);
  const onListSize = useCallback((w) => {
    const max = Math.max(0, w - viewW.current);
    if (viewW.current && scrollX.current > max + 1) { listRef.current?.scrollToOffset({ offset: max, animated: false }); scrollX.current = max; }
  }, []);
  // Entering / leaving a server shows ANOTHER list: it starts at its start, still
  // — the old offset made it scroll by itself to its new end (round 40 N2).
  const lastMode = useRef(mode);
  useEffect(() => {
    if (lastMode.current === mode) return;
    lastMode.current = mode;
    scrollX.current = 0;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [mode]);
  const saveOrder = useCallback((ids) => (onReorder ? onReorder(ids) : dispatch(reorderContacts(ids))), [dispatch, onReorder]);
  const [, bump] = React.useState(0);
  const onFold = useCallback((id, folded) => { openSections.set(id, !folded); if (folded) shownCounts.delete(id); bump(n => n + 1); }, []);
  const onMore = useCallback((id, total) => {
    const next = (shownCounts.get(id) || FOLD) + MORE_STEP;
    if (next >= total) { openSections.set(id, true); shownCounts.delete(id); } else shownCounts.set(id, next);
    bump(n => n + 1);
  }, []);

  const select = useCallback((e) => {
    // A server's member only opens their profile — never the selected ring (round 38 B7).
    // No ring for a member, nor for a server: tapping a server ENTERS it (round 42 H3).
    if (e?.type !== 'member' && !(e?.type === 'server' && e.instanceId)) selectedStore.set(selectedStore.get() === e.id ? null : e.id);
    onSelect(e);
  }, [onSelect, selectedStore]);

  const sections = useMemo(() => (sectionsProp || [
    { id: 'contacts', items: contacts || [] },
    { id: 'servers', items: (servers || []).map(sv => ({ ...sv, type: 'server' })) },
  ]).filter(x => x.items.length), [sectionsProp, contacts, servers]);
  // One flat list of rows: the add button, then each section (folded or
  // not), a separator between sections.
  const isFolded = (sec) => (openSections.has(sec.id) ? !openSections.get(sec.id) : sec.items.length > FOLD + 1);
  const items = onAdd ? [{ key: 'add', kind: 'add' }] : [];   // no add circle when nothing may be added (round 40 N1)
  sections.forEach((sec, k) => {
    if (k > 0) {
      const prev = sections[k - 1];
      items.push({ key: `sep:${prev.id}`, kind: 'divider', sectionId: prev.id, folded: isFolded(prev), foldable: prev.items.length > FOLD + 1 });
    }
    const folded = isFolded(sec);
    // The selected one always shows, even in a folded section.
    const limit = shownCounts.get(sec.id) || FOLD;
    const shown = folded ? sec.items.filter((e, i) => i < limit || e.id === selectedId) : sec.items;
    shown.forEach(e => items.push({ key: e.id, kind: 'entity', entity: e }));
    if (folded && sec.items.length > shown.length) items.push({ key: `more:${sec.id}`, kind: 'more', sectionId: sec.id, n: sec.items.length - shown.length, total: sec.items.length });
  });

  const renderItem = useCallback(({ item }) => {
    if (item.kind === 'add') {
      return (
        <Pressable
          style={s.bubbleWrap}
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={t('rooms.addContacts', 'Add')}
        >
          <View style={[s.bubbleAvatar, s.addBubble]}>
            <Feather name="plus" size={18} color={theme.colors.textGhost} />
          </View>
          <Text style={s.bubbleName}>{t('rooms.addContacts', 'Add')}</Text>
        </Pressable>
      );
    }
    if (item.kind === 'divider') {
      return item.foldable
        ? <Separator sectionId={item.sectionId} folded={item.folded} onFold={onFold} color={theme.colors.borderStrong || theme.colors.border} />
        : <SectionDivider color={theme.colors.borderStrong || theme.colors.border} />;
    }
    if (item.kind === 'more') {
      return (
        <Pressable style={s.bubbleWrap} onPress={() => onMore(item.sectionId, item.total)} accessibilityRole="button"
          accessibilityLabel={t('rooms.showMore', 'Show {{n}} more', { n: item.n })}>
          <View style={[s.bubbleAvatar, { backgroundColor: theme.colors.bgElevated, borderWidth: 1, borderColor: theme.colors.border }]}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: theme.colors.textSecondary }}>{`+${item.n}`}</Text>
          </View>
          <Text style={s.bubbleName} numberOfLines={1}> </Text>
        </Pressable>
      );
    }
    return (
      <EntityBubble
        entity={item.entity}
        selectedStore={selectedStore}
        onPress={select}
        onLongPress={item.entity.type === 'member' || item.entity.type === 'space' ? undefined : startReorder}
      />
    );
  }, [s, theme, t, onAdd, select, selectedStore, startReorder, onFold, onMore]);

  // Exact, so the list never measures: every row is one of two known widths.
  const getItemLayout = useCallback((data, index) => {
    let offset = 0;
    for (let i = 0; i < index; i++) offset += data[i].kind === 'divider' ? DIVIDER_W : ITEM_W;
    const length = data[index]?.kind === 'divider' ? DIVIDER_W : ITEM_W;   // 'more' is a bubble wide
    return { length, offset, index };
  }, []);

  return (
    <View style={s.wrap}>
      <Animated.View style={[s.content, contentStyle]}>
        <View style={s.barClip}>
          <View style={s.bar} collapsable={false}>
            {reordering ? (
              <EntityReorderStrip contacts={reorderItems || contacts} itemW={ITEM_W} selectedIds={selecting} onToggle={onToggleSelect} onOrder={saveOrder}
                theme={theme} contentStyle={s.barScroll} height={BAR_H} startX={scrollX.current} leading={ITEM_W} />
            ) : (
            <FlatList
              // A new list per mode: switching into a server used to keep the
              // old scroll offset past the new content — a blank bar until a
              // touch (round 33 S1).
              key={mode}
              ref={listRef}
              data={items}
              extraData={selectedId}
              horizontal
              keyExtractor={i => i.key}
              renderItem={renderItem}
              getItemLayout={getItemLayout}
              // Round 156 ("only 3 out of 8 servers … I have to enter some server and exit"): the bar drew its
              // first 8 rows (add, assistants, people, a divider, 3 servers) and, on the web and desktop, not the
              // rest until it was mounted again. It is short — long sections fold to a few and "+N" — so every
              // row is drawn at once.
              initialNumToRender={Math.max(items.length, 8)}
              maxToRenderPerBatch={Math.max(items.length, 8)}
              windowSize={21}
              updateCellsBatchingPeriod={40}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.barScroll}
              keyboardShouldPersistTaps="handled"
              directionalLockEnabled
              decelerationRate="fast"
              overScrollMode="never"
              bounces={false}
              // Where it is scrolled: the reorder mode opens at the same place.
              onScroll={onBarScroll}
              scrollEventThrottle={64}
              onLayout={onListLayout}
              onContentSizeChange={onListSize}
            />
            )}
          </View>
        </View>
        <View style={[s.rule, { backgroundColor: theme.colors.border }]} />
      </Animated.View>
    </View>
  );
}

export default memo(EntityBar);
