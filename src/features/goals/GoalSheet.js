/**
 * ONE GOAL, in a bottom sheet (round 122, asked: "when we click on a goal it opens in a bottom sheet,
 * and the layout with buttons should fit there correctly"). What it is, where and when it runs, what
 * it used today, its last checks — and its actions in an even two-column grid that wraps on any width
 * and in any language: Check now, Pause / Resume, Edit, Open the room, Remove.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../../components/ui/BottomSheet';
import { SheetScroll } from '../../components/sheets/EntitySheetKit';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { scheduleText } from './goals';
import { railsLine } from './RailsFields';
import { kindOf, KIND_ICON, setGoalState, runGoalAnywhere, deleteGoalAnywhere, runsOf } from './autonomy';

const OUTCOME_ICON = { acted: 'zap', nothing: 'minus', skipped: 'skip-forward', failed: 'alert-triangle', silent: 'minus' };

export default function GoalSheet({ goal, theme, t, roomTitle, assistantName, onClose, onChanged, onOpenRoom, onEdit }) {
  const c = theme.colors;
  const [runs, setRuns] = useState(null);
  const [busy, setBusy] = useState(null);
  const [more, setMore] = useState(false);
  useEffect(() => { let on = true; setRuns(null); if (goal) runsOf(goal).then(r => on && setRuns(r || [])).catch(() => on && setRuns([])); return () => { on = false; }; }, [goal]);
  if (!goal) return null;
  const kind = kindOf(goal);
  const kindLabel = { reminder: t('goals.kind.reminder', 'Reminder'), alarm: t('goals.kind.alarm', 'Alarm'), call: t('goals.kind.call', 'Web address call'), mission: t('goals.kind.mission', 'Mission'), watch: t('goals.kind.watch', 'Watch'), goal: t('goals.kind.goal', 'Goal') }[kind];
  const stateLabel = { active: t('goals.state.active', 'Running'), paused: t('goals.paused', 'paused'), done: t('goals.done', 'done'), stopped: t('goals.stopped', 'stopped') }[goal.state] || goal.state;
  const stateColor = goal.state === 'active' ? c.accent : goal.state === 'stopped' ? c.danger : c.textSecondary;
  const when = (iso) => (iso ? new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  const mine = goal.mine !== false;

  const act = async (name, fn, ok) => {
    setBusy(name);
    try {
      const r = await fn();
      if (r?.started === false) notify({ kind: 'info', icon: 'pause', text: serverText({ key: r.reason }) });
      else if (ok) notify({ kind: 'ok', icon: 'check', text: ok });
      onChanged?.();
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); } finally { setBusy(null); }
  };
  const remove = () => ConfirmDialogService.show({
    title: t('goals.removeQ', 'Remove this goal?'), message: goal.title, confirmLabel: t('goals.remove', 'Remove'), destructive: true,
    onConfirm: () => act('remove', () => deleteGoalAnywhere(goal), t('goals.removed', 'Removed')).then(() => onClose?.()),
  });

  const facts = [
    ['home', t('goals.facts.room', 'Room'), roomTitle || '—'],
    ['user', t('goals.facts.assistant', 'Assistant'), assistantName || goal.assistant || '—'],
    // Round 131 ("if it should react to each post, what does every 15 minutes mean?"): with a watch the
    // schedule is how often it LOOKS; it acts only when there is something new (or the condition holds).
    ['repeat', t('goals.facts.when', 'When'), goal.watch?.url
      ? `${scheduleText(goal.schedule, t)} — ${goal.watch.when === 'new' || !goal.watch.when ? t('goals.facts.looksNew', 'it looks this often and acts only on new items') : t('goals.facts.looksCond', 'it looks this often and acts only when its condition holds')}`
      : scheduleText(goal.schedule, t)],
    ['clock', t('goals.facts.next', 'Next check'), goal.state === 'active' ? when(goal.nextRunAt) : '—'],
    ...(kind !== 'reminder' && kind !== 'alarm' ? [['bar-chart-2', t('goals.facts.today', 'Today'), `${t('goals.todayRuns', '{{n}}/{{max}} today', { n: goal.today?.runs || 0, max: goal.runsPerDay || '—' })}${goal.today?.tokens ? ` · ${goal.today.tokens >= 1000 ? `${Math.round(goal.today.tokens / 1000)}k` : goal.today.tokens} ${t('autonomy.tokensShort', 'tokens')}` : ''}`]] : []),
    ['server', t('goals.facts.where', 'Runs'), goal.device ? t('autonomy.onDevice', 'on this device') : t('goals.facts.onHost', 'on its host')],
    ...(goal.watch?.url ? [['eye', t('goals.facts.watch', 'Watches'), goal.watch.url.replace(/^https?:\/\//, '').slice(0, 60)]] : []),
    ...(goal.until ? [['flag', t('goals.facts.until', 'Until'), when(goal.until)]] : []),
    // Round 123: what it follows and its rules.
    // Sources the watch does not already show (the same feed in both was shown twice).
    ...(sourcesShown(goal).length ? [['rss', t('goals.facts.sources', 'Follows'), sourcesShown(goal).map(u => u.replace(/^https?:\/\//, '').slice(0, 40)).join(', ')]] : []),
    ...(railsLine(goal.rails, t) ? [['shield', t('goals.facts.rules', 'Rules'), railsLine(goal.rails, t)]] : []),
  ];
  const text = String(goal.action === 'notify' ? goal.text || goal.instruction : goal.instruction || '');
  const buttons = [
    goal.state !== 'done' && mine ? { key: 'run', icon: 'play', label: t('goals.runNow', 'Check now'), on: () => act('run', () => runGoalAnywhere(goal), t('goals.started', 'Checking — the result appears in the room')) } : null,
    goal.state === 'active' ? { key: 'pause', icon: 'pause', label: t('goals.pause', 'Pause'), on: () => act('pause', () => setGoalState(goal, 'paused'), t('goals.pausedOk', 'Paused')) }
      : goal.state === 'paused' || goal.state === 'stopped' ? { key: 'pause', icon: 'play-circle', label: t('goals.resume', 'Turn on'), on: () => act('pause', () => setGoalState(goal, 'active'), t('goals.resumed', 'Running again')) } : null,
    mine && onEdit ? { key: 'edit', icon: 'edit-2', label: t('goals.edit', 'Change'), on: () => onEdit(goal) } : null,
    onOpenRoom ? { key: 'room', icon: 'message-circle', label: t('goals.openRoom', 'Open the room'), on: () => onOpenRoom(goal) } : null,
    mine ? { key: 'remove', icon: 'trash-2', label: t('goals.remove', 'Remove'), danger: true, on: remove } : null,
  ].filter(Boolean);

  const header = (
    <View style={st.head}>
      <View style={[st.badge, { backgroundColor: c.accentMuted }]}><Feather name={KIND_ICON[kind]} size={20} color={c.accent} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{goal.title || kindLabel}</Text>
        <View style={st.metaRow}>
          <Text style={{ color: c.textGhost, fontSize: 13 }}>{kindLabel}</Text>
          <View style={[st.pill, { borderColor: stateColor }]}>
            <View style={[st.dot, { backgroundColor: stateColor }]} />
            <Text style={{ color: stateColor, fontSize: 12, fontWeight: '600' }}>{stateLabel}</Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <BottomSheet visible onClose={onClose} header={header} snapTo={0.72} eager>
      <SheetScroll>
        <View style={st.body}>
          {/* What it does */}
          {!!text && (
            <Pressable onPress={() => setMore(v => !v)} style={[st.textBox, { backgroundColor: c.bgElevated, borderColor: c.border }]} accessibilityRole="button">
              <Text style={{ color: c.textPrimary, fontSize: 15, lineHeight: 21 }} numberOfLines={more ? undefined : 4}>{text}</Text>
              {text.length > 180 && <Text style={{ color: c.accent, fontSize: 13, marginTop: 6 }}>{more ? t('common.less', 'Less') : t('common.more', 'More')}</Text>}
            </Pressable>
          )}
          {/* Mission steps */}
          {goal.mission && goal.plan?.length ? (
            <View style={[st.card, { borderColor: c.border }]}>
              {goal.plan.map((s, i) => (
                <View key={`${i}:${s.title}`} style={st.step}>
                  <Feather name={s.status === 'done' ? 'check-circle' : s.status === 'doing' ? 'loader' : 'circle'} size={15} color={s.status === 'done' ? c.accent : c.textGhost} />
                  <Text style={{ flex: 1, color: s.status === 'done' ? c.textSecondary : c.textPrimary, fontSize: 14 }} numberOfLines={2}>{s.title}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {/* Facts */}
          <View style={[st.card, { borderColor: c.border }]}>
            {facts.map(([icon, k, v], i) => (
              <View key={k} style={[st.fact, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                <Feather name={icon} size={15} color={c.textGhost} />
                <Text style={[st.factK, { color: c.textSecondary }]} numberOfLines={1}>{k}</Text>
                <Text style={[st.factV, { color: c.textPrimary }]} numberOfLines={2}>{v}</Text>
              </View>
            ))}
          </View>
          {/* Actions: an even grid — two a row, wrapping; every label fits (two lines at most). */}
          <View style={st.grid}>
            {buttons.map(b => (
              <Pressable key={b.key} onPress={busy ? undefined : b.on} accessibilityRole="button" accessibilityLabel={b.label}
                style={({ pressed }) => [st.btn, { backgroundColor: b.danger ? 'transparent' : c.bgElevated, borderColor: b.danger ? c.danger : c.border, opacity: pressed || (busy && busy !== b.key) ? 0.6 : 1 }]}>
                {busy === b.key ? <ActivityIndicator size="small" color={b.danger ? c.danger : c.textPrimary} />
                  : <Feather name={b.icon} size={16} color={b.danger ? c.danger : c.textPrimary} />}
                <Text style={{ color: b.danger ? c.danger : c.textPrimary, fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'center' }} numberOfLines={2}>{b.label}</Text>
              </Pressable>
            ))}
          </View>
          {/* Last checks */}
          <Text style={[st.section, { color: c.textGhost }]}>{t('goals.lastChecks', 'Last checks')}</Text>
          {runs === null ? <ActivityIndicator color={c.accent} style={{ marginVertical: 12 }} />
            : runs.length ? (
              <View style={[st.card, { borderColor: c.border }]}>
                {runs.slice(0, 8).map((r, i) => (
                  <View key={`${r.at}:${i}`} style={[st.run, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                    <Feather name={OUTCOME_ICON[r.outcome] || 'circle'} size={14} color={r.outcome === 'failed' ? c.danger : r.outcome === 'acted' ? c.accent : c.textGhost} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: c.textGhost, fontSize: 12 }}>{when(r.at)}{r.tokens ? ` · ${r.tokens} ${t('autonomy.tokensShort', 'tokens')}` : ''}</Text>
                      {!!r.summary && <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 19 }} numberOfLines={3}>{r.summary}</Text>}
                    </View>
                  </View>
                ))}
              </View>
            ) : <Text style={{ color: c.textGhost, fontSize: 14, paddingHorizontal: 4 }}>{t('goals.noChecks', 'No checks yet.')}</Text>}
        </View>
      </SheetScroll>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', lineHeight: 23 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  body: { paddingHorizontal: 16, paddingBottom: 28, gap: 12 },
  textBox: { borderWidth: 1, borderRadius: 14, padding: 14 },
  card: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  factK: { width: 96, fontSize: 13 },
  factV: { flex: 1, minWidth: 0, fontSize: 14, textAlign: 'right' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btn: { flexGrow: 1, flexBasis: '46%', minHeight: 46, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  section: { fontSize: 12, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 4, paddingHorizontal: 4 },
  run: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
});

/** A goal's sources, without the page its watch already shows. Pure — tested. */
export function sourcesShown(goal) {
  const norm = (u) => String(u || '').replace(/^https?:\/\//, '').replace(/\/+$/, '').toLowerCase();
  const w = norm(goal?.watch?.url);
  return (goal?.rails?.sources || []).filter(u => norm(u) && norm(u) !== w);
}
