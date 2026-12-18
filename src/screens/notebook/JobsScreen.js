import { useIsFocused } from '@react-navigation/native';
import Skeleton from '../../components/ui/Skeleton';
import { jobKindLabel, jobStatusLabel } from '../../features/jobs/jobKind';
/**
 * Every job: running first, then recent (from SQLite). A row expands to its
 * steps; running jobs can be cancelled; finished ones open what they made
 * (artifact, room, assistant design) through features/jobs/openJob.
 *
 * Replaces a screen that imported three components that never existed and
 * was not registered in any navigator.
 */
import { t as tx } from '../../i18n';
import { instantBack } from '../../features/navigation/instantBack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, SectionList, Pressable, StyleSheet, TextInput } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector, useStore } from 'react-redux';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import { ScreenHeader } from '../../components/chrome/BarKit';
import ProgressRing from '../../components/jobs/ProgressRing';
import { selectLiveJobs } from '../../store/slices/jobsSlice';
import { recentJobs, stepsForJob } from '../../db/jobs';
import { cancelJob } from '../../services/jobs/jobs';
import { jobKind } from '../../features/jobs/jobKind';
import { openJob } from '../../features/jobs/openJob';
import { hexToRgba } from '../../utils/colors';
import { useHostJobs } from '../../components/jobs/HostJobs';
import { cmp } from '../../utils/compare';

const isRunning = (j) => j.status === 'running' || j.status === 'queued';

// Steps per job, kept between openings (and prefetched for the first rows):
// opening details shows them at once instead of waiting on the database.
const stepsCache = new Map();
const prefetchSteps = (id) => (stepsCache.has(id) ? Promise.resolve(stepsCache.get(id))
  : stepsForJob(id).then((st2) => { stepsCache.set(id, st2); return st2; }).catch(() => []));

// The last list seen: the screen opens with it, then refreshes quietly.
let historyCache = null;   // null = not read yet (skeleton, not "nothing has run")

/** A host job's steps, in the same look as a phone job's (round 45 O1). */
function HostSteps({ job, theme, t, onAnswer }) {
  const c = theme.colors;
  const [text, setText] = useState('');
  const lines = job.hostLines || [];
  const icon = (k) => (k === 'file' ? 'file' : k === 'plan' ? 'list' : k === 'text' ? 'message-square' : k === 'status' ? 'flag' : 'chevron-right');
  return (
    <View style={st.steps}>
      <Text style={[st.meta, { color: c.textGhost }]}>{new Date(job.createdAt).toLocaleString()}</Text>
      {lines.length ? lines.map((l, i) => (
        <View key={i} style={st.step}>
          <Feather name={icon(l.kind)} size={12} color={c.textSecondary} />
          <Text style={[st.stepTxt, { color: c.textSecondary }]} numberOfLines={3}>{String(l.text || '').replace(/^\$ /, '')}</Text>
        </View>
      )) : (
        <Text style={[st.meta, { color: c.textGhost }]}>{job.detail || job.error || (isRunning(job) ? t('notebook.job.working', 'Working…') : t('jobs.noSteps', 'No steps recorded.'))}</Text>
      )}
      {!!job.blocked && !!job.hostJob?.input?.workspace && (
        <View style={st.answerRow}>
          <TextInput value={text} onChangeText={setText} placeholder={t('hostJobs.answer', 'Your answer…')} placeholderTextColor={c.textGhost}
            style={[st.answer, { color: c.textPrimary, borderColor: c.border }]} onSubmitEditing={() => { onAnswer(job, text); setText(''); }} />
          <Pressable onPress={() => { onAnswer(job, text); setText(''); }} hitSlop={8} accessibilityLabel={t('common.send', 'Send')}>
            <Feather name="send" size={18} color={c.accent} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const JobRow = React.memo(function JobRow({ job, theme, t, expanded, onToggle, onOpen, onCancel, onAnswer }) {
  const c = theme.colors;
  const k = jobKind(job.kind, job.status, theme);
  const [steps, setSteps] = useState(() => stepsCache.get(job.id) || null);
  useEffect(() => {
    if (!expanded || job.host) return;
    // A running job's steps change: refresh; a finished one is cached.
    if (isRunning(job)) stepsCache.delete(job.id);
    prefetchSteps(job.id).then(setSteps);
  }, [expanded, job.id, job.status]);   // eslint-disable-line react-hooks/exhaustive-deps

  const when = new Date(job.createdAt).toLocaleString();
  const status = isRunning(job)
    ? [job.stepLabel, job.detail].filter(Boolean).join(' · ') || t('notebook.job.working', 'Working…')
    : job.status === 'error'
      ? (job.error || t('jobs.status.error', 'Failed'))
      : job.blocked ? t('hostJobs.blocked', 'Needs you') : jobStatusLabel(job.status);

  return (
    <View style={[st.row, { borderColor: c.border }]}>
      <Pressable onPress={() => onToggle(job.id)} style={st.head}>
        <View>
          <ProgressRing
            size={30} progress={job.progress} icon={k.icon} color={k.color}
            track={hexToRgba(k.color, 18)} done={job.status === 'done'} active={isRunning(job)}
          />
          {/* On a host (round 43 J1): the same row, marked. */}
          {!!job.host && (
            <View style={[st.hostMark, { backgroundColor: c.bgBase, borderColor: c.border }]} accessibilityLabel={t('hostJobs.onHost', 'On {{host}}', { host: job.hostName || t('hostJobs.aHost', 'your host') })}>
              <Feather name="server" size={9} color={c.textSecondary} />
            </View>
          )}
        </View>
        <View style={st.text}>
          <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>
            {job.title || jobKindLabel(job.kind)}
          </Text>
          <Text style={[st.sub, { color: job.status === 'error' ? c.danger : job.blocked ? c.accent : c.textGhost }]} numberOfLines={2}>
            {`${jobKindLabel(job.kind)}${job.host ? ` · ${job.hostName || t('hostJobs.aHost', 'your host')}` : ''} · ${status}`}
          </Text>
        </View>
        {isRunning(job) ? (
          <Pressable onPress={() => (job.host ? onCancel(job) : cancelJob(job.id))} hitSlop={10} accessibilityLabel={t('common.cancel', 'Cancel')}>
            <Feather name="x-circle" size={18} color={c.textSecondary} />
          </Pressable>
        ) : (
          <Pressable onPress={() => onOpen(job)} hitSlop={10} accessibilityLabel={t('jobs.open', 'Open')}>
            <Feather name="arrow-right-circle" size={18} color={c.accent} />
          </Pressable>
        )}
      </Pressable>
      {expanded && !!job.host && <HostSteps job={job} theme={theme} t={t} onAnswer={onAnswer} />}
      {expanded && !job.host && (
        <View style={st.steps}>
          <Text style={[st.meta, { color: c.textGhost }]}>{when}</Text>
          {steps?.length ? steps.map(sp => (
            <View key={sp.id} style={st.step}>
              <Feather
                name={sp.status === 'done' ? 'check' : sp.status === 'error' ? 'alert-triangle' : sp.status === 'cancelled' || !isRunning(job) ? 'x' : 'loader'}
                size={12}
                color={sp.status === 'error' ? c.danger : c.textSecondary}
              />
              <Text style={[st.stepTxt, { color: c.textSecondary }]} numberOfLines={3}>
                {sp.label || sp.kind}
                {sp.detail?.error ? ` — ${sp.detail.error}` : ''}
                {sp.detail?.pages ? tx('notebook.ui.jobsScreen.pagesPageS', ' — {{pages}} page(s)', { pages: sp.detail.pages }) : ''}
                {sp.detail?.chunks ? tx('notebook.ui.jobsScreen.chunksPassageS', ' — {{chunks}} passage(s)', { chunks: sp.detail.chunks }) : ''}
              </Text>
            </View>
          )) : (
            <Text style={[st.meta, { color: c.textGhost }]}>
              {steps ? t('jobs.noSteps', 'No steps recorded.') : '…'}
            </Text>
          )}
        </View>
      )}
    </View>
  );
});

const NO_JOBS = [];
const noJobs = () => NO_JOBS;

export default function JobsScreen({ navigation, route }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: route?.name !== 'JobsView' });   // over a room: no tab bar
  const store = useStore();
  // Off screen (another tab on top) it must not work: live job updates would
  // re-sort and re-render this list on every progress tick, everywhere.
  const focused = useIsFocused();
  const live = useSelector(focused ? selectLiveJobs : noJobs);
  const [history, setHistory] = useState(historyCache);
  const loaded = history !== null;
  const [limit, setLimit] = useState(30);
  const [openId, setOpenId] = useState(route.params?.focusJobId ?? null);

  // 30 at a time (Show more), refreshed quietly; not reloaded every time a
  // job finishes — live jobs are already merged in below.
  // Infinite scroll: near the end → the next 30, one load at a time, a small
  // spinner at the bottom; stops when nothing older is left. (The Show more
  // button kept taking taps while it loaded.)
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  useEffect(() => {
    let alive = true;
    recentJobs(limit).then((h) => {
      if (!alive) return;
      historyCache = h;
      setHistory(h);
      setHasMore(h.length >= limit);
      setLoadingMore(false);
      h.slice(0, 8).forEach(j => prefetchSteps(j.id));   // details ready before you tap
    }).catch(() => setLoadingMore(false));
    return () => { alive = false; };
  }, [limit]);
  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setLimit(l => l + 30);
  }, [loadingMore, hasMore]);

  // ONE list (round 43 J1): this phone's jobs and your hosts', the same rows.
  const host = useHostJobs(focused);
  const rows = useMemo(() => {
    const byId = new Map((history || []).map(j => [j.id, j]));
    live.forEach(j => byId.set(j.id, { ...byId.get(j.id), ...j }));   // live wins
    host.rows.forEach(j => byId.set(j.id, j));
    return [...byId.values()].sort((a, x) => cmp(x.createdAt, a.createdAt));
  }, [history, live, host.rows]);

  const sections = useMemo(() => [
    { key: 'running', title: t('jobs.section.running', 'Running'), data: rows.filter(isRunning) },
    { key: 'recent', title: t('jobs.section.recent', 'Recent'), data: rows.filter(j => !isRunning(j)) },
  ].filter(sct => sct.data.length), [rows, t]);

  // Stable callbacks: a row re-renders only when ITS job or open state changes.
  // Host jobs open IN their row like every job (round 45 O1) — no terminal on top.
  const onToggle = useCallback(id => setOpenId(cur => (cur === id ? null : id)), []);
  const onOpen = useCallback(job => (job.host ? setOpenId(cur => (cur === job.id ? null : job.id)) : openJob(job, { navigation, store })), [navigation, store]);
  const renderItem = useCallback(({ item }) => (
    <JobRow job={item} theme={theme} t={t} expanded={openId === item.id} onToggle={onToggle} onOpen={onOpen} onCancel={host.cancel} onAnswer={host.answer} />
  ), [theme, t, openId, onToggle, onOpen, host.cancel, host.answer]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bgBase, paddingTop: insets.top }}>
      <ScreenHeader
        theme={theme}
        onBack={() => instantBack(navigation)}
        backLabel={t('common.back', 'Back')}
        title={t('jobs.title', 'Jobs')}
        subtitle={t('jobs.subtitle', 'Replies, designs, imports, audio')}
        icon="activity"
      />
      <SectionList
        sections={sections}
        keyExtractor={j => j.id}
        renderSectionHeader={({ section }) => (
          <Text style={[st.section, { color: theme.colors.textGhost }]}>{section.title}</Text>
        )}
        renderItem={renderItem}

        ListEmptyComponent={loaded ? (
          <Text style={[st.empty, { color: theme.colors.textGhost }]}>
            {t('jobs.empty', 'Nothing has run yet.')}
          </Text>
        ) : <JobsSkeleton theme={theme} rows={8} withHeader />}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 24 }}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={loadingMore ? <JobsSkeleton theme={theme} rows={3} /> : null}
      />
    </View>
  );
}

/** The shape of the job list while it loads: a section label, then rows like JobRow (ring · title · line). */
function JobsSkeleton({ theme, rows = 6, withHeader = false }) {
  const c = theme.colors;
  return (
    <View>
      {withHeader && <View style={{ paddingTop: 16, paddingBottom: 8, paddingHorizontal: 4 }}><Skeleton.Block w={70} h={10} r={5} /></View>}
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[st.row, { borderColor: c.border }]}>
          <View style={st.head}>
            <Skeleton.Block w={30} h={30} r={15} />
            <View style={st.text}>
              <Skeleton.Block w={`${62 - (i % 3) * 12}%`} h={13} />
              <Skeleton.Block w={`${40 + (i % 2) * 14}%`} h={10} r={5} style={{ marginTop: 7, opacity: 0.6 }} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  more: { alignSelf: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 8, marginTop: 12 },
  section: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, paddingTop: 16, paddingBottom: 6, paddingHorizontal: 4 },
  row: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  answerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  answer: { flex: 1, height: 40, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, fontSize: 14 },
  hostMark: { position: 'absolute', right: -4, bottom: -3, width: 16, height: 16, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 2 },
  steps: { paddingLeft: 42, paddingTop: 8, gap: 6 },
  step: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  stepTxt: { fontSize: 12, flex: 1 },
  meta: { fontSize: 11 },
  empty: { textAlign: 'center', paddingVertical: 40, fontSize: 13 },
});
