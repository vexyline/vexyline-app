/**
 * THE DAY BADGE AT THE TOP OF A ROOM — ONE BADGE (round 116: "the last date on top is still not the
 * same as when we scroll up, so no smooth animation… the badge could stop right there where it should
 * be — reuse the same badge, so when we scroll all the way up it just gets there, static").
 *
 * Each day separator in the list measures where its chip is (UI thread, every scroll frame). The
 * pinned badge:
 *   · sits on the pin line, showing the day of the separator that last passed it (else the day of the
 *     oldest message on screen);
 *   · is pushed up by the next day's separator coming from below, and that separator takes the line;
 *   · at the very start of the conversation it RIDES the first separator down to its place in the list.
 * The separator under the badge hides its own chip, so there is never a copy and never a jump.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { measure, runOnJS, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { pinState, CHIP_H } from '../../features/room/dayPin';

export { pinState, CHIP_H };

const Ctx = createContext(null);

/** The shared values of one list's days. */
export function useDayBoard(offset, awake = null) {
  const ys = useSharedValue({});
  const tick = useSharedValue(0);
  const shown = useSharedValue(null);       // whose chip the badge is showing (UI)
  const confirmed = useSharedValue(null);   // … once the badge's text says so (after its render)
  const bump = useCallback(() => { tick.value += 1; }, [tick]);
  // Many rows at once (a list laid out, a reply streaming): measured once per frame.
  const frame = useRef(0);
  const bumpSoon = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => { frame.current = 0; tick.value += 1; });
  }, [tick]);
  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);
  return useMemo(() => ({ ys, tick, shown, confirmed, offset, awake, bump, bumpSoon }), [ys, tick, shown, confirmed, offset, awake, bump, bumpSoon]);
}
export const DayBoard = Ctx.Provider;

/** A separator in the list: its chip, measured; hidden while the badge shows it. */
export function DaySeparator({ id, label, theme }) {
  const { ys, tick, offset, shown, confirmed, awake, bump } = useContext(Ctx);
  const ref = useAnimatedRef();
  useAnimatedReaction(() => [offset.value, tick.value], () => {
    const m = measure(ref);
    if (!m) return;
    if (ys.value[id] !== m.pageY) ys.value = { ...ys.value, [id]: m.pageY };
  });
  useEffect(() => () => {
    const next = { ...ys.value }; delete next[id]; ys.value = next;
  }, [id, ys]);
  // Under the badge it hides — only as much as the badge shows (round 173: the badge sleeps when idle,
  // and then the day is here, in the list).
  const chip = useAnimatedStyle(() => ({ opacity: shown.value === id && confirmed.value === id ? 1 - (awake ? awake.value : 1) : 1 }));
  return (
    <View style={st.row} onLayout={bump}>
      <Animated.View ref={ref} style={[st.chip, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }, chip]}>
        <Text style={[st.txt, { color: theme.colors.textSecondary }]}>{label}</Text>
      </Animated.View>
    </View>
  );
}

/**
 * The pinned badge, over the list. `top`: the pin line inside the list (under the participants row);
 * `fallback`: the day of the oldest message on screen (no separator passed yet); `rideId`: the first
 * separator of the conversation, when loaded; `labelOf(id)`: a separator's day.
 */
// barOffset (round 122): the participants row's slide (0 shown … its height hidden) — the badge rides
// up with it instead of staying under a row that is gone.
export function StickyDay({ board, theme, top, fallback, rideId = null, labelOf, barOffset = null, barH = 0 }) {
  const box = useAnimatedRef();
  const y = useSharedValue(top);
  const [pinId, setPinId] = useState(null);
  const ride = useSharedValue(rideId);
  const line = useSharedValue(top);
  useEffect(() => { ride.value = rideId; line.value = top; board.bump(); }, [rideId, top, ride, line, board]);
  const { ys, tick, offset, shown, confirmed, awake } = board;
  useAnimatedReaction(() => [offset.value, tick.value, ys.value, line.value, ride.value, barOffset ? barOffset.value : 0], () => {
    const m = measure(box);
    if (!m) return;
    const lift = barOffset && barH > 0 ? Math.max(0, Math.min(barH, barOffset.value)) : 0;
    const p = pinState(ys.value, m.pageY + line.value - lift, CHIP_H, ride.value);
    y.value = p.y - m.pageY;
    if (shown.value !== p.id) { shown.value = p.id; runOnJS(setPinId)(p.id); }
  });
  // The text now says it: the separator under the badge may hide, and the badge show.
  useEffect(() => { confirmed.value = pinId; }, [pinId, confirmed]);
  const label = pinId ? labelOf(pinId) : fallback;
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
    opacity: shown.value === confirmed.value ? (awake ? awake.value : 1) : 0,
  }));
  return (
    <Animated.View ref={box} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {label ? (
        <Animated.View style={[st.pinned, style]}>
          <View style={[st.chip, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
            <Text style={[st.txt, { color: theme.colors.textSecondary }]}>{label}</Text>
          </View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const st = StyleSheet.create({
  row: { alignItems: 'center', marginVertical: 10 },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, minHeight: CHIP_H - 2 },
  txt: { fontSize: 11.5, fontWeight: '600' },
  pinned: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
});
