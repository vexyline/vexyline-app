import { jobKindLabel, jobStatusLabel } from '../../features/jobs/jobKind';
import React, { memo, useRef, useState } from 'react';
import { View, Text, Pressable, PanResponder, LayoutAnimation, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import ProgressRing from './ProgressRing';
import { jobKind } from '../../features/jobs/jobKind';
import { hexToRgba } from '../../utils/colors';

import { reduceMotion } from '../../ui/motion';
const MAX_RINGS = 4;
const MAX_ROWS = 4;
const isRunning = (j) => j.status === 'running' || j.status === 'queued';
const pctOf = (j) => (typeof j.progress === 'number' ? Math.round(j.progress * 100) : null);

export default memo(function JobsDock({ jobs, theme, tr, onOpenAll, onOpenJob, onCancel }) {
  const [open, setOpen] = useState(false);
  const openAllRef = useRef(onOpenAll);
  openAllRef.current = onOpenAll;

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderRelease: (_, g) => { if (g.dy > 48 || g.vy > 0.6) openAllRef.current?.(); },
  })).current;

  if (!jobs.length) return null;
  const c = theme.colors;
  const running = jobs.filter(isRunning);
  const lead = running[0] || jobs[0];
  const leadPct = pctOf(lead);

  const toggle = () => {
    if (!reduceMotion()) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen(o => !o);
  };

  const headline = running.length
    ? tr('jobs.running', '{{length}} running', { length: running.length })
    : tr('jobs.allDone', 'All done');
  const sub = running.length
    ? [lead.title, lead.stepLabel,
       lead.detail, leadPct != null && `${leadPct}%`]
        .filter(Boolean).join(' · ')
    : lead.title;

  return (
    <View style={[st.wrap, { backgroundColor: c.bgElevated, borderColor: c.border }]} {...pan.panHandlers}>
      <Pressable onPress={toggle} style={st.bar} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <View style={st.rings}>
          {jobs.slice(0, MAX_RINGS).map((j) => {
            const k = jobKind(j.kind, j.status, theme);
            return (
              <View key={j.id} style={st.ringSlot}>
                <ProgressRing
                  size={26} progress={j.progress} icon={k.icon} color={k.color}
                  track={hexToRgba(k.color, 18)} done={j.status === 'done'} active={isRunning(j)}
                />
              </View>
            );
          })}
          {jobs.length > MAX_RINGS && (
            <Text style={[st.more, { color: c.textGhost }]}>+{jobs.length - MAX_RINGS}</Text>
          )}
        </View>
        <View style={st.text}>
          <Text style={[st.headline, { color: c.textPrimary }]} numberOfLines={1}>{headline}</Text>
          {!open && !!sub && <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>{sub}</Text>}
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.textGhost} />
      </Pressable>

      {open && (
        <View style={[st.list, { borderTopColor: c.border }]}>
          {jobs.slice(0, MAX_ROWS).map((j) => {
            const k = jobKind(j.kind, j.status, theme);
            const pct = pctOf(j);
            return (
              <Pressable key={j.id} style={st.row} onPress={() => {
                // Navigate FIRST; the dock folds once the next screen covers it
                // (folding first showed a jump at the top before the screen changed).
                onOpenJob(j);
                setTimeout(() => setOpen(false), 450);
              }}>
                <ProgressRing
                  size={30} progress={j.progress} icon={k.icon} color={k.color}
                  track={hexToRgba(k.color, 18)} done={j.status === 'done'} active={isRunning(j)}
                />
                <View style={st.text}>
                  <Text style={[st.rowTitle, { color: c.textPrimary }]} numberOfLines={1}>
                    {j.title || jobKindLabel(j.kind)}
                  </Text>
                  <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>
                    {isRunning(j)
                      ? [j.stepLabel, j.detail, pct != null && `${pct}%`]
                          .filter(Boolean).join(' · ') || tr('notebook.job.working', 'Working…')
                      : (j.error || jobStatusLabel(j.status))}
                  </Text>
                </View>
                {isRunning(j) ? (
                  <Pressable
                    onPress={() => onCancel(j.id)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={tr('common.cancel', "Cancel")}
                  >
                    <Feather name="x" size={16} color={c.textSecondary} />
                  </Pressable>
                ) : (j.artifactId || j.kind === 'chat' || j.kind === 'assistant') ? (
                  <Feather name="chevron-right" size={16} color={c.textGhost} />
                ) : null}
              </Pressable>
            );
          })}
          <Pressable onPress={onOpenAll} style={st.all}>
            <Text style={[st.allText, { color: c.accent }]}>{tr('jobs.all', 'All jobs')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
});

const st = StyleSheet.create({
  wrap: { marginHorizontal: 12, marginBottom: 6, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 48 },
  rings: { flexDirection: 'row', alignItems: 'center' },
  ringSlot: { marginRight: -4 },
  more: { fontSize: 11, marginLeft: 8, fontVariant: ['tabular-nums'] },
  text: { flex: 1, minWidth: 0 },
  headline: { fontSize: 13, fontWeight: '600' },
  sub: { fontSize: 11, marginTop: 1 },
  list: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  rowTitle: { fontSize: 14, fontWeight: '500' },
  all: { alignItems: 'center', paddingVertical: 10 },
  allText: { fontSize: 13, fontWeight: '600' },
});
