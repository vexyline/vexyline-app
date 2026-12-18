/**
 * A month calendar for picking ONE day or a RANGE, in the app's own look
 * (no system dialog): the first tap picks a day, the second the other end,
 * a third starts over. Days after `max` (today) are not offered.
 *
 *   value     ['YYYY-MM-DD', 'YYYY-MM-DD'] | null
 *   onChange  (range | null)
 */
import React, { memo, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { hexToRgba } from '../../utils/colors';

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };

/** Monday-first weeks: 6 rows × 7 days around the month. */
function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - lead + i));
}

const WEEKDAYS = Array.from({ length: 7 }, (_, i) => {
  try { return new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }); } catch { return 'MTWTFSS'[i]; }
});

/** "12 Oct" / "12 Oct – 3 Nov" */
export function rangeLabel(range) {
  if (!range?.length) return '';
  const f = (s) => { try { return parse(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); } catch { return s; } };
  const [a, b] = [range[0], range[1] || range[0]].sort();
  return a === b ? f(a) : `${f(a)} – ${f(b)}`;
}

function DateRangeCalendar({ value, onChange, theme, max = new Date() }) {
  const c = theme.colors;
  const maxKey = ymd(max);
  const start = value?.[0] ? parse(value[0]) : max;
  const [cursor, setCursor] = useState(() => ({ y: start.getFullYear(), m: start.getMonth() }));
  const [picking, setPicking] = useState(false);   // first end chosen, waiting for the second
  const days = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  const [lo, hi] = value?.length ? [value[0], value[1] || value[0]].sort() : [null, null];
  const today = ymd(new Date());
  const title = (() => {
    try { return new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); } catch { return `${cursor.y}-${pad(cursor.m + 1)}`; }
  })();
  const atMax = cursor.y > max.getFullYear() || (cursor.y === max.getFullYear() && cursor.m >= max.getMonth());
  const step = (n) => setCursor(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  const tap = (key) => {
    if (picking && value?.[0]) { onChange([value[0], key].sort()); setPicking(false); }
    else { onChange([key, key]); setPicking(true); }
  };

  return (
    <View style={[st.wrap, { backgroundColor: c.bgBase }]}>
      <View style={st.head}>
        <Pressable onPress={() => step(-1)} hitSlop={10} style={st.nav} accessibilityLabel="‹">
          <Feather name="chevron-left" size={18} color={c.textSecondary} />
        </Pressable>
        <Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>
        <Pressable onPress={() => !atMax && step(1)} hitSlop={10} style={[st.nav, atMax && { opacity: 0.3 }]} accessibilityLabel="›">
          <Feather name="chevron-right" size={18} color={c.textSecondary} />
        </Pressable>
      </View>
      <View style={st.row}>
        {WEEKDAYS.map((w, i) => <Text key={i} style={[st.wd, { color: c.textGhost }]}>{w}</Text>)}
      </View>
      <View style={st.grid}>
        {days.map((d) => {
          const key = ymd(d);
          const inMonth = d.getMonth() === cursor.m;
          const future = key > maxKey;
          const end = key === lo || key === hi;
          const inside = lo && key > lo && key < hi;
          const isToday = key === today;
          return (
            <View key={key} style={st.cell}>
              {/* The band joins the range's days; the ends are filled circles. */}
              {(inside || (end && lo !== hi)) && (
                <View style={[st.band, { backgroundColor: hexToRgba(c.accent, 14) },
                  key === lo && st.bandStart, key === hi && st.bandEnd]} />
              )}
              <Pressable disabled={future} onPress={() => tap(key)} hitSlop={2}
                style={[st.day, end && { backgroundColor: c.accent }, !end && isToday && { borderWidth: 1, borderColor: c.accent }]}
                accessibilityRole="button" accessibilityState={{ selected: end || !!inside, disabled: future }} accessibilityLabel={key}>
                <Text style={[st.num, {
                  color: end ? c.bgBase : future ? c.textGhost : inMonth ? c.textPrimary : c.textGhost,
                  fontWeight: end || isToday ? '800' : '500',
                  opacity: future ? 0.4 : inMonth ? 1 : 0.55,
                }]}>{d.getDate()}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default memo(DateRangeCalendar);

const CELL = 40;
const st = StyleSheet.create({
  // At most 7 × 48 wide, centred (round 83): on a wide desktop window the days stood far apart.
  wrap: { borderRadius: 14, paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8, width: '100%', maxWidth: 7 * 48 + 16, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', height: 40 },
  nav: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row' },
  wd: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 11.5, fontWeight: '700', paddingVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: CELL, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: 4, bottom: 4 },
  bandStart: { left: '50%' },
  bandEnd: { right: '50%' },
  day: { width: CELL - 6, height: CELL - 6, borderRadius: (CELL - 6) / 2, alignItems: 'center', justifyContent: 'center' },
  num: { fontSize: 14, fontVariant: ['tabular-nums'] },
});
