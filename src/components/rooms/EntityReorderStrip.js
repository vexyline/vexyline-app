/**
 * The entity bar in SELECTION mode (round 30 E1–E3) — long-press an entity:
 *
 *   - the header becomes a selection header (✕ · N selected · ✓ · ⋮ —
 *     RoomsHeader); tap bubbles to select / unselect;
 *   - the Add bubble is GONE (no empty space to scroll into): the entities
 *     stay exactly where they were, unless the Add bubble was in view, then
 *     they move left by the part of it that showed;
 *   - long-press a bubble again (a light haptic) and drag it to reorder; near
 *     either edge the strip scrolls by itself while you hold.
 *
 * Everything moves on the UI thread: each bubble is absolutely placed at
 * slot × itemW; the dragged one follows the finger plus the auto-scroll; the
 * reorder and the edge scroll run in one frame callback — no JS per frame,
 * smooth on low-end phones. The order is saved on drop (contacts order).
 */
import React, { memo, useCallback, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, runOnJS, useAnimatedReaction,
  useAnimatedRef, useScrollViewOffset, useFrameCallback, scrollTo,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import EntityBubble from './EntityBubble';
import { hexToRgba } from '../../utils/colors';

const EASE = { duration: 160 };
const EDGE = 64;        // px from an edge where the strip starts scrolling
const EDGE_SPEED = 0.55; // px per ms at the very edge (eased in: slow near the zone's start)

const buzz = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };

import { DIV_W, sectioned } from '../../features/rooms/entitySections';

const Item = memo(function Item({ entity, index, drag, order, itemW, checked, onToggle, shift }) {
  // Locals: a worklet must not read x.y.value (fixes.test.mjs).
  const { id: dId, start: dStart, tx: dTx, absX: dAbsX, scroll: dScroll, scrollAtStart: dScrollAtStart, pos: dPos, onDrop } = drag;
  const x = useSharedValue(index * itemW + shift);
  const mine = useSharedValue(0);
  // Slots follow the shared order (when the dragged one moves past this one) — inside its section.
  useAnimatedReaction(() => order.value.indexOf(entity.id), (i, prev) => {
    if (i !== prev && i >= 0 && !mine.value) x.value = withTiming(i * itemW + shift, EASE);
  }, [entity.id, itemW, shift]);
  const gesture = useMemo(() => Gesture.Pan().activateAfterLongPress(260)
    .onStart((e) => {
      mine.value = 1;
      dId.value = entity.id;
      dStart.value = x.value;
      dTx.value = 0;
      dAbsX.value = e.absoluteX;
      dScrollAtStart.value = dScroll.value;
      runOnJS(buzz)();
    })
    .onUpdate((e) => { dTx.value = e.translationX; dAbsX.value = e.absoluteX; })
    .onFinalize(() => {
      if (!mine.value) return;
      // Settle FROM where it is on screen: x still held its slot from before
      // the drag, so it flashed there for a frame and slid back (round 33 E5).
      x.value = dPos.value;
      mine.value = 0;
      dId.value = null;
      x.value = withTiming(order.value.indexOf(entity.id) * itemW + shift, EASE);
      runOnJS(onDrop)(order.value.slice());
    }), [entity.id, itemW, order, drag, shift]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => {
    const dragging = mine.value === 1;
    const at = dragging ? dPos.value : x.value;
    return {
      transform: [{ translateX: at }, { scale: dragging ? 1.12 : 1 }],
      zIndex: dragging ? 2 : 1,
      opacity: dragging ? 0.95 : 1,
    };
  });
  const press = useCallback(() => onToggle(entity), [onToggle, entity]);
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[st.item, { width: itemW }, style]}>
        <EntityBubble entity={entity} onPress={press} checked={checked} />
      </Animated.View>
    </GestureDetector>
  );
});

function EntityReorderStrip({ contacts: items, itemW, selectedIds, onToggle, onOrder, theme, contentStyle, height, startX = 0, leading = 0 }) {
  const c = theme.colors;
  // Sections stay apart (round 44 R6): an assistant moves among assistants,
  // a person among people, a server among servers — never across a divider.
  const { list: contacts, meta, sections } = useMemo(() => sectioned(items), []);   // eslint-disable-line react-hooks/exhaustive-deps
  const metaSV = useSharedValue(meta);
  const order = useSharedValue(contacts.map(x => x.id));
  const count = contacts.length;
  const width = count * itemW + Math.max(0, sections - 1) * DIV_W;
  const ref = useAnimatedRef();
  const scroll = useScrollViewOffset(ref);
  const [viewW, setViewW] = useState(0);
  const viewWSV = useSharedValue(0);
  // EXACTLY where the bar was: the Add bubble's slot stays (empty), the
  // bubbles keep their x, and the scroll position is the bar's (round 33 E3).
  const offset = useMemo(() => ({ x: Math.max(0, startX), y: 0 }), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Android ignores contentOffset on a horizontal ScrollView: set it once laid out.
  const placed = React.useRef(false);
  const place = useCallback(() => {
    if (placed.current) return;
    placed.current = true;
    ref.current?.scrollTo?.({ x: offset.x, animated: false });
  }, [offset.x]); // eslint-disable-line react-hooks/exhaustive-deps

  const dId = useSharedValue(null);
  const dStart = useSharedValue(0);
  const dTx = useSharedValue(0);
  const dAbsX = useSharedValue(0);
  const dScrollAtStart = useSharedValue(0);
  const dPos = useSharedValue(0);
  const onOrderRef = React.useRef(onOrder);
  onOrderRef.current = onOrder;
  // Stable: the bubbles (memo) and their gestures are built once.
  const drag = useMemo(() => ({
    id: dId, start: dStart, tx: dTx, absX: dAbsX, scroll, scrollAtStart: dScrollAtStart, pos: dPos,
    onDrop: (ids) => onOrderRef.current?.(ids),
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // One callback per frame while dragging: edge scroll, the dragged bubble's
  // place, and the new order.
  useFrameCallback((frame) => {
    const id = dId.value;
    if (id == null) return;
    const dt = Math.min(34, frame.timeSincePreviousFrame || 16);
    const w = viewWSV.value;
    const ax = dAbsX.value;
    let dir = 0;
    if (w > 0) {
      if (ax < EDGE) dir = -(EDGE - ax) / EDGE;
      else if (ax > w - EDGE) dir = (ax - (w - EDGE)) / EDGE;
    }
    if (dir !== 0) {
      // Eased (dir²) and per millisecond: smooth at any frame rate (round 33 E4).
      const max = Math.max(0, width + 24 - w);
      const sp = Math.sign(dir) * Math.min(1, dir * dir) * EDGE_SPEED * dt;
      const next = Math.max(0, Math.min(max, scroll.value + sp));
      if (next !== scroll.value) scrollTo(ref, next, 0, false);
    }
    const m = metaSV.value[id];
    const lo = m ? m[0] : 0; const hi = m ? m[1] : count - 1; const sh = m ? m[2] : 0;
    const pos = Math.max(lo * itemW + sh, Math.min(hi * itemW + sh, dStart.value + dTx.value + (scroll.value - dScrollAtStart.value)));
    dPos.value = pos;
    const want = Math.max(lo, Math.min(hi, Math.round((pos - sh) / itemW)));
    const list = order.value;
    const cur = list.indexOf(id);
    if (want !== cur && cur >= 0) {
      const next = list.slice();
      next.splice(cur, 1);
      next.splice(want, 0, id);
      order.value = next;
    }
  });

  return (
    <View style={[st.row, { height, backgroundColor: hexToRgba(c.accent, 7) }]}
      onLayout={(e) => { const w = e.nativeEvent.layout.width; setViewW(w); viewWSV.value = w; }}>
      <Animated.ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentOffset={offset}
        scrollEventThrottle={16} overScrollMode="never" bounces={false}
        onContentSizeChange={place}
        style={{ height }} contentContainerStyle={[contentStyle, { width: Math.max(leading + width + 24, viewW), height }]}>
        {/* The Add bubble's place: 54 wide + the row's 8 px gap = one slot. */}
        <View style={{ width: Math.max(0, leading - 8), height: '100%' }} />
        <View style={{ width, height: '100%' }}>
          {/* The dividers between sections, where the bar has them. */}
          {contacts.map((e, i) => (i > 0 && meta[e.id][0] === i ? (
            <View key={`div${i}`} style={[st.div, { left: i * itemW + meta[e.id][2] - DIV_W / 2 - 1, backgroundColor: c.borderStrong || c.border }]} />
          ) : null))}
          {contacts.map((e, i) => (
            <Item key={e.id} entity={e} index={i} drag={drag} order={order} itemW={itemW} shift={meta[e.id][2]}
              checked={selectedIds.has(e.id)} onToggle={onToggle} />
          ))}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

export default memo(EntityReorderStrip);

const st = StyleSheet.create({
  row: { alignSelf: 'stretch' },
  item: { position: 'absolute', left: 0, top: 0, alignItems: 'flex-start' },
  div: { position: 'absolute', top: 14, width: 1.5, height: 26, borderRadius: 1 },
});
