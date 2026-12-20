import React, { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import FastList, { listProps } from '../ui/FastList';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';
import { ROOM_CARD_H, SEP_H, GUEST_STRIP_H, BAR_H } from '../../features/rooms/constants';
import { useScreenInsets, LIST_END_GAP } from '../../navigation/useScreenInsets';
import { HEADER_H } from '../../features/rooms/roomsStyles';
import RoomCard from './RoomCard';
import { RoomSelectionContext } from '../../features/rooms/roomSelectionStore';
import RoomsListEmpty from './RoomsListEmpty';

const EMPTY = [];
const ROW_H = ROOM_CARD_H + SEP_H;

/** Stacked layer. Hidden layers stay mounted, invisible and out of reach. */
function Layer({ visible, hiddenStyle, children }) {
  return (
    <View
      collapsable={false}   // flattening would re-parent the list on every toggle
      style={[StyleSheet.absoluteFill, !visible && hiddenStyle]}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!visible}   // round 159: the web reads only this (the hidden list's "No rooms yet" was read twice)
    >
      {children}
    </View>
  );
}

/**
 * Two permanent lists, never one list with swapped data.
 *
 *  - The full list never loses its data, so clearing an entity is an opacity
 *    flip: nothing to mount, and you're back at the same scroll position.
 *  - The entity list keeps the last entity's rooms after clearing, so clearing
 *    doesn't touch its props, and selecting reuses cells it already has.
 *
 * Search is NOT handled here any more. RoomSearchLayer draws over the top, so
 * neither of these lists sees the query and neither loses its offset.
 */
function RoomLists({
  all, entityRooms, entityId,  header, isGuest,
  onPress, onLongPress, scrollHandler, entityScrollHandler,
  onLayout, onContentSizeChange,
}) {
  const { s } = useRoomsStyles();
  const inEntity = !!entityId;
    const insets = useScreenInsets();   // bottom = tab bar + system inset

  const entityListRef = useRef(null);
  const entityData = useRef(EMPTY);
  if (inEntity) entityData.current = entityRooms;

  useLayoutEffect(() => {
    if (entityId) entityListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [entityId]);

  const renderItem = useCallback(({ item }) => (
    <RoomCard room={item} onPress={onPress} onLongPress={onLongPress} />
  ), [onPress, onLongPress]);

  const keyExtractor = useCallback(item => item.id, []);

  const contentStyle = useMemo(() => {
    // The list block reaches BAR_H + HEADER_H below the screen and slides up
    // by BAR_H when the bar collapses (scrolling down, i.e. at the end of the
    // list), so HEADER_H of it is still under the screen's edge then. The last
    // room ends just above the tab bar: no overlap, no empty space.
    const base = StyleSheet.flatten(s.listContent) || {};
    // + BAR_H (round 45 M5): when the bar does NOT collapse (a server's list, a
    // short list), the block still reaches BAR_H lower — the last room went
    // under the tab bar. A little room to spare when it does collapse.
    return { ...base, paddingBottom: insets.bottom + HEADER_H + BAR_H + LIST_END_GAP };
  }, [s, insets.bottom]);

  // A fixed box, so the offset given to getItemLayout matches what is drawn.
  const listHeader = useMemo(
    () => (header ? <View style={{ height: GUEST_STRIP_H }}>{header}</View> : null),
    [header]
  );
  const headerH = header ? GUEST_STRIP_H : 0;

  // Rows start below the header. Without this, every offset is off by the
  // strip's height and scrolling past the first screen jumps.
  const getItemLayout = useCallback((_, index) => ({
    length: ROW_H, offset: headerH + ROW_H * index, index,
  }), [headerH]);

  const separator = useCallback(() => <View style={s.sep} />, [s]);

  // Round 95 — "empty placeholders must be exactly centred, responsively": the empty state fills
  // what is VISIBLE of the list (the block reaches HEADER_H + BAR_H below the screen, the tab bar
  // covers its bottom, the guest strip its top) and centres itself there.
  const [blockH, setBlockH] = useState(0);
  const onBlock = useCallback((e) => { const h = Math.round(e.nativeEvent.layout.height); setBlockH(x => (x === h ? x : h)); }, []);
  const emptyH = blockH ? Math.max(160, blockH - HEADER_H - BAR_H - insets.bottom - (header ? GUEST_STRIP_H : 0)) : null;
  // No query reaches these lists, so the empty state is always the real one.
  const empty = useMemo(
    () => <RoomsListEmpty hasQuery={false} isGuest={isGuest} height={emptyH} />,
    [isGuest, emptyH]
  );
  // One person's / assistant's / server's list: empty means empty (round 82 — no loading rows).
  const emptyFiltered = useMemo(
    () => <RoomsListEmpty hasQuery={false} isGuest={isGuest} filtered height={emptyH} />,
    [isGuest, emptyH]
  );

  const common = {
    keyExtractor,
    renderItem,
    getItemLayout,
    ItemSeparatorComponent: separator,
    ListEmptyComponent: empty,
    ListHeaderComponent: listHeader,
    contentContainerStyle: contentStyle,
    alwaysBounceVertical: false,
    showsVerticalScrollIndicator: false,
    scrollEventThrottle: 16,
    keyboardShouldPersistTaps: 'on-drag',
    // Batching / window: components/ui/FastList (one screenful first, a
    // wider window once the screen has shown).
    // No removeClippedSubviews: the lists live in a block that slides (a transform);
    // Android then misjudges what is clipped and rows blink out while scrolling.
    removeClippedSubviews: false,
    onLayout,
    onContentSizeChange,
  };

  // Range selection (long-press) follows the list on screen, in its order.
  const selectionStore = useContext(RoomSelectionContext);
  useEffect(() => {
    const list = inEntity ? entityData.current : all;
    selectionStore?.setOrder((list || []).filter(x => x && x.id).map(x => x.id));
  }); // every render: the lists are refs/props that change shape freely; setOrder is cheap

  return (
    <View style={s.lists} onLayout={onBlock}>
      <Layer visible={!inEntity} hiddenStyle={s.layerHidden}>
        <FastList
          {...listProps(common)}
          data={all}
          onScroll={scrollHandler}
        />
      </Layer>

      <Layer visible={inEntity} hiddenStyle={s.layerHidden}>
        <FastList
          ref={entityListRef}
          {...listProps(common)}
          data={entityData.current}
          ListEmptyComponent={emptyFiltered}
          onScroll={entityScrollHandler}
        />
      </Layer>
    </View>
  );
}

export default memo(RoomLists);
