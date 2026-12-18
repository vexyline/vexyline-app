/**
 * Notebook filters — built for finding your way around a growing Notebook.
 *
 *   header      how many filters are on; a clear icon (only when something is
 *               on); close
 *   sections    When · Type as chips (icon, label, count); Made by ·
 *               Conversation as a list with checkmarks, searchable past 6.
 *               Each section has its own small clear icon.
 *   footer      "Show N entries", updating live as you choose
 *
 * Generic over features/notebook/filters.js FILTERS: a new facet appears here
 * with no change to this file.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { activeCount, toggleValue, RANGE } from '../../features/notebook/filters';
import DateRangeCalendar, { rangeLabel } from '../ui/DateRangeCalendar';
import { hexToRgba } from '../../utils/colors';

const LIST_FACETS = new Set(['assistant', 'room']);

const Section = React.memo(function Section({ facet, active, onChange, theme, tr, extra = null }) {
  const c = theme.colors;
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const chosen = active[facet.id] || [];
  const asList = LIST_FACETS.has(facet.id);
  // Long lists (a Conversation per room — possibly hundreds) show 6 rows
  // until "Show all": rendering them all as the sheet opened froze it.
  const LIST_CAP = 6;
  const matching = useMemo(() => {
    const low = q.trim().toLowerCase();
    return low ? facet.options.filter(o => o.label.toLowerCase().includes(low)) : facet.options;
  }, [facet.options, q]);
  const options = asList && !all && !q.trim()
    ? [...matching.filter(o => chosen.includes(o.value)), ...matching.filter(o => !chosen.includes(o.value))].slice(0, LIST_CAP)
    : matching;
  const clearSection = () => { const next = { ...active }; delete next[facet.id]; onChange(next); };

  return (
    <View style={st.section}>
      <View style={st.sectionHead}>
        <Text style={[st.sectionTitle, { color: c.textGhost }]}>{facet.title}</Text>
        {chosen.length > 0 && (
          <Pressable onPress={clearSection} hitSlop={10} style={st.sectionClear} accessibilityLabel={tr('notebook.filter.clearSection', 'Clear this filter')}>
            <Feather name="x-circle" size={15} color={c.textSecondary} />
            <Text style={{ fontSize: 12, color: c.textSecondary }}>{chosen.length}</Text>
          </Pressable>
        )}
      </View>

      {asList && facet.options.length > 6 && (
        <View style={[st.search, { backgroundColor: c.bgBase, borderColor: c.border }]}>
          <Feather name="search" size={14} color={c.textGhost} />
          <TextInput value={q} onChangeText={setQ} placeholder={tr('notebook.filter.find', 'Find')}
            placeholderTextColor={c.textGhost} style={{ flex: 1, fontSize: 14, color: c.textPrimary, paddingVertical: 0 }} />
        </View>
      )}

      {asList ? (
        <View style={[st.list, { backgroundColor: c.bgBase }]}>
          {options.map((o, i) => {
            const on = chosen.includes(o.value);
            return (
              <Pressable key={o.value} onPress={() => onChange(toggleValue(active, facet.id, o.value))}
                style={({ pressed }) => [st.listRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }, pressed && { opacity: 0.7 }]}
                accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <View style={[st.dot, { backgroundColor: o.color || c.textGhost }]} />
                <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }} numberOfLines={1}>{o.label}</Text>
                <Text style={{ fontSize: 12, color: c.textGhost, marginRight: 8 }}>{o.count}</Text>
                <View style={[st.check, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : 'transparent' }]}>
                  {on && <Feather name="check" size={12} color={c.bgBase} />}
                </View>
              </Pressable>
            );
          })}
          {!options.length && <Text style={{ padding: 12, fontSize: 13, color: c.textGhost }}>{tr('notebook.filter.none', 'Nothing matches.')}</Text>}
          {!all && !q.trim() && matching.length > options.length && (
            <Pressable onPress={() => setAll(true)} style={{ paddingVertical: 11, alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: c.accent }}>{tr('notebook.filter.showAll', 'Show all ({{n}})', { n: matching.length })}</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={st.chips}>
          {options.map((o) => {
            const on = chosen.includes(o.value);
            const tint = o.color || c.accent;
            return (
              <Pressable key={o.value} onPress={() => onChange(toggleValue(active, facet.id, o.value))}
                style={({ pressed }) => [st.chip, {
                  borderColor: on ? tint : c.border,
                  backgroundColor: on ? hexToRgba(tint, 14) : 'transparent',   // hexToRgba takes PERCENT
                }, pressed && { opacity: 0.75 }]}
                accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                {!!o.icon && <Feather name={o.icon} size={14} color={on ? tint : c.textSecondary} />}
                <Text style={{ fontSize: 13.5, fontWeight: on ? '700' : '500', color: on ? tint : c.textPrimary }} numberOfLines={1}>{o.label}</Text>
                <Text style={{ fontSize: 12, color: c.textGhost }}>{o.count}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {extra}
    </View>
  );
});

/** Dates: a chip that opens a calendar right here (one day or a range). */
const DatesSection = React.memo(function DatesSection({ active, onChange, theme, tr }) {
  const c = theme.colors;
  const range = active[RANGE] || null;
  const [open, setOpen] = useState(false);
  const set = (r) => { const next = { ...active }; if (r) next[RANGE] = r; else delete next[RANGE]; onChange(next); };
  return (
    <View style={{ gap: 8 }}>
      <View style={st.chips}>
        <Pressable onPress={() => setOpen(v => !v)}
          style={({ pressed }) => [st.chip, {
            borderColor: range ? c.accent : c.border,
            backgroundColor: range ? hexToRgba(c.accent, 14) : 'transparent',
          }, pressed && { opacity: 0.75 }]}
          accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <Feather name="calendar" size={14} color={range ? c.accent : c.textSecondary} />
          <Text style={{ fontSize: 13.5, fontWeight: range ? '700' : '500', color: range ? c.accent : c.textPrimary }}>
            {range ? rangeLabel(range) : tr('notebook.filter.pickDates', 'Pick dates')}
          </Text>
          <Feather name={open ? 'chevron-up' : 'chevron-down'} size={14} color={c.textGhost} />
        </Pressable>
        {!!range && (
          <Pressable onPress={() => set(null)} hitSlop={10} style={[st.chip, { borderColor: c.border }]} accessibilityLabel={tr('notebook.filter.clearDates', 'Clear the dates')}>
            <Feather name="x" size={14} color={c.textSecondary} />
          </Pressable>
        )}
      </View>
      {open && (<>
        <DateRangeCalendar value={range} onChange={set} theme={theme} />
        <Text style={{ fontSize: 12, color: c.textGhost }}>{tr('notebook.filter.datesHint', 'Tap a day, then another for a range.')}</Text>
      </>)}
    </View>
  );
});

function NotebookFilterSheet({ visible, onClose, facets = [], active = {}, onChange, theme, tr, resultCount = null }) {
  const c = theme.colors;
  const [shown, setShown] = React.useState(2);
  React.useEffect(() => { if (!visible) setShown(2); }, [visible]);
  React.useEffect(() => {
    if (!visible || shown >= facets.length) return undefined;
    const id = requestAnimationFrame(() => setShown(n => n + 1));
    return () => cancelAnimationFrame(id);
  }, [visible, shown, facets.length]);
  const n = activeCount(active);
  const header = (
    <View style={st.head}>
      <Text style={[st.title, { color: c.textPrimary }]}>{tr('notebook.filter.title', 'Filters')}</Text>
      {n > 0 && (
        <View style={[st.badge, { backgroundColor: c.accent }]}><Text style={{ color: c.bgBase, fontSize: 11.5, fontWeight: '800' }}>{n}</Text></View>
      )}
      <View style={{ flex: 1 }} />
      <Pressable onPress={() => onChange({})} disabled={!n} hitSlop={10} style={[st.iconBtn, { opacity: n ? 1 : 0.35 }]}
        accessibilityLabel={tr('notebook.filter.clearAll', 'Clear all filters')}>
        <Feather name="rotate-ccw" size={17} color={c.textSecondary} />
      </Pressable>
      <Pressable onPress={onClose} hitSlop={10} style={st.iconBtn} accessibilityLabel={tr('common.close', 'Close')}>
        <Feather name="x" size={19} color={c.textSecondary} />
      </Pressable>
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.72} expandable eager header={header}>
      <ScrollView contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!facets.length && (
          <Text style={{ fontSize: 13.5, color: c.textGhost, textAlign: 'center', paddingVertical: 24 }}>
            {tr('notebook.filter.empty', 'Filters appear once the Library has different kinds of entries.')}
          </Text>
        )}
        {/* Progressive: the first sections with the sheet, then one per
            frame — no empty slide-up followed by everything at once. */}
        {facets.slice(0, shown).map(f => (
          <React.Fragment key={f.id}>
            <Section facet={f} active={active} onChange={onChange} theme={theme} tr={tr}
              extra={f.id === 'when' ? <DatesSection active={active} onChange={onChange} theme={theme} tr={tr} /> : null} />
          </React.Fragment>
        ))}
        {shown < facets.length && <View style={{ height: 120 }} />}
      </ScrollView>
      <View style={[st.footer, { borderTopColor: c.border }]}>
        <Pressable onPress={onClose} style={({ pressed }) => [st.show, { backgroundColor: c.accent }, pressed && { opacity: 0.88 }]}>
          <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 15 }}>
            {tr('notebook.filter.done', 'Done')}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const MemoSheet = React.memo(NotebookFilterSheet);

/**
 * The sheet with its OWN open/closed state. The Notebook screen calls
 * ref.open() — so opening or closing re-renders only this, not the whole
 * Notebook (every card, header, actions) right as the sheet starts to
 * animate, which was the freeze.
 */
const NotebookFilterHost = React.forwardRef(function NotebookFilterHost(props, ref) {
  const [visible, setVisible] = React.useState(false);
  React.useImperativeHandle(ref, () => ({ open: () => setVisible(true), close: () => setVisible(false) }), []);
  const close = React.useCallback(() => setVisible(false), []);
  return <MemoSheet {...props} visible={visible} onClose={close} />;
});

export default React.memo(NotebookFilterHost);

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingBottom: 10 },
  title: { fontSize: 17, fontWeight: '800' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 18, paddingBottom: 16, gap: 18 },
  section: { gap: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  sectionClear: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  list: { borderRadius: 12, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, height: 36 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14 },
  show: { height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
