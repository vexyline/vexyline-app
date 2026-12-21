/**
 * AUTONOMY (round 121, phase 6) — all your assistants' goals, missions, watches and reminders on
 * every host in one place: what runs, what it used today, what waits for your OK — and Pause all.
 *
 * Round 122 (asked): also the goals kept on THIS device; Approvals is the button on the header's
 * right, with the count of what waits; a page of its tab (the tab bar stays). With `serverId` it is
 * that SERVER's autonomy: the goals in its rooms (all of them for who manages it) and its approvals.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Animated } from 'react-native';
import { useSelector, useStore } from 'react-redux';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import SettingsPage from '../components/settings/SettingsPage';
import { SectionHeader, Footnote } from '../components/settings/SettingsPrimitives';
import { PillButton } from '../components/chrome/BarKit';
import { usePendingApprovals } from '../features/approvals/ApprovalsEntry';
import { onDeviceGoals } from '../services/goals/deviceGoals';
import ConfirmDialogService from '../components/ui/ConfirmDialogService';
import { notify } from '../ui/notifyStore';
import { useTheme } from '../theme';
import { useT } from '../i18n/useT';
import { isRtlNow } from '../i18n/rtl';
import { statusOf, onStatusChange } from '../services/server/instances';
import { t as tx } from '../i18n';
import { useReduceMotion } from '../ui/motion';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../components/ui/BottomSheet';
import { SheetScroll } from '../components/sheets/EntitySheetKit';
import GoalSheet from '../features/goals/GoalSheet';
import { allGoals, cachedGoals, summarize, setGoalState, filterGoals, counts, kindOf, KIND_ICON, roomsForGoals } from '../features/goals/autonomy';
import { scheduleText } from '../features/goals/goals';
import { localRoomOf, refreshApprovals } from '../features/approvals/approvals';

/** Which hosts are online now, as one string (round 173: a change means their goals are asked again). */
const onlineHosts = (store) => (store?.getState().instances?.list || []).map(h => h.id).filter(id => statusOf(id)?.status === 'online').sort().join(',');

export default function AutonomyScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const store = useStore();
  const navigation = useNavigation();
  const route = useRoute();
  const rooms = useSelector(s => s.rooms?.rooms);
  const contacts = useSelector(s => s.contacts?.contacts) || [];
  const servers = useSelector(s => s.contacts?.servers);
  const serverId = route.params?.serverId || null;
  const server = serverId ? (servers || []).find(x => x.id === serverId) || null : null;
  const waiting = usePendingApprovals(serverId);
  // Round 173: what was seen last, at once (null only the very first time: skeletons, not a spinner).
  const [goals, setGoals] = useState(() => cachedGoals(serverId || 'all'));
  const [busy, setBusy] = useState(false);
  // Round 122: filters, a page at a time, the goal open in its sheet, the room picker for a new one.
  const [filter, setFilter] = useState('all');
  const [shown, setShown] = useState(PAGE);
  const [openKey, setOpenKey] = useState(null);
  const [picking, setPicking] = useState(false);
  // The server as it is now: `load` depended on its object, which changes with every live update of it.
  const serverNow = React.useRef(server);
  serverNow.current = server;
  const load = useCallback(async () => { setGoals(await allGoals(store, { server: serverNow.current })); }, [store, serverId]);   // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { load(); refreshApprovals(); }, [load]));
  // A device goal that runs or changes while the page is open.
  useEffect(() => (serverId ? undefined : onDeviceGoals(() => { load(); })), [serverId, load]);
  // A host that comes online (or goes) while the page is open: its goals, asked again (round 173).
  useEffect(() => {
    let was = onlineHosts(store);
    return onStatusChange(() => {
      const now = onlineHosts(store);
      if (now !== was) { was = now; load(); }
    });
  }, [load, store]);
  const sum = summarize(goals || []);
  const nameOf = (id) => contacts.find(a => a.id === id)?.name || (server?.assistants || []).find(a => a.id === id)?.name || id;
  const roomOf = (g) => (g.device ? (rooms || []).find(r => r.id === g.localRoomId) : localRoomOf(rooms, g.instanceId, g.room));
  // In the Settings tab its own Approvals page; in the Rooms tab, that one.
  const approvalsRoute = String(route.name).startsWith('Settings') ? 'SettingsApprovals' : 'Approvals';
  const openApprovals = () => navigation.navigate(approvalsRoute, serverId ? { serverId } : undefined);
  const pauseAll = () => ConfirmDialogService.show({
    title: t('autonomy.pauseAllQ', 'Pause every goal?'), message: t('autonomy.pauseAllHint', 'Nothing runs until you resume them — each in its room\'s Goals.'),
    confirmLabel: t('autonomy.pauseAll', 'Pause all'), destructive: true, onConfirm: () => { pauseNow(); },
  });
  const pauseNow = async () => {
    setBusy(true);
    let n = 0;
    for (const g of sum.list.filter(x => x.state === 'active')) { try { await setGoalState(g, 'paused'); n += 1; } catch { /* that host */ } }
    setBusy(false);
    notify({ kind: 'ok', icon: 'pause', text: t('autonomy.paused', '{{n}} paused', { n }) });
    load();
  };
  const valueOf = (g) => [
    nameOf(g.assistant),
    g.mission ? (g.plan?.length ? t('goals.missionSteps', 'mission · {{done}}/{{n}} steps', { done: g.plan.filter(x => x.status === 'done').length, n: g.plan.length }) : t('goals.missionShort', 'mission')) : scheduleText(g.schedule, t),
    g.state === 'active' ? (g.action === 'notify' ? t('goals.reminder', 'reminder') : t('goals.todayRuns', '{{n}}/{{max}} today', { n: g.today?.runs || 0, max: g.runsPerDay })) : g.state === 'paused' ? t('goals.paused', 'paused') : g.state === 'done' ? t('goals.done', 'done') : t('goals.stopped', 'stopped'),
    g.device ? t('autonomy.onDevice', 'on this device') : null,
  ].filter(Boolean).join(' · ');
  const isRtl = isRtlNow();
  const n = counts(sum.list);
  const filtered = filterGoals(sum.list, filter);
  const visible = filtered.slice(0, shown);
  const keyOf = (g) => `${g.device ? 'device' : g.instanceId}:${g.id}`;
  const open = openKey ? sum.list.find(g => keyOf(g) === openKey) || null : null;
  const choices = useMemo(() => roomsForGoals(rooms, serverId), [rooms, serverId]);
  // A new goal, or a change: the room's Goals page with its editor open.
  const toRoomGoals = (roomId, extra) => { setOpenKey(null); setPicking(false); navigation.navigate('Goals', { roomId, ...extra }); };
  return (
    <SettingsPage title={server ? t('autonomy.ofServer', 'Autonomy of {{name}}', { name: server.name }) : t('autonomy.title', 'Autonomy')} icon="activity"
      subtitle={server ? t('autonomy.serverRow', 'Goals in its rooms, and what waits for your OK') : t('autonomy.rowHint', 'All goals, missions and watches — what runs and what it used')}
      right={<PillButton theme={theme} icon="check-square" badge={waiting} label={t('approvals.title', 'Approvals')} onPress={openApprovals} />}>
      {goals === null ? <AutonomySkeleton c={c} /> : (<>
        <View style={st.tiles}>
          {[
            [sum.active, t('autonomy.active', 'running')],
            [sum.checksToday, t('autonomy.checks', 'checks today')],
            [sum.tokensToday >= 1000 ? `${Math.round(sum.tokensToday / 1000)}k` : sum.tokensToday, t('autonomy.tokens', 'tokens today')],
            [waiting, t('autonomy.waiting', 'wait for you')],
          ].map(([n, label]) => (
            <View key={label} style={[st.tile, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
              <Text style={{ color: c.textPrimary, fontSize: 22, fontWeight: '700' }}>{String(n)}</Text>
              <Text style={{ color: c.textGhost, fontSize: 12 }} numberOfLines={1}>{label}</Text>
            </View>
          ))}
        </View>
        {/* Round 122: a new goal — pick its room, then its editor opens there. */}
        <Pressable onPress={() => setPicking(true)} accessibilityRole="button"
          style={({ pressed }) => [st.newBtn, { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1 }]}>
          <Feather name="plus" size={18} color={c.bgBase} />
          <Text style={{ color: c.bgBase, fontSize: 15, fontWeight: '700' }}>{t('autonomy.newGoal', 'New goal')}</Text>
        </Pressable>
        <SectionHeader title={t('autonomy.all', 'All goals')} hint={sum.next ? t('autonomy.next', 'next check {{when}}', { when: new Date(sum.next).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }) : null} />
        <View style={st.chips}>
          {[['all', t('autonomy.f.all', 'All')], ['active', t('autonomy.f.active', 'Running')], ['paused', t('autonomy.f.paused', 'Paused')], ['done', t('autonomy.f.done', 'Finished')]].map(([k, label]) => {
            const on = filter === k;
            return (
              <Pressable key={k} onPress={() => { setFilter(k); setShown(PAGE); }} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={[st.chip, { backgroundColor: on ? c.accentMuted : 'transparent', borderColor: on ? c.accent : c.border }]}>
                <Text style={{ color: on ? c.accent : c.textSecondary, fontSize: 13, fontWeight: '600' }}>{label}</Text>
                <Text style={{ color: on ? c.accent : c.textGhost, fontSize: 12 }}>{n[k]}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={st.list}>
          {visible.length ? visible.map((g) => {
            const kind = kindOf(g);
            const live = g.state === 'active';
            const tint = live ? c.accent : g.state === 'stopped' ? c.danger : c.textGhost;
            return (
              <Pressable key={keyOf(g)} onPress={() => setOpenKey(keyOf(g))} accessibilityRole="button" accessibilityLabel={g.title}
                style={({ pressed }) => [st.card, { backgroundColor: c.bgElevated, borderColor: c.border, opacity: pressed ? 0.8 : 1 }]}>
                <View style={[st.icon, { backgroundColor: live ? c.accentMuted : c.bgSurface }]}>
                  <Feather name={g.state === 'done' ? 'check' : g.state === 'paused' ? 'pause' : g.state === 'stopped' ? 'alert-triangle' : KIND_ICON[kind]} size={18} color={tint} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{g.title || t('goals.kind.goal', 'Goal')}</Text>
                  <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={1}>{[roomOf(g)?.title, nameOf(g.assistant)].filter(Boolean).join(' · ')}</Text>
                  <Text style={{ color: c.textGhost, fontSize: 12 }} numberOfLines={1}>{valueOf(g)}</Text>
                </View>
                <Feather name="chevron-right" size={18} color={c.textGhost} style={{ transform: [{ scaleX: isRtl ? -1 : 1 }] }} />
              </Pressable>
            );
          }) : (
            <View style={[st.empty, { borderColor: c.border }]}>
              <Feather name="target" size={22} color={c.textGhost} />
              <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600', textAlign: 'center' }}>{filter === 'all' ? t('autonomy.none', 'No goals yet') : t('autonomy.noneHere', 'Nothing here')}</Text>
              {filter === 'all' && <Text style={{ color: c.textGhost, fontSize: 13, textAlign: 'center', lineHeight: 18 }}>{t('autonomy.noneHint2', 'Tap "New goal", or just ask an assistant in a room: "every morning…", "remind me at…", "keep an eye on…".')}</Text>}
            </View>
          )}
          {filtered.length > shown && (
            <Pressable onPress={() => setShown(x => x + PAGE)} accessibilityRole="button" style={({ pressed }) => [st.more, { borderColor: c.border, opacity: pressed ? 0.6 : 1 }]}>
              <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: '600' }}>{t('autonomy.showMore', 'Show {{n}} more', { n: Math.min(PAGE, filtered.length - shown) })}</Text>
              <Text style={{ color: c.textGhost, fontSize: 12 }}>{t('autonomy.ofTotal', '{{shown}} of {{total}}', { shown: Math.min(shown, filtered.length), total: filtered.length })}</Text>
            </Pressable>
          )}
        </View>
        {sum.active > 0 && (
          <Pressable onPress={busy ? undefined : pauseAll} accessibilityRole="button"
            style={({ pressed }) => [st.pause, { borderColor: c.border, opacity: pressed || busy ? 0.6 : 1 }]}>
            {busy ? <ActivityIndicator color={c.textPrimary} /> : <Text style={{ color: c.textPrimary, fontSize: 15 }}>{t('autonomy.pauseAll', 'Pause all')}</Text>}
          </Pressable>
        )}
        {server ? <Footnote>{t('autonomy.serverFoot', 'The goals in this server\'s rooms, on its host — all of them when you manage the server, else your own. Pausing one here pauses it for everyone.')}</Footnote> : null}
        <Footnote>{t('autonomy.foot', 'Goals run on your hosts — also while your phone sleeps — each within its own daily limits and its assistant\'s budget. Other agents can set and start goals too, with an agent token that has "Set and start its goals" (an assistant → Connect).')}</Footnote>
      </>)}
      {open && (
        <GoalSheet goal={open} theme={theme} t={t} roomTitle={roomOf(open)?.title} assistantName={nameOf(open.assistant)}
          onClose={() => setOpenKey(null)} onChanged={load}
          onOpenRoom={roomOf(open) ? (g) => { setOpenKey(null); navigation.navigate('Room', { roomId: roomOf(g).id }); } : null}
          onEdit={roomOf(open) ? (g) => toRoomGoals(roomOf(g).id, { edit: g.id }) : null} />
      )}
      {picking && (
        <BottomSheet visible onClose={() => setPicking(false)} snapTo={0.6} eager
          header={<Text style={[st.pickTitle, { color: c.textPrimary }]}>{t('autonomy.pickRoom', 'Where should it live?')}</Text>}>
          <SheetScroll>
            <View style={{ paddingHorizontal: 16, paddingBottom: 24, gap: 8 }}>
              <Text style={{ color: c.textGhost, fontSize: 13, lineHeight: 18, marginBottom: 4 }}>{t('autonomy.pickHint', 'A goal belongs to a room and its assistant — it reports there.')}</Text>
              {choices.length ? choices.slice(0, 40).map(r => (
                <Pressable key={r.id} onPress={() => toRoomGoals(r.id, { create: true })} accessibilityRole="button"
                  style={({ pressed }) => [st.card, { backgroundColor: c.bgElevated, borderColor: c.border, opacity: pressed ? 0.8 : 1 }]}>
                  <View style={[st.icon, { backgroundColor: c.bgSurface }]}><Feather name={r.e2e ? 'lock' : r.sync ? 'cloud' : 'smartphone'} size={16} color={c.textSecondary} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{r.title || t('rooms.untitled', 'Room')}</Text>
                    <Text style={{ color: c.textGhost, fontSize: 12 }} numberOfLines={1}>{r.sync && !r.e2e ? t('autonomy.runsOnHost', 'runs on its host') : t('autonomy.onDevice', 'on this device')}</Text>
                  </View>
                  <Feather name="chevron-right" size={18} color={c.textGhost} style={{ transform: [{ scaleX: isRtl ? -1 : 1 }] }} />
                </Pressable>
              )) : <Text style={{ color: c.textSecondary, fontSize: 14 }}>{t('autonomy.noRooms', 'No room with an assistant yet — start a chat with one first.')}</Text>}
            </View>
          </SheetScroll>
        </BottomSheet>
      )}
    </SettingsPage>
  );
}

const PAGE = 10;

/** The first visit, while the goals come (round 173): the page's own shape, softly breathing — not a spinner. */
function AutonomySkeleton({ c }) {
  const calm = useReduceMotion();
  const breath = React.useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (calm) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 700, useNativeDriver: true, isInteraction: false }),
      Animated.timing(breath, { toValue: 0.55, duration: 700, useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [calm, breath]);
  const bar = (w, h = 10) => <View style={{ width: w, height: h, borderRadius: h / 2, backgroundColor: c.border }} />;
  return (
    <Animated.View style={{ opacity: breath }} accessibilityLabel={tx('common.loading', 'Loading…')}>
      <View style={st.tiles}>
        {[0, 1, 2, 3].map(i => (
          <View key={i} style={[st.tile, { backgroundColor: c.bgElevated, borderColor: c.border, gap: 8 }]}>{bar(28, 18)}{bar('60%')}</View>
        ))}
      </View>
      <View style={{ paddingHorizontal: 16, marginTop: 18, gap: 10 }}>
        {[0, 1, 2].map(i => (
          <View key={i} style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.border }} />
            <View style={{ flex: 1, gap: 8 }}>{bar('70%')}{bar('45%', 8)}</View>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  newBtn: { marginHorizontal: 16, marginTop: 14, height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1 },
  list: { paddingHorizontal: 16, gap: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 12 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: 20, alignItems: 'center', gap: 6 },
  more: { height: 52, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 1 },
  pickTitle: { fontSize: 17, fontWeight: '700', paddingHorizontal: 20, paddingBottom: 10 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, marginTop: 8 },
  tile: { flexGrow: 1, flexBasis: '45%', borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, gap: 2 },
  pause: { marginHorizontal: 16, marginTop: 12, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
