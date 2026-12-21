/**
 * A PROJECT'S HISTORY (round 161 — "integrate more wow effects", on round 160's "fast and optimized git …
 * inside vexyline"): every change to a project of a server's Library as a timeline — who made it (a
 * person, or an assistant for them), when, which files — and its branches: copies changed apart from
 * the live project, merged back line by line. Tap a change to see its lines (ProjectChangeScreen) and
 * bring that version back. Restoring and merging need the right to change the server's Library (the
 * host checks; the buttons show only to those who have it).
 *
 *   navigate('ProjectHistory', { serverId, entryId, title? })
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl, ActivityIndicator, Platform } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation, Easing } from 'react-native-reanimated';
// Round 173 — "When I entered to history page in android app the back button and expanding or minimizing
// … wasn't possible and also app navigation stopped working": Reanimated's entering animations (one per
// change, up to 60, while the screen slid in) are a known way to hang Android. The web keeps them.
const enter = (anim) => (Platform.OS === 'web' ? anim : undefined);
import { useSelector } from 'react-redux';

import { instantBack } from '../../features/navigation/instantBack';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import { ScreenHeader } from '../../components/chrome/BarKit';
import Skeleton from '../../components/ui/Skeleton';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { celebrate } from '../../ui/celebrate';
import { useReduceMotion } from '../../ui/motion';
import { onServerEvent } from '../../services/server/instances';
import { loadHistory, mergeBranch, deleteBranch, kindOf, titleOf, whoOf, agoOf, byDay, clashText, historyError, undoneBy, MARKS } from '../../services/server/projectHistory';

/** The confirm dialog as a promise: true when confirmed. */
export const ask = (opts) => new Promise((resolve) => ConfirmDialogService.show({ ...opts, onConfirm: () => resolve(true), onCancel: () => resolve(false) }));

export { MARKS };

export default function ProjectHistoryScreen({ route, navigation }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: true });
  const s = makeStyles(theme);
  const c = theme.colors;
  const { serverId, entryId } = route.params || {};
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId) || null);

  const [branch, setBranch] = useState('main');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [clashes, setClashes] = useState(null);   // a merge stopped: [{ path, kind, line }]
  const [older, setOlder] = useState(false);       // round 165: a page further back is coming
  const seq = useRef(0);
  // Round 173: the server as it is now, read when loading — `load` used to depend on the server's object,
  // which changes with every live update of it, and each change cleared and reloaded the whole page.
  const serverNow = useRef(server);
  serverNow.current = server;

  const load = useCallback(async (on = branch) => {
    const mine = ++seq.current;
    try {
      const r = await loadHistory(serverNow.current, entryId, on === 'main' ? null : on);
      if (mine === seq.current) { setData(r); setError(null); }
    } catch (e) {
      if (mine !== seq.current) return;
      // The branch went (merged and deleted elsewhere): back to the live project.
      if (on !== 'main' && e?.key === 'server.history.noBranch') { setBranch('main'); return; }
      setError(historyError(e, t));
    }
  }, [serverId, entryId, branch, t]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setData(null); setClashes(null); load(branch); }, [branch, load]);

  // Round 165: the next 60 further back, after the ones shown (the host keeps up to 300 a branch).
  const loadOlder = useCallback(async () => {
    const last = data?.commits?.[data.commits.length - 1];
    if (!last || older) return;
    const mine = seq.current;
    setOlder(true);
    try {
      const r = await loadHistory(serverNow.current, entryId, branch === 'main' ? null : branch, last.id);
      if (mine === seq.current) setData(d => (d ? { ...d, commits: [...d.commits, ...(r?.commits || []).filter(x => !d.commits.some(y => y.id === x.id))], more: !!r?.more } : d));
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: historyError(e, t) });
    } finally { setOlder(false); }
  }, [data, older, entryId, branch, t]);

  // Live: a change made anywhere (a phone, an assistant) shows here as it lands.
  useEffect(() => {
    let timer = null;
    const off = onServerEvent((_, e) => {
      if (e?.t !== 'snb.changed' || e.d?.server !== serverId || e.d?.entry?.id !== entryId) return;
      clearTimeout(timer);
      timer = setTimeout(() => load(), 600);
    });
    return () => { off(); clearTimeout(timer); };
  }, [serverId, entryId, load]);

  const refresh = useCallback(async () => { setRefreshing(true); await load(); setRefreshing(false); }, [load]);
  const days = useMemo(() => byDay(data?.commits || [], t), [data, t]);
  // Round 163: a change taken back says so on the timeline and on its page (Undo there again did nothing).
  const undone = useMemo(() => undoneBy(data?.commits || []), [data]);
  const byId = useMemo(() => new Map((data?.commits || []).map(x => [x.id, x])), [data]);
  const current = useMemo(() => (data?.branches || []).find(b => b.name === branch) || null, [data, branch]);
  const canEdit = !!data?.canEdit;

  const merge = useCallback(async (prefer = null) => {
    const ok = prefer || await ask({
      title: t('history.merge.title', 'Merge “{{branch}}” into the live project?', { branch }),
      message: t('history.merge.body', 'Its changes go into the live project, file by file and line by line; what changed there meanwhile stays. It is a new change: you can bring back the version before it.'),
      confirmLabel: t('history.merge.action', 'Merge'),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await mergeBranch(server, entryId, branch, { prefer, deleteBranch: true });
      if (r?.conflicts?.length) { setClashes(r.conflicts); return; }
      if (r?.nothing) { notify({ kind: 'info', icon: 'info', text: t('history.merge.nothing', 'The branch has no changes to merge.') }); return; }
      setClashes(null);
      celebrate();
      notify({ kind: 'ok', icon: 'git-merge', text: t('history.merge.done', 'Merged — {{n}} files changed in the live project.', { n: (r.added || 0) + (r.changed || 0) + (r.removed || 0) }) });
      setBranch('main');
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: historyError(e, t) });
    } finally { setBusy(false); }
  }, [server, entryId, branch, t]);

  const drop = useCallback(async () => {
    const ok = await ask({
      title: t('history.branchDelete.title', 'Delete the branch “{{branch}}”?', { branch }),
      message: t('history.branchDelete.body', 'Its changes are deleted with it. The live project stays as it is.'),
      confirmLabel: t('common.delete', 'Delete'), destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try { await deleteBranch(server, entryId, branch); setBranch('main'); } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: historyError(e, t) }); } finally { setBusy(false); }
  }, [server, entryId, branch, t]);

  const open = useCallback((commit, undoneAt = null, of = null) => navigation.navigate('ProjectChange', { serverId, entryId, commit, canEdit, branch: branch === 'main' ? null : branch, undoneAt, ofTitle: of ? titleOf(of, t) : null }), [navigation, serverId, entryId, canEdit, branch, t]);

  let row = 0;
  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} backLabel={t('common.back', 'Back')}
        title={t('history.heading', 'History')} subtitle={data?.title || route.params?.title || ''} icon="clock" />

      <ScrollView contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 40 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.accent} />}>
        {/* Branches: the live project, then each copy changed apart from it. */}
        {!!data?.branches?.length && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            <Chip theme={theme} on={branch === 'main'} icon="radio" label={t('history.live', 'Live')} onPress={() => setBranch('main')} />
            {data.branches.map(b => (
              <Chip key={b.name} theme={theme} on={branch === b.name} icon="git-branch" label={b.name}
                badge={b.ahead ? `+${b.ahead}` : null} onPress={() => setBranch(b.name)} />
            ))}
          </ScrollView>
        )}

        {branch !== 'main' && !!current && (
          <Animated.View entering={enter(FadeInDown.duration(220))} style={s.branchCard}>
            <View style={s.branchHead}>
              <Feather name="git-branch" size={16} color={c.accent} />
              <Text style={s.branchTitle} numberOfLines={1}>{current.name}</Text>
            </View>
            <Text style={s.branchBody}>
              {t('history.branch.body', 'Changed apart from the live project — {{n}} changes since it started. The live app stays as it is until the branch is merged.', { n: current.ahead || 0 })}
            </Text>
            {/* Round 164: what merging would bring, file by file and line by line — before deciding. */}
            {!!current.ahead && (
              <Pressable onPress={() => navigation.navigate('ProjectChange', { serverId, entryId, canEdit, preview: current.name })} style={s.previewLink} accessibilityRole="button">
                <Feather name="eye" size={14} color={c.accent} />
                <Text style={s.previewLinkTxt}>{t('history.preview.open', 'See what it changes')}</Text>
                <Feather name="chevron-right" size={14} color={c.accent} />
              </Pressable>
            )}
            {!!clashes && (
              <View style={s.clashBox}>
                <Text style={s.clashTitle}>{t('history.clash.title', 'Both sides changed the same places:')}</Text>
                {clashes.slice(0, 8).map(x => (
                  <Text key={x.path} style={s.clashLine} numberOfLines={2}><Text style={s.mono}>{x.path}</Text> — {clashText(x, t)}</Text>
                ))}
                <Text style={s.branchBody}>{t('history.clash.choose', 'Which version of those files should the live project keep?')}</Text>
                <View style={s.row}>
                  <Btn theme={theme} label={t('history.clash.keepBranch', 'The branch’s')} icon="git-branch" onPress={() => merge('branch')} disabled={busy} primary />
                  <Btn theme={theme} label={t('history.clash.keepLive', 'The live one’s')} icon="radio" onPress={() => merge('main')} disabled={busy} />
                </View>
              </View>
            )}
            {canEdit && !clashes && (
              <View style={s.row}>
                <Btn theme={theme} label={t('history.merge.action', 'Merge')} icon="git-merge" onPress={() => merge()} disabled={busy || !current.ahead} primary />
                <Btn theme={theme} label={t('history.branchDelete.action', 'Delete branch')} icon="trash-2" onPress={drop} disabled={busy} danger />
              </View>
            )}
          </Animated.View>
        )}

        {!data && !error && (
          <View style={{ gap: 14 }}>
            <Skeleton.Block h={12} w={90} r={6} />
            <Skeleton.Rows rows={5} rowH={64} inset={0} />
          </View>
        )}
        {!!error && (
          <Pressable onPress={() => load()} style={s.empty}>
            <Feather name="wifi-off" size={22} color={c.textGhost} />
            <Text style={s.emptyTxt}>{error}</Text>
            <Text style={s.retry}>{t('common.retry', 'Try again')}</Text>
          </Pressable>
        )}
        {!!data && !data.commits?.length && (
          <View style={s.empty}>
            <Feather name="clock" size={22} color={c.textGhost} />
            <Text style={s.emptyTxt}>{t('history.empty', 'No changes recorded yet. Every change — yours, your phones’, your assistants’ — will show here.')}</Text>
          </View>
        )}

        {days.map(g => (
          <View key={g.key} style={s.day}>
            {!!g.label && <Text style={s.dayLabel}>{g.label}</Text>}
            {g.commits.map((cm, i) => {
              const n = row++;
              const last = i === g.commits.length - 1;
              const by = undone.get(cm.id) || null;
              const of = byId.get(/^Undid (c_\w+)$/.exec(cm.message || '')?.[1]) || null;
              return <Step key={cm.id} theme={theme} t={t} commit={cm} newest={n === 0} last={last} index={n} undone={!!by} of={of} onPress={() => open(cm, by?.updatedAt || null, of)} />;
            })}
          </View>
        ))}
        {!!data?.more && (
          <Pressable onPress={loadOlder} disabled={older} style={s.olderBtn} accessibilityRole="button" accessibilityState={{ busy: older }}>
            {older ? <ActivityIndicator size="small" color={c.accent} /> : <Feather name="chevron-down" size={15} color={c.accent} />}
            <Text style={s.olderTxt}>{t('history.older', 'Show earlier changes')}</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

/** One change on the timeline: its mark on the rail, then what, who and when. */
function Step({ theme, t, commit, newest, last, index, undone = false, of = null, onPress }) {
  const s = makeStyles(theme);
  const c = theme.colors;
  const kind = kindOf(commit);
  const mark = MARKS[kind] || MARKS.person;
  const tint = c[mark.tone] || c.accent;
  // An undo names what it took back when that change is on the page.
  const title = kind === 'undo' && of ? t('history.title.undidOf', 'Took back “{{what}}”', { what: titleOf(of, t) }) : titleOf(commit, t);
  return (
    <Animated.View entering={enter(FadeInDown.delay(Math.min(index, 12) * 35).duration(260))}>
      <Pressable onPress={onPress} style={({ pressed }) => [s.step, pressed && { opacity: 0.75 }]}
        accessibilityRole="button" accessibilityLabel={`${title}${undone ? `, ${t('history.undone.tag', 'taken back')}` : ''}, ${whoOf(commit, t)}, ${agoOf(commit.updatedAt, t)}`}>
        <View style={s.rail}>
          <View style={[s.line, last && s.lineEnd]} />
          {newest && <Pulse color={tint} />}
          <View style={[s.dot, { backgroundColor: `${tint}22`, borderColor: tint }]}>
            <Feather name={mark.icon} size={10} color={tint} />
          </View>
        </View>
        <View style={[s.card, undone && { opacity: 0.62 }]}>
          <Text style={[s.cardTitle, undone && { textDecorationLine: 'line-through' }]} numberOfLines={2}>{title}</Text>
          <Text style={s.meta} numberOfLines={1}>{whoOf(commit, t)} · {agoOf(commit.updatedAt, t)}</Text>
          <View style={s.counts}>
            {!!commit.added && <Count theme={theme} n={commit.added} sign="+" tone="online" />}
            {!!commit.changed && <Count theme={theme} n={commit.changed} sign="~" tone="warning" />}
            {!!commit.removed && <Count theme={theme} n={commit.removed} sign="−" tone="danger" />}
            {commit.branch !== 'main' && <Text style={[s.meta, { marginTop: 0 }]}><Feather name="git-branch" size={10} /> {commit.branch}</Text>}
            {undone && <Text style={[s.meta, { marginTop: 0, color: c.warning }]}><Feather name="corner-up-left" size={10} /> {t('history.undone.tag', 'taken back')}</Text>}
          </View>
        </View>
        <Feather name="chevron-right" size={16} color={c.textGhost} style={{ alignSelf: 'center' }} />
      </Pressable>
    </Animated.View>
  );
}

/** The newest change breathes: a soft ring around its mark (none with "reduce motion"). */
function Pulse({ color }) {
  const reduce = useReduceMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduce) return undefined;
    v.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
    return () => cancelAnimation(v);
  }, [reduce, v]);
  const style = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - v.value), transform: [{ scale: 1 + v.value * 1.3 }] }));
  if (reduce) return null;
  return <Animated.View pointerEvents="none" style={[pulseStyle.ring, { borderColor: color }, style]} />;
}
const pulseStyle = StyleSheet.create({ ring: { position: 'absolute', top: 14, left: 4, width: 22, height: 22, borderRadius: 11, borderWidth: 2 } });

function Count({ theme, n, sign, tone }) {
  const tint = theme.colors[tone] || theme.colors.accent;
  return <Text style={[makeStyles(theme).count, { color: tint, backgroundColor: `${tint}1f` }]}>{sign}{n}</Text>;
}

function Chip({ theme, on, icon, label, badge, onPress }) {
  const s = makeStyles(theme);
  const c = theme.colors;
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: `${c.accent}22`, borderColor: c.accent }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
      <Feather name={icon} size={12} color={on ? c.accent : c.textSecondary} />
      <Text style={[s.chipTxt, on && { color: c.accent }]} numberOfLines={1}>{label}</Text>
      {!!badge && <Text style={s.chipBadge}>{badge}</Text>}
    </Pressable>
  );
}

export function Btn({ theme, label, icon, onPress, disabled, primary, danger }) {
  const c = theme.colors;
  const s = makeStyles(theme);
  const fg = primary ? '#fff' : danger ? c.danger : c.textPrimary;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => [s.btn, primary && { backgroundColor: c.accent, borderColor: c.accent }, danger && { borderColor: `${c.danger}88` }, (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 }]}>
      <Feather name={icon} size={14} color={fg} />
      <Text style={[s.btnTxt, { color: fg }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const cache = new WeakMap();
export function makeStyles(theme) {
  let s = cache.get(theme);
  if (s) return s;
  const c = theme.colors;
  s = StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bgBase },
    scroll: { padding: 16, gap: 16 },
    chips: { gap: 8, paddingRight: 16 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.bgElevated, maxWidth: 220 },
    chipTxt: { fontSize: 13, color: c.textSecondary, fontWeight: '600', flexShrink: 1 },
    chipBadge: { fontSize: 11, color: c.online, fontWeight: '700' },
    branchCard: { backgroundColor: c.bgElevated, borderRadius: 14, padding: 14, gap: 10, borderWidth: 1, borderColor: `${c.accent}55` },
    branchHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    branchTitle: { fontSize: 15, fontWeight: '700', color: c.textPrimary, flex: 1 },
    branchBody: { fontSize: 13, color: c.textSecondary, lineHeight: 18 },
    clashBox: { gap: 6, padding: 10, borderRadius: 10, backgroundColor: `${c.warning}14`, borderWidth: 1, borderColor: `${c.warning}55` },
    clashTitle: { fontSize: 13, fontWeight: '700', color: c.textPrimary },
    clashLine: { fontSize: 12, color: c.textSecondary, lineHeight: 17 },
    mono: { fontFamily: theme.typography?.fontFamilyMono, color: c.textPrimary },
    row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
    olderBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
    olderTxt: { color: c.accent, fontWeight: '700', fontSize: 14 },
    previewLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
    previewLinkTxt: { color: c.accent, fontWeight: '700', fontSize: 13.5 },
    btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.bgSurface },
    btnTxt: { fontSize: 13, fontWeight: '600' },
    empty: { alignItems: 'center', gap: 10, paddingVertical: 36, paddingHorizontal: 20 },
    emptyTxt: { fontSize: 13, color: c.textGhost, textAlign: 'center', lineHeight: 19 },
    retry: { fontSize: 13, color: c.accent, fontWeight: '600' },
    day: { gap: 0 },
    dayLabel: { fontSize: 12, fontWeight: '700', color: c.textGhost, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6, marginLeft: 36 },
    step: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
    rail: { width: 30, alignItems: 'center' },
    line: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: c.border },
    lineEnd: { bottom: '50%' },
    dot: { marginTop: 16, width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bgBase },
    card: { flex: 1, paddingVertical: 12, paddingHorizontal: 12, marginVertical: 4, borderRadius: 12, backgroundColor: c.bgElevated, gap: 3 },
    cardTitle: { fontSize: 14, fontWeight: '600', color: c.textPrimary, lineHeight: 19 },
    meta: { fontSize: 12, color: c.textGhost, marginTop: 1 },
    counts: { flexDirection: 'row', gap: 6, marginTop: 6, alignItems: 'center', flexWrap: 'wrap' },
    count: { fontSize: 11, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontFamily: theme.typography?.fontFamilyMono },
  });
  cache.set(theme, s);
  return s;
}
