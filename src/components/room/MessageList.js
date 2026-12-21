/**
 * MessageList — the inverted conversation list.
 *
 * Selection is NOT a prop. Cells subscribe to the selection store themselves
 * (SelectionContext), so toggling one message doesn't invalidate renderItem.
 *
 * Audio: `currentAudioId` is the current track's messageId (RoomScreen reads
 * it from state.player.track). Only that row gets `isAudioPlaying`, so play /
 * pause re-renders one cell instead of every mounted one.
 *
 * Sizing: `style={s.list}` is load-bearing — flex:1 + minHeight:0.
 *
 * Why each prop:
 *  - windowSize 5: bubbles are tall; ~2 screens of cells mounted.
 *  - maxToRenderPerBatch 5 + updateCellsBatchingPeriod 80: smaller batches.
 *  - removeClippedSubviews on Android only — on iOS it blanks inverted cells.
 *  - keyboardDismissMode defaults to 'none': KeyboardShell owns the offset.
 *  - maintainVisibleContentPosition (from index 1) pins the read position on
 *    prepend AND while a reply streams in.
 *  - NO getItemLayout: bubble height depends on text and audio rows.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t as tx } from '../../i18n';
import { View, ActivityIndicator, Platform, StyleSheet } from 'react-native';
import Animated, { useSharedValue, useAnimatedScrollHandler, useComposedEventHandler, useAnimatedStyle, withSequence, withTiming, withDelay } from 'react-native-reanimated';
import { KeyboardPinned, useKeyboardSettledSV } from '../chat/KeyboardShell';
import { flashMessage } from '../../features/room/highlight';
import { GrowContext } from '../../features/room/growAnchor';
import BubbleBoundary from './bubble/BubbleBoundary';
import MessageBubble from './bubble/MessageBubble';
import { useSelector } from 'react-redux';
import { selectAssistantColors } from '../../store/selectors/assistants';
import { DayBoard, DaySeparator, StickyDay, useDayBoard } from './StickyDay';

/** The colour of a message's assistant: its author's live colour; the room's assistant for its own replies. */
/** The same colour for an id on every phone (an assistant that is not on this one). */
export { colorOfId } from '../../utils/idColor';
import { colorOfId } from '../../utils/idColor';

export function colorFor(m, assistantId, assistantColor, colors) {
  if (m.role !== 'assistant') return undefined;
  const author = m.assistantId || m.userId;
  if (author && colors?.[author]) return colors[author];
  if (!author || author === assistantId) return assistantColor || m.avatarColor || (author ? colorOfId(author) : undefined);
  // Not on this phone (another member's, or answered on a host): its own colour, or one from its id (round 38 B8).
  return m.avatarColor || colorOfId(author);
}

import { groupsOf } from '../../features/room/messageRuns';

const ANDROID = Platform.OS === 'android';
/** The day badge fades this long after the last scroll (round 173). */
export const DAY_IDLE = 1600;
// Anchor on the message ABOVE the newest one (see "Reading position" below).
const MVCP = { minIndexForVisible: 1, autoscrollToTopThreshold: 80 };

/** A local calendar day key, and a friendly label for it. */
// The day of a time, remembered (round 93): each message's day was worked out twice per pass, and
// toDateString goes through the time zone — slow in the phone app's engine.
const days = new Map();
const dayKey = (iso) => {
  if (!iso) return null;
  let k = days.get(iso);
  if (k === undefined) {
    const d = new Date(iso);
    k = Number.isNaN(d.getTime()) ? null : d.toDateString();
    if (days.size > 5000) days.clear();
    days.set(iso, k);
  }
  return k;
};
function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return tx('room.day.today', 'Today');
  if (d.toDateString() === yesterday.toDateString()) return tx('room.day.yesterday', 'Yesterday');
  const sameYear = d.getFullYear() === today.getFullYear();
  return d.toLocaleDateString(undefined, { weekday: sameYear ? 'short' : undefined, day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric' });
}

function MessageList({
  data, hasMore, onLoadMore, onLoadTo,
  theme, myLang, currentUserId, ownAccountId = null,
  currentAudioId, isAudioPlaying,
  assistant,
  onPress, onLongPress, onPlayAudio, onCancelAudio, onAvatar,
  onRemoveTranslation, onViewLangChange, onRetryTranslation,
  ListEmptyComponent, ListHeaderComponent,
  contentContainerStyle,
  focusMessageId = null, onFocused,
  onScroll, onLayout, onContentSizeChange,   // collapsing the participants row
  topInset = 0,   // room under the floating participants row (inverted list: the footer)
  barOffset = null,   // round 122: that row's slide — the day badge follows it up
  keyboardDismissMode = 'none',
  keyboardShouldPersistTaps = 'handled',
  removeClippedSubviews = ANDROID,
}) {
  // Primitive, so renderItem's deps are honest (it used to read `assistant`
  // without listing it, so a color change never reached the rows).
  const assistantColor = assistant?.avatarColor;
  const assistantId = assistant?.id;
  // Several assistants in one room: each reply takes ITS author's colour.
  const colors = useSelector(selectAssistantColors);

  // Which messages open a new day. Its IDENTITY changes only when that set
  // changes (rare) — not on every streamed token — so rows aren't all
  // re-rendered while a reply is being written.
  // Recomputed only when the SET of messages changes — not on every streamed
  // update of the last one (it parsed every timestamp 16× a second).
  const listSig = useMemo(() => `${data.length}:${data[0]?.id}:${data[data.length - 1]?.id}:${hasMore}`, [data, hasMore]);
  const dayStartsKey = useMemo(() => {
    const ids = [];
    for (let i = 0; i < data.length; i += 1) {
      const day = dayKey(data[i].createdAt);
      const older = data[i + 1];
      if (day && (!older || dayKey(older.createdAt) !== day) && !(hasMore && !older)) ids.push(data[i].id);
    }
    return ids.join('|');
  }, [listSig]);   // eslint-disable-line react-hooks/exhaustive-deps
  const dayStarts = useMemo(() => new Set(dayStartsKey ? dayStartsKey.split('|') : []), [dayStartsKey]);
  // Runs of one sender — recomputed when the set of messages changes, kept
  // by value so rows re-render only when their own place changes.
  const groupsRef = useRef({});
  const groups = useMemo(() => {
    const next = groupsOf(data);
    const prev = groupsRef.current;
    const same = Object.keys(next).length === Object.keys(prev).length && Object.keys(next).every(k => prev[k] === next[k]);
    if (!same) groupsRef.current = next;
    return groupsRef.current;
  }, [listSig]);   // eslint-disable-line react-hooks/exhaustive-deps

  const listRef = useRef(null);
  // ── Reading position while a message changes height ─────────────────────
  // The list is inverted: a message grows UPWARD (its start moves up).
  //
  // A reply STREAMING (index 0): maintainVisibleContentPosition anchors on
  // the first visible item from index 1 — the message above the reply — so
  // as the reply grows, everything above it, and the reply's own start,
  // stays still; at the bottom (within autoscrollToTopThreshold) it follows
  // the reply. Native, no JS per token. (Anchoring on index 0 plus a JS
  // correction made the list jump while a reply was written: two
  // corrections fighting, from a scroll offset that was already stale.)
  //
  // A message you TAP (a footer, steps opening) that IS that anchor grows
  // upward under your finger. Only then the scroll moves by the growth, once,
  // and the expected offset is kept here so two quick changes add up.
  const offset = useSharedValue(0);
  const dragging = useSharedValue(false);
  // Round 173 — "the date indicator … should … [be] invisible as default and appears once we start to scroll
  // the chat and then disappears when idle for 1.6sec": every scroll wakes the day badge; it fades out
  // DAY_IDLE ms after the last one (the days in the list itself stay where they are).
  const awake = useSharedValue(0);
  const ownScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      offset.value = e.contentOffset.y;
      awake.value = withSequence(withTiming(1, { duration: 120 }), withDelay(DAY_IDLE, withTiming(0, { duration: 260 })));
    },
    onBeginDrag: () => { dragging.value = true; },
    onEndDrag: () => { dragging.value = false; },
    onMomentumBegin: () => { dragging.value = true; },
    onMomentumEnd: () => { dragging.value = false; },
  });
  const scrollHandler = useComposedEventHandler(onScroll ? [onScroll, ownScroll] : [ownScroll]);
  const lowestVisible = useRef(0);
  // The day badge at the top (round 80; round 116: ONE badge — StickyDay.js). Here: the day of the
  // oldest message on screen, for when no day separator has passed the badge yet.
  const board = useDayBoard(offset, awake);
  const [topDay, setTopDay] = useState(null);
  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    let min = Infinity;
    let max = -1;
    let oldest = null;
    for (const v of viewableItems) {
      if (v.index == null) continue;
      if (v.index < min) min = v.index;
      if (v.index > max) { max = v.index; oldest = v.item; }
    }
    if (min !== Infinity) lowestVisible.current = min;
    const day = oldest?.createdAt ? dayLabel(oldest.createdAt) : null;
    setTopDay(d => (d === day ? d : day));
  }).current;
  const viewabilityPairs = useRef([
    { viewabilityConfig: { itemVisiblePercentThreshold: 1 }, onViewableItemsChanged },
  ]).current;
  const createdOf = useMemo(() => new Map(data.map(m => [m.id, m.createdAt])), [listSig]);   // eslint-disable-line react-hooks/exhaustive-deps
  const labelOf = useCallback((id) => { const at = createdOf.get(id); return at ? dayLabel(at) : null; }, [createdOf]);
  // The conversation's first separator (everything loaded): the badge rides it to its place.
  const rideId = !hasMore && data.length ? data[data.length - 1].id : null;
  const growing = useRef(null);    // { id, until }: a message the user just tapped open
  const lastH = useRef(0);
  const lastLen = useRef(data.length);
  const headAt = useRef({ id: null, ref: null, changed: 0 });
  useEffect(() => {
    const head = data[0];
    const h = headAt.current;
    // The newest message changing in place = a reply streaming: its growth is native (above).
    if (head && h.id === head.id && h.ref !== head) h.changed = Date.now();
    h.id = head?.id || null; h.ref = head || null;
  }, [data]);
  const willGrow = useCallback((id) => { if (id) growing.current = { id, until: Date.now() + 700 }; }, []);
  const press = useCallback((m, e) => {
    willGrow(m?.id);   // a tap may open its footer
    onPress?.(m, e);
  }, [onPress, willGrow]);
  const sizeChanged = useCallback((w, h) => {
    const delta = h - lastH.current;
    lastH.current = h;
    const sameSet = lastLen.current === data.length;
    lastLen.current = data.length;
    onContentSizeChange?.(w, h);
    board.bump();   // the separators moved: measured again
    const g = growing.current;
    if (!delta || !g || Date.now() > g.until || !sameSet) return;
    growing.current = null;                                          // once per tap
    if (Date.now() - headAt.current.changed < 400) return;           // a reply is streaming: its growth would be mixed in
    if (dragging.value) return;                                      // the finger is scrolling: never fight it
    const index = data.findIndex(m => m.id === g.id);
    // Only the anchor grows the wrong way (see above); index 0 is never the anchor.
    if (index < 1 || index !== Math.max(1, lowestVisible.current)) return;
    const to = Math.max(0, offset.value + delta);
    offset.value = to;   // expected now, so a second change in the same frame adds up
    listRef.current?.scrollToOffset({ offset: to, animated: false });
  }, [data, onContentSizeChange, offset, dragging, board]);

  const renderItem = useCallback(({ item }) => {
    const isCurrent = currentAudioId != null && currentAudioId === item.id;
    // The list is inverted: data[index + 1] is the OLDER neighbour. A new day
    // starts at this message when the older one is from another day (or
    // there is none) — the separator is drawn above it.
    const newDay = dayStarts.has(item.id);
    const bubble = (
      <BubbleBoundary id={item.id} version={item.updatedAt || item.originalText} color={theme.colors.textGhost}>
      <MessageBubble
        message={item}
        isOwn={item.userId === currentUserId || !!item.isOwn || (!!ownAccountId && item.userId === ownAccountId && item.role !== 'assistant')}
        theme={theme}
        myLang={myLang}
        assistantColor={colorFor(item, assistantId, assistantColor, colors)}
        isCurrentAudio={isCurrent}
        isAudioPlaying={isCurrent && isAudioPlaying}
        onPress={press}
        onLongPress={onLongPress}
        onAvatar={onAvatar}
        onPlayAudio={onPlayAudio}
        onCancelAudio={onCancelAudio}
        onRemoveTranslation={onRemoveTranslation}
        onRetryTranslation={onRetryTranslation}
        onViewLangChange={onViewLangChange}
        group={groups[item.id] || 'single'}
      />
      </BubbleBoundary>
    );
    // Round 117 (the desktop e2e test caught the day badge left behind): a message that grows (a reply
    // streaming) moves every day separator above it, while the list's own size may not change (a
    // short conversation): each row says when its size changes, and the separators measure again.
    if (!newDay) return <View onLayout={board.bumpSoon}>{bubble}</View>;
    return (
      <View onLayout={board.bumpSoon}>
        <DaySeparator id={item.id} label={dayLabel(item.createdAt)} theme={theme} />
        {bubble}
      </View>
    );
  }, [currentUserId, ownAccountId, theme, myLang, assistantColor, assistantId, colors, currentAudioId, isAudioPlaying, press, onLongPress, onAvatar, onPlayAudio, onCancelAudio, onRemoveTranslation, onViewLangChange, onRetryTranslation, dayStarts, groups, board]);

  const keyExtractor = useCallback((m) => String(m.id || m.clientMessageId), []);

  // Jump to a message (focusMessageId): load older pages until it is in the
  // window (a bounded number), then scroll it to the middle and flash it.
  const pagesTried = useRef(0);
  useEffect(() => {
    if (!focusMessageId) { pagesTried.current = 0; return; }
    const index = data.findIndex(m => m.id === focusMessageId || m.clientMessageId === focusMessageId);
    if (index >= 0) {
      // Near: a short animated scroll. Far: a JUMP (no animation) — animating
      // across hundreds of unmeasured bubbles rendered every one of them on
      // the way (the freeze when opening a room from an entry's info).
      const far = index > 12;
      jumpTries.current = 0;
      requestAnimationFrame(() => {
        try { listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: !far }); } catch { /* measured later */ }
        flashMessage(data[index].id);
        onFocused?.();
      });
      return;
    }
    // Not in the window: load straight down to it in one read (paging 30 at
    // a time made opening an old message from Jobs slow); paging stays the fallback.
    if (onLoadTo && pagesTried.current === 0) {
      pagesTried.current = 1;
      onLoadTo(focusMessageId).then((ok) => { if (!ok) onFocused?.(); }).catch(() => onFocused?.());
      return;
    }
    if (hasMore && pagesTried.current < 25) { pagesTried.current += 1; onLoadMore?.(); }
    else onFocused?.();   // not found (deleted): give up quietly
  }, [focusMessageId, data, hasMore, onLoadMore, onLoadTo, onFocused]);

  // Not measured yet: jump near it by the average height, then once more
  // exactly — a few times at most (it retried forever before: jump, fail,
  // jump… while every bubble on the way rendered).
  const jumpTries = useRef(0);
  const onScrollToIndexFailed = useCallback(({ index, averageItemLength }) => {
    if (jumpTries.current >= 4) return;
    jumpTries.current += 1;
    listRef.current?.scrollToOffset({ offset: index * (averageItemLength || 120), animated: false });
    setTimeout(() => {
      try { listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: false }); } catch { /* ignore */ }
    }, 60);
  }, []);

  const settledKb = useKeyboardSettledSV();
  const kbRoomStyle = useAnimatedStyle(() => ({ height: settledKb ? settledKb.value : 0 }));

  // Inverted list: the footer is the visual TOP. It holds the loader and the
  // room the floating participants row covers, so the oldest message can be
  // scrolled clear of it.
  const footer = useMemo(() => (
    <View>
      {hasMore && (
        <View style={s.more}>
          <ActivityIndicator size="small" color={theme.colors.textGhost} />
        </View>
      )}
      {topInset > 0 && <View style={{ height: topInset }} />}
      {/* The keyboard moved the list up under the header: this much more
          room at the top keeps the oldest messages reachable (set once the
          keyboard is up — never while it moves). */}
      <Animated.View style={kbRoomStyle} />
    </View>
  ), [hasMore, theme, topInset, kbRoomStyle]);

  if (!data.length && ListEmptyComponent && !hasMore) {
    // Centred in what stays visible above the keyboard, moving with it.
    return <KeyboardPinned factor={0.5} style={{ flex: 1 }}>{typeof ListEmptyComponent === 'function' ? <ListEmptyComponent /> : ListEmptyComponent}</KeyboardPinned>;
  }

  return (
    // Animated.FlatList: the scroll handler that collapses the participants
    // row runs on the UI thread (useCollapsibleBar).
    <GrowContext.Provider value={willGrow}>
    <DayBoard value={board}>
    <View style={s.list}>
    <Animated.FlatList
      ref={listRef}
      onScroll={scrollHandler}
      // Round 122: the web sends onScroll only at a scroll's start and end without it (the
      // participants row then never hid while scrolling there).
      scrollEventThrottle={16}
      onLayout={onLayout}
      onContentSizeChange={sizeChanged}
      viewabilityConfigCallbackPairs={viewabilityPairs}
      onScrollToIndexFailed={onScrollToIndexFailed}
      data={data}
      inverted
      style={s.list}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      extraData={currentAudioId}
      ListHeaderComponent={ListHeaderComponent}
      // Not ListEmptyComponent: an inverted list flips it, so the empty
      // hint read mirrored. It's drawn outside the list instead (below).
      ListFooterComponent={footer}
      onEndReached={hasMore ? onLoadMore : undefined}
      onEndReachedThreshold={0.4}
      initialNumToRender={10}
      maxToRenderPerBatch={5}
      updateCellsBatchingPeriod={80}
      windowSize={5}
      removeClippedSubviews={removeClippedSubviews}
      maintainVisibleContentPosition={MVCP}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      keyboardDismissMode={keyboardDismissMode}
      contentContainerStyle={contentContainerStyle}
      showsVerticalScrollIndicator={false}
    />
    <StickyDay board={board} theme={theme} top={(topInset || 0) + 6} fallback={topDay} rideId={rideId} labelOf={labelOf} barOffset={topInset ? barOffset : null} barH={topInset || 0} />
    </View>
    </DayBoard>
    </GrowContext.Provider>
  );
}

const s = StyleSheet.create({
  list: { flex: 1, minHeight: 0 },
  more: { paddingVertical: 16, alignItems: 'center' },
});

export default React.memo(MessageList);
