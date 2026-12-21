import { useIsFocused } from '@react-navigation/native';
import { useSelector, useStore } from 'react-redux';
import JobsDock from '../../components/jobs/JobsDock';
import { selectLiveJobs } from '../../store/slices/jobsSlice';
import { cancelJob } from '../../services/jobs/jobs';
import { openJob } from '../../features/jobs/openJob';
import { runMapsUpgrade } from '../../services/map/upgrade';
import { nativeContract, nativeStatus } from '../../services/core/native';
import { CONTRACT as INDEX_CONTRACT } from '../../services/core/codeIndex';
/**
 * Settings → Diagnostics (advanced): the app's own machinery, live.
 *
 *   Database     what runs and waits now (foreground / background lanes),
 *                slowest recent operations
 *   Replies      per provider, medians over recent replies
 *   Maps         nodes, relations, shared names, relation mix
 *   Memory       facts, notes, cached research, search index
 *   Jobs         → the Jobs screen
 *
 * Developer feel on purpose (monospaced figures, compact rows), but readable.
 * Sections show skeletons until their figures arrive — no pop-in.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, Platform } from 'react-native';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row } from '../../components/settings/SettingsPrimitives';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { queueStats, slowestRecent } from '../../db/queue';
import { storageHealth, MAX_BYTES } from '../../store/safeStorage';
import { mapStats, mapPage, memoryStats, replyStats } from '../../db/diagnostics';

const MONO = { fontFamily: 'monospace' };
const fmt = (ms) => (ms == null ? '—' : ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`);

/** A shimmering placeholder row while a section loads. */
function Skeleton({ rows = 3, theme }) {
  const pulse = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(   // Endless loops are not "interactions" (they'd stall InteractionManager)
      Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, isInteraction: false, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.4, duration: 650, isInteraction: false, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={{ gap: 10, padding: 14 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Animated.View key={i} style={{ opacity: pulse, flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: theme.colors.border }} />
          <View style={{ width: 54, height: 10, borderRadius: 5, backgroundColor: theme.colors.border }} />
        </Animated.View>
      ))}
    </View>
  );
}

function Panel({ theme, children }) {
  return <View style={[st.panel, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>{children}</View>;
}

function KV({ k, v, theme, dim, dot }) {
  const c = theme.colors;
  return (
    <View style={st.kv}>
      {!!dot && <View style={[st.dot, { backgroundColor: dot }]} />}
      <Text style={[st.k, { color: dim ? c.textGhost : c.textSecondary }]} numberOfLines={1}>{k}</Text>
      <Text style={[st.v, MONO, { color: c.textPrimary }]} numberOfLines={1}>{v}</Text>
    </View>
  );
}

const nativeIndex = nativeContract() === INDEX_CONTRACT;

const NO_JOBS = [];
const noJobs = () => NO_JOBS;

export default function UnderTheHoodScreen({ navigation }) {
  // Only while this page is on screen (see JobsScreen).
  const focused = useIsFocused();
  const liveJobs = useSelector(focused ? selectLiveJobs : noJobs);
  const store = useStore();
  const theme = useTheme();
  const t = useT();
  const c = theme.colors;
  const [q, setQ] = useState(queueStats());
  const [slow, setSlow] = useState(null);
  const [maps, setMaps] = useState(null);
  const [moreBusy, setMoreBusy] = useState(false);
  const [mem, setMem] = useState(null);
  const [replies, setReplies] = useState(null);

  useEffect(() => {
    const tick = setInterval(() => { setQ(queueStats()); setSlow(slowestRecent(5)); }, 1000);
    mapStats().then(setMaps).catch(() => setMaps({ maps: [], count: 0, nodes: 0, edges: 0, terms: 0, relations: [] }));
    memoryStats().then(setMem).catch(() => setMem({ facts: {}, notes: 0, cache: 0, docs: 0, chunks: 0 }));
    replyStats().then(setReplies).catch(() => setReplies([]));
    return () => clearInterval(tick);
  }, []);

  const busy = !!q.running;
  return (
    <SettingsPage title={t('hood.title', 'Diagnostics')} subtitle={t('hood.subtitle', 'Advanced · live')} icon="terminal"
      dock={<JobsDock jobs={liveJobs} theme={theme} tr={t} onOpenAll={() => navigation.navigate('SettingsJobs')} onOpenJob={job => openJob(job, { navigation, store })} onCancel={cancelJob} />}>

      <SectionHeader title={t('hood.db', 'Database')} hint={t('hood.dbHint', 'One queue — replies go before background work')} />
      <Panel theme={theme}>
        <KV theme={theme} dot={busy ? (q.running.lane === 'bg' ? c.warning || '#E0A100' : c.accent) : c.textGhost}
          k={busy ? `${q.running.lane === 'bg' ? 'background' : 'foreground'}: ${q.running.label}` : 'idle'}
          v={busy ? fmt(q.running.forMs) : ''} />
        <KV theme={theme} k={t('hood.kv.waiting', 'waiting')} v={`fg ${q.waiting.foreground} · bg ${q.waiting.background}`} />
        {slow === null ? <Skeleton rows={5} theme={theme} /> : slow.map((r, i) => (
          <KV key={i} theme={theme} dim k={`${r.lane}:${r.label}`} v={`${fmt(r.runMs)} +${fmt(r.waitMs)}`} />
        ))}
      </Panel>

      <SectionHeader title={t('hood.saved', 'Saved app state')} hint={t('hood.savedHint', 'Rooms list, Library list, settings — one saved row')} />
      <Panel theme={theme}>
        {(() => {
          const h = storageHealth();
          const size = h.lastSize['persist:root'];
          const bad = h.paused.length || h.refused.length;
          return (<>
            <KV theme={theme} dot={bad ? c.danger : c.accent} k={t('hood.kv.size', 'size')} v={size ? `${Math.round(size / 1024)} KB / ${Math.round(MAX_BYTES / 1024)} KB` : '—'} />
            {!!h.usedBackup.length && <KV theme={theme} dot={c.warning || '#E0A100'} k={t('hood.kv.backup', 'loaded from the good copy')} v={h.usedBackup.join(', ')} />}
            {!!h.paused.length && <KV theme={theme} dot={c.danger} k={t('hood.kv.paused', 'saving paused (unreadable)')} v={h.paused.join(', ')} />}
            {!!h.refused.length && <KV theme={theme} dot={c.danger} k={t('hood.kv.refused', 'not saved (too large)')} v={h.refused.map(r => `${Math.round(r.size / 1024)} KB`).join(', ')} />}
            {!!h.serializeFixed?.length && <KV theme={theme} dot={c.warning || '#E0A100'} k={t('hood.kv.serializeFixed', 'saved without what could not be saved')} v={h.serializeFixed.slice(-1)[0]} />}
            {h.readFailed.slice(-2).map((r, i) => <KV key={i} theme={theme} dim k={r.key} v={r.error} />)}
          </>);
        })()}
      </Panel>

      <SectionHeader title={t('hood.replies', 'Replies')} hint={t('hood.repliesHint', 'Medians per provider · this phone vs provider')} />
      <Panel theme={theme}>
        {replies === null ? <Skeleton rows={4} theme={theme} /> : !replies.length ? (
          <Text style={[st.empty, { color: c.textGhost }]}>{t('hood.noReplies', 'No timed replies yet — send a message.')}</Text>
        ) : replies.map((r, i) => (
          <View key={r.key} style={[st.block, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
            <Text style={[st.head, MONO, { color: c.textPrimary }]} numberOfLines={1}>{`${r.key}  ×${r.count}`}</Text>
            <KV theme={theme} dot={c.accent} k={t('hood.kv.this_phone', 'this phone')} v={fmt(r.prepareMs)} />
            <KV theme={theme} dim k={t('hood.kv.waiting_for_background', '  waiting for background')} v={fmt(r.backgroundMs)} />
            <KV theme={theme} dot={c.warning || '#E0A100'} k={t('hood.kv.provider_first_words', 'provider: first words')} v={fmt(r.firstWordsMs)} />
            <KV theme={theme} k={t('hood.kv.total', 'total')} v={fmt(r.totalMs)} />
            <KV theme={theme} dim k={t('hood.kv.model_calls_reply', 'model calls / reply')} v={String(r.callsPerReply)} />
            {r.buffered > 0 && <KV theme={theme} dot={c.danger} k={t('hood.kv.arrived_buffered', 'arrived buffered')} v={`${r.buffered}/${r.count}`} />}
          </View>
        ))}
      </Panel>

      <SectionHeader title={t('hood.maps', 'Maps')} />
      <Panel theme={theme}>
        {maps === null ? <Skeleton rows={3} theme={theme} /> : (<>
          {/* A summary, the largest maps, and the rest on request — one map
              per conversation made this a very long list. */}
          <KV theme={theme} k={t('hood.kv.maps', 'maps')} v={`${maps.count} · ${maps.nodes}n ${maps.edges}e`} />
          {maps.maps.map(m => (
            <KV key={m.id} theme={theme} dim k={`  ${m.kind} · ${m.title || m.id}`} v={`${m.nodes}n ${m.edges}e`} />
          ))}
          {/* The largest first; the rest a page at a time — never all at once. */}
          {maps.count > 8 && (
            <View style={st.moreRow}>
              {maps.maps.length < maps.count && (
                <Pressable disabled={moreBusy} hitSlop={8} style={st.moreBtn} onPress={async () => {
                  setMoreBusy(true);
                  try { const next = await mapPage(maps.maps.length, 20); setMaps(m => ({ ...m, maps: [...m.maps, ...next] })); } finally { setMoreBusy(false); }
                }}>
                  <Text style={[st.moreTxt, { color: theme.colors.accent }]}>
                    {moreBusy ? t('hood.loadingMaps', 'Loading…') : t('hood.moreMaps', 'Show more ({{n}} left)', { n: maps.count - maps.maps.length })}
                  </Text>
                </Pressable>
              )}
              {maps.maps.length > 8 && (
                <Pressable hitSlop={8} style={st.moreBtn} onPress={() => setMaps(m => ({ ...m, maps: m.maps.slice(0, 8) }))}>
                  <Text style={[st.moreTxt, { color: theme.colors.textSecondary }]}>{t('hood.fewerMaps', 'Show fewer')}</Text>
                </Pressable>
              )}
            </View>
          )}
          <KV theme={theme} k={t('hood.kv.shared_names', 'shared names')} v={String(maps.terms)} />
          <KV theme={theme} k={t('hood.kv.code_index', 'code index & graph layout')} v={nativeIndex ? t('hood.native', 'native (Rust)') : t('hood.jsPort', 'JavaScript port')} />
          {/* Nothing to say in the browser (round 91: the JavaScript note is gone). */}
          {!nativeIndex && Platform.OS !== 'web' && (
            <Text style={{ fontSize: 12, lineHeight: 17, color: theme.colors.textGhost, paddingTop: 4 }}>
              {nativeStatus().reason === 'module_missing'
                ? t('hood.nativeMissing', 'The Rust core is not part of this build, so the JavaScript port does the same work (same results, slower). Build it with npm run rust:android (or rust:ios), then rebuild the app.')
                : t('hood.nativeNotBuilt', 'The native module is present but its Rust library is not in this build: run npm run rust:android (or rust:ios), then rebuild the app. With EAS, the libraries must not be excluded by .easignore / .gitignore.')}
              {!!nativeStatus().detail && `\n${nativeStatus().detail}`}
            </Text>
          )}
          {maps.relations.slice(0, 6).map(r => <KV key={r.relation} theme={theme} dim k={`  ${r.relation}`} v={String(r.n)} />)}
        </>)}
      </Panel>

      <View style={{ height: 12 }} />
      <Card>
        <Row icon="refresh-cw" label={t('hood.updateMaps', 'Update maps now')} value={t('hood.updateMapsHint', 'Remap workspaces and the Library')}
          onPress={() => runMapsUpgrade({ force: true })} />
      </Card>

      <SectionHeader title={t('hood.memory', 'Memory and index')} />
      <Panel theme={theme}>
        {mem === null ? <Skeleton rows={4} theme={theme} /> : (<>
          <KV theme={theme} k={t('hood.kv.facts', 'facts')} v={Object.entries(mem.facts).map(([k, v]) => `${v} ${k}`).join(' · ') || '0'} />
          <KV theme={theme} k={t('hood.kv.notes_about_you', 'notes about you')} v={String(mem.notes)} />
          <KV theme={theme} k={t('hood.kv.cached_research', 'cached research')} v={String(mem.cache)} />
          <KV theme={theme} k={t('hood.kv.indexed_docs_passages', 'indexed docs / passages')} v={`${mem.docs} / ${mem.chunks}`} />
        </>)}
      </Panel>

      <SectionHeader title={t('hood.jobs', 'Jobs')} />
      {/* The standard settings row, like every other link. */}
      <Card>
        <Row icon="list" label={t('hood.openJobs', 'All jobs')} value={t('hood.jobsHint', 'replies · imports · audio')}
          onPress={() => navigation.navigate('SettingsJobs')} />
      </Card>
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  moreRow: { flexDirection: 'row', gap: 18, paddingHorizontal: 14, paddingVertical: 8 },
  moreBtn: { paddingVertical: 2 },
  moreTxt: { fontSize: 12.5, fontWeight: '700' },
  panel: { marginHorizontal: 16, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  kv: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  k: { flex: 1, fontSize: 13 },
  v: { fontSize: 12.5 },
  block: { paddingVertical: 6 },
  head: { fontSize: 12.5, fontWeight: '700', paddingHorizontal: 14, paddingVertical: 4 },
  empty: { fontSize: 13, padding: 14 },
});
