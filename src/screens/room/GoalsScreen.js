/**
 * GOALS OF A ROOM (round 74) — assistants that act on their own, here.
 *
 *   navigate('Goals', { roomId })
 *
 * A goal is what you would otherwise have to remember to ask: "every morning, look at the orders and
 * tell me which are late". The assistant checks on its schedule, on the room's host (also while this
 * phone sleeps); each time it DECIDES — it acts and reports here, or there is nothing to do and the
 * room stays quiet. You choose how often and how much it may spend a day; every check is in its log;
 * three failures in a row stop it until you turn it on again.
 */
import DeviceGoals from '../../features/goals/DeviceGoals';
import { ApprovalsRow } from '../../features/approvals/ApprovalsEntry';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle } from '../../components/settings/SettingsPrimitives';
import { PillButton } from '../../components/chrome/BarKit';
import BottomSheet from '../../components/ui/BottomSheet';
import Skeleton from '../../components/ui/Skeleton';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import * as Clipboard from 'expo-clipboard';
import RailsFields, { railsLine } from '../../features/goals/RailsFields';
import { hostOf, listGoals, saveGoal, deleteGoal, runGoal, goalRuns, hookGoal, readSchedule, writeSchedule, scheduleText, WEEK, dayNames, localIso, tzOffsetMin } from '../../features/goals/goals';

const EVERY = [60, 240, 720];
const RUNS = [2, 6, 12, 24];
const TOKENS = [20000, 60000, 200000];
const WHEN = ['changed', 'above', 'below', 'contains', 'missing', 'new'];
/** Round 121 (phase 4): watches people often want — a feed's new posts, an address receiving coins, a price. */
const PRESETS = [
  { id: 'feed', watch: { url: 'https://', pick: '', when: 'new' } },
  { id: 'btc', watch: { url: 'https://blockstream.info/api/address/', pick: '/chain_stats/funded_txo_sum', when: 'changed' } },
  { id: 'ltc', watch: { url: 'https://litecoinspace.org/api/address/', pick: '/chain_stats/funded_txo_sum', when: 'changed' } },
  { id: 'price', watch: { url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd', pick: '/bitcoin/usd', when: 'above:100000' } },
];
const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
/** "above:100" ↔ { op: 'above', arg: '100' } (round 120). */
const readWhen = (w) => { const m = /^(\w+)(?::(.*))?$/.exec(String(w || 'changed')); return { op: m?.[1] || 'changed', arg: m?.[2] || '' }; };
const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

function Chips({ c, items, value, onPick, label }) {
  return (
    <View style={st.chips}>
      {items.map(x => {
        const on = x === value;
        return (
          <Pressable key={String(x)} onPress={() => onPick(x)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
            <Text style={{ color: on ? c.accent : c.textSecondary, fontWeight: '600', fontSize: 13 }}>{label(x)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function GoalsScreen() {
  const { params = {} } = useRoute();
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const room = useSelector(s => (s.rooms?.rooms || []).find(r => r.id === params.roomId)) || null;
  const contacts = useSelector(s => s.contacts?.contacts) || [];
  const host = useMemo(() => hostOf(room), [room]);
  const assistants = useMemo(() => (room?.assistantIds || (room?.assistantId ? [room.assistantId] : []))
    .map(id => ({ id, name: contacts.find(x => x.id === id)?.name || id })), [room, contacts]);
  const nameOf = (id) => assistants.find(a => a.id === id)?.name || id;
  // A personal assistant must answer on the host for its checks to run there (a server's always does).
  const onPhone = (id) => !room?.serverId && !room?.sync?.serverId && contacts.find(x => x.id === id)?.answersOn !== 'host';
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [edit, setEdit] = useState(null);     // a goal being made or changed
  const [open, setOpen] = useState(null);     // the goal whose log is shown
  const [log, setLog] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!host) return;
    try { setData(await listGoals(host)); setError(null); } catch (e) { setError(serverText(e)); }
  }, [host]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!open || !host) return;
    setLog(null);
    goalRuns(host, open.id).then(r => setLog(r?.runs || [])).catch(() => setLog([]));
  }, [open, host]);

  const goals = data?.goals || [];
  const limits = data?.limits || { goals: 2, minEvery: 60 };
  const newGoal = () => setEdit({ assistant: assistants[0]?.id || null, title: '', instruction: '', schedule: `every:${Math.max(240, limits.minEvery)}`, runsPerDay: 6, tokensPerDay: 60000, state: 'active' });

  // Round 122: from the Autonomy page — a new goal here, or that one to change; once.
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (started || !data || !(params.create || params.edit)) return;
    setStarted(true);
    if (params.create) newGoal();
    else { const g = goals.find(x => x.id === params.edit); if (g) setEdit({ ...g }); }
  }, [data, params.create, params.edit, started]);   // eslint-disable-line react-hooks/exhaustive-deps

  const ready = (g) => !!g?.assistant && (g.action === 'notify' || g.action === 'alarm' ? !!g.text?.trim() : g.action === 'call' ? /^https?:\/\/\S+\.\S+/.test(g.callUrl || '') || !!g.callHost : !!g.instruction?.trim());
  const save = async () => {
    if (!ready(edit)) return;
    setBusy(true);
    try {
      // Round 120: a reminder's text is its instruction too; a watch without an address is no watch.
      const g = { ...edit, instruction: edit.instruction?.trim() || edit.text || (edit.action === 'call' ? t('goals.callInstruction', 'Call my web address') : ''), watch: edit.watch?.url?.trim() ? edit.watch : null, until: /^\d{4}-\d\d-\d\dT/.test(edit.until || '') ? edit.until : null, thenGoal: edit.thenGoal || null };
      // Round 121: an address already set is kept unless a new one is typed (the host shows only its host name).
      if (!edit.callUrl) delete g.callUrl;
      // Round 123: sources and rules only with the assistant checking; none → {} clears them on the host.
      g.rails = (edit.action === 'think' || !edit.action) && edit.rails ? edit.rails : {};
      await saveGoal(host, g);
      setEdit(null);
      notify({ kind: 'ok', icon: 'check', text: t('goals.saved', 'Saved — it checks on its own now') });
      await load();
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); } finally { setBusy(false); }
  };
  const act = async (fn, ok) => {
    try { const r = await fn(); if (r?.started === false) notify({ kind: 'info', icon: 'pause', text: serverText({ key: r.reason }) }); else if (ok) notify({ kind: 'ok', icon: 'check', text: ok }); await load(); }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); }
  };

  // Round 121 (phase 8): an encrypted room, or one on no host — goals on this device.
  if (!host || room?.e2e) {
    return (
      <SettingsPage title={t('goals.title', 'Goals')} subtitle={room?.title || ''} icon="target">
        {room ? (
          <DeviceGoals room={room} assistants={assistants} c={c} t={t} start={params.create || params.edit ? { create: !!params.create, edit: params.edit || null } : null}
            why={room.e2e ? t('goals.e2eDevice', 'This room is encrypted: the host cannot read it, so its goals run here, on this device, with the assistant\'s on-device model.')
              : t('goals.needHost', 'Goals run on a host, also while your phone sleeps. Keep this room in sync with a host (Room menu → Keep in sync), or use a server\'s room.')} />
        ) : null}
      </SettingsPage>
    );
  }

  const sched = edit ? readSchedule(edit.schedule) : null;
  return (
    <SettingsPage title={t('goals.title', 'Goals')} subtitle={room?.title || ''} icon="target"
      right={<PillButton theme={theme} icon="plus" label={t('goals.new', 'New goal')} onPress={newGoal} disabled={goals.length >= limits.goals} />}>
      <Footnote>{t('goals.intro', 'Give an assistant something to keep an eye on. It checks on its own and decides each time: it acts and tells you here, or it stays quiet when there is nothing to do.')}</Footnote>
      {!data && !error ? <View style={{ padding: 12 }}><Skeleton.Rows rows={2} rowH={52} inset={0} /></View> : null}
      {error ? <Footnote>{error}</Footnote> : null}
      {!!data && (
        <>
          <SectionHeader title={t('goals.list', 'This room\'s goals')} hint={t('goals.limit', '{{n}} of {{max}} on your plan', { n: goals.length, max: limits.goals })} />
          <Card>
            {goals.length ? goals.map(g => (
              <Row key={g.id} icon={g.state === 'done' ? 'check-circle' : g.state === 'stopped' ? 'alert-triangle' : g.state === 'paused' ? 'pause' : g.action === 'notify' ? 'bell' : g.action === 'alarm' ? 'phone-call' : g.action === 'call' ? 'send' : g.mission ? 'flag' : g.watch ? 'eye' : 'target'}
                iconColor={g.state === 'active' ? c.accent : g.state === 'stopped' ? c.danger : undefined}
                label={g.title}
                value={[nameOf(g.assistant), g.mission ? (g.plan?.length ? t('goals.missionSteps', 'mission · {{done}}/{{n}} steps', { done: g.plan.filter(x => x.status === 'done').length, n: g.plan.length }) : t('goals.missionShort', 'mission')) : scheduleText(g.schedule, t), g.watch ? t('goals.watching', 'watching a page') : null, railsLine(g.rails, t), g.state === 'active' ? t('goals.todayRuns', '{{n}}/{{max}} today', { n: g.today?.runs || 0, max: g.runsPerDay }) : g.state === 'paused' ? t('goals.paused', 'paused') : g.state === 'done' ? t('goals.done', 'done') : t('goals.stopped', 'stopped')].filter(Boolean).join(' · ')}
                onPress={() => setOpen(g)} />
            )) : <Row icon="plus" iconColor={c.accent} label={t('goals.first', 'Set the first goal')} value={t('goals.firstHint', 'For example: every morning, check the orders and tell me which are late')} onPress={newGoal} />}
          </Card>
          {/* Round 121: what its checks asked you to approve. */}
          <Card><ApprovalsRow fromRoot /></Card>
          <Footnote>{t('goals.note2', 'It uses the assistant\'s own tools and permissions — commands only with Commands on, and asking first as its "Ask before running" setting says; posts in other rooms and big decisions wait in Approvals. Each check counts against the goal\'s daily limits and the assistant\'s budget.')}</Footnote>
        </>
      )}

      {/* A goal: run now, pause, change, delete — and its log. */}
      <BottomSheet visible={!!open && !edit} onClose={() => setOpen(null)} snapTo={0.7} eager avoidKeyboard header={<Text style={[st.head, { color: c.textPrimary }]} numberOfLines={1}>{open?.title || ''}</Text>}>
        {/* Scrolls (round 85: a long log, or the form under the keyboard, could not be reached). */}
        {!!open && (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[st.pad, { paddingBottom: 32 }]}>
            {(open.state === 'stopped' || open.state === 'done') && !!open.stopReason && <Text style={{ color: open.state === 'done' ? c.accent : c.danger, fontSize: 13 }}>{open.stopReason}</Text>}
            <Text style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 19 }}>{open.action === 'notify' || open.action === 'alarm' ? open.text : open.instruction}</Text>
            {!!railsLine(open.rails, t) && <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{t('goals.rails.shown', 'Rules: {{rules}}', { rules: railsLine(open.rails, t) })}</Text>}
            {!!open.watch && (
              <Text style={{ color: c.textGhost, fontSize: 12.5, lineHeight: 17 }}>
                {t('goals.watchShown', 'Watches {{url}} · {{when}}', { url: open.watch.url, when: open.watch.when })}
                {open.watchLast ? `\n${t('goals.watchLast', 'Last seen: {{value}}', { value: open.watchLast })}` : ''}
              </Text>
            )}
            {!!open.callHost && <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{t('goals.callShown', 'Calls {{host}}', { host: open.callHost })}</Text>}
            {!!open.thenGoal && <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{t('goals.thenShown', 'Then starts: {{title}}', { title: goals.find(x => x.id === open.thenGoal)?.title || '—' })}</Text>}
            {!!open.until && <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{t('goals.untilShown', 'Ends {{when}}', { when: new Date(open.until).toLocaleString() })}</Text>}
            {!!open.plan?.length && (
              <View style={{ gap: 4 }}>
                <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '600' }}>{t('goals.planShown', 'Its plan — {{done}} of {{n}} done', { done: open.plan.filter(x => x.status === 'done').length, n: open.plan.length })}</Text>
                {open.plan.map((x, i) => (
                  <Text key={`${i}`} style={{ color: x.status === 'done' ? c.textGhost : x.status === 'blocked' ? c.danger : c.textPrimary, fontSize: 13, lineHeight: 18 }}>
                    {`${{ done: '✓', doing: '→', blocked: '⚠' }[x.status] || '○'} ${i + 1}. ${x.text}${x.note ? ` — ${x.note}` : ''}`}
                  </Text>
                ))}
              </View>
            )}
            {!!open.memory && <Text style={{ color: c.textGhost, fontSize: 12.5, lineHeight: 17 }}>{t('goals.memoryShown', 'Its notes: {{text}}', { text: open.memory })}</Text>}
            <Card>
              <Row icon="play" label={t('goals.runNow', 'Check now')} onPress={() => act(() => runGoal(host, open.id), t('goals.started', 'Checking — the result appears in the room'))} />
              <Row icon={open.state === 'active' ? 'pause' : 'play-circle'} label={open.state === 'active' ? t('goals.pause', 'Pause') : t('goals.resume', 'Turn on')}
                onPress={() => { const g = { ...open, state: open.state === 'active' ? 'paused' : 'active' }; setOpen(null); act(() => saveGoal(host, g)); }} />
              <Row icon="edit-2" label={t('goals.edit', 'Change')} onPress={() => { setEdit({ ...open }); setOpen(null); }} />
              {/* Round 75: started by another app — its secret address, copied once. */}
              <Row icon="link" label={open.hook ? t('goals.hookNew', 'New address for other apps') : t('goals.hook', 'Start it from another app')}
                value={t('goals.hookHint', 'A secret web address: when a shop, form or alert calls it, a check starts with what it sent')}
                onPress={() => act(async () => {
                  const r = await hookGoal(host, open.id);
                  if (r?.url) { await Clipboard.setStringAsync(r.url); notify({ kind: 'ok', icon: 'copy', text: t('goals.hookCopied', 'Address copied — paste it where the other app sends its events. It is shown only now.') }); }
                  setOpen({ ...open, hook: true });
                })} />
              {open.hook && (
                <Row icon="link-2" label={t('goals.hookOff', 'Turn off its address')} onPress={() => act(async () => { await hookGoal(host, open.id, false); setOpen({ ...open, hook: false }); }, t('goals.hookOffDone', 'The address no longer works'))} />
              )}
              <Row icon="trash-2" danger label={t('goals.delete', 'Delete')} onPress={() => ConfirmDialogService.show({
                title: t('goals.deleteTitle', 'Delete this goal?'), message: t('goals.deleteBody', 'It stops checking; its log goes too. What it already did stays.'),
                confirmLabel: t('common.delete', 'Delete'), destructive: true,
                onConfirm: () => { setOpen(null); act(() => deleteGoal(host, open.id)); },
              })} />
            </Card>
            <SectionHeader title={t('goals.log', 'Its checks')} />
            {log === null ? <ActivityIndicator color={c.textGhost} /> : log.length ? log.map((r, i) => (
              <View key={`${r.at}${i}`} style={st.logRow}>
                <Text style={{ color: { acted: c.accent, failed: c.danger }[r.outcome] || c.textGhost, fontWeight: '700', fontSize: 12, width: 64 }}>
                  {{ acted: t('goals.acted', 'acted'), nothing: t('goals.nothing', 'nothing'), failed: t('goals.failed', 'failed'), skipped: t('goals.skipped', 'skipped') }[r.outcome] || t('goals.running', 'running')}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.textGhost, fontSize: 11.5 }}>{new Date(r.at).toLocaleString()}{r.tokens ? ` · ${k(r.tokens)} tokens` : ''}</Text>
                  {!!r.summary && <Text style={{ color: c.textSecondary, fontSize: 13 }} numberOfLines={3}>{r.summary}</Text>}
                </View>
              </View>
            )) : <Text style={{ color: c.textGhost, fontSize: 13 }}>{t('goals.noLog', 'No checks yet.')}</Text>}
          </ScrollView>
        )}
      </BottomSheet>

      {/* Making or changing one. */}
      <BottomSheet visible={!!edit} onClose={() => setEdit(null)} snapTo={0.9} eager avoidKeyboard header={<Text style={[st.head, { color: c.textPrimary }]}>{edit?.id ? t('goals.edit', 'Change') : t('goals.new', 'New goal')}</Text>}>
        {!!edit && (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[st.pad, { paddingBottom: 32 }]}>
            {assistants.length > 1 && (<>
              <Text style={[st.label, { color: c.textGhost }]}>{t('goals.who', 'Who')}</Text>
              <Chips c={c} items={assistants.map(a => a.id)} value={edit.assistant} onPick={(v) => setEdit({ ...edit, assistant: v })} label={nameOf} />
            </>)}
            {onPhone(edit.assistant) && (
              <Text style={{ color: c.danger, fontSize: 13, lineHeight: 18 }}>{t('goals.onPhone', '{{name}} answers on this phone, so its checks can\'t run on the host. Turn on "Answers on the host" in its settings (Connect).', { name: nameOf(edit.assistant) })}</Text>
            )}
            {/* Round 120: the assistant checks — or just a text at its time (a reminder: no model, no tokens). */}
            <Chips c={c} items={['think', 'notify', 'alarm', 'call']} value={['notify', 'alarm', 'call'].includes(edit.action) ? edit.action : 'think'} onPick={(v) => setEdit({ ...edit, action: v })}
              label={(v) => (v === 'notify' ? t('goals.actionNotify', 'Just tell me (a reminder)') : v === 'alarm' ? t('goals.actionAlarm', 'Ring me (an alarm)') : v === 'call' ? t('goals.actionCall', 'Call a web address') : t('goals.actionThink', 'The assistant checks'))} />
            {edit.action === 'call' && (<>
              <Text style={[st.label, { color: c.textGhost }]}>{t('goals.callTo', 'Send it to (a webhook of yours: Zapier, n8n, Home Assistant, your app)')}</Text>
              <TextInput value={edit.callUrl || ''} onChangeText={(v) => setEdit({ ...edit, callUrl: v.trim() })} autoCapitalize="none" autoCorrect={false} keyboardType="url"
                placeholder={edit.callHost ? t('goals.callKept', 'Set: {{host}} — type a new address to change it', { host: edit.callHost }) : 'https://hooks.example.com/…'} placeholderTextColor={c.textGhost}
                style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated }]} />
              <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 16 }}>{t('goals.callHint', 'When it fires, the host POSTs JSON to it — the goal, why, the watched value — with no model and no tokens. Public addresses only.')}</Text>
            </>)}
            {(edit.action === 'notify' || edit.action === 'alarm') && (<>
              <Text style={[st.label, { color: c.textGhost }]}>{t('goals.sayWhat', 'What it says')}</Text>
              <TextInput value={edit.text || ''} onChangeText={(v) => setEdit({ ...edit, text: v })} multiline maxLength={1000}
                placeholder={t('goals.sayHint', 'Time to stand up and stretch. ({{value}} puts in what a watch found)')} placeholderTextColor={c.textGhost}
                style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, minHeight: 70 }]} />
            </>)}
            {edit.action === 'think' || !edit.action ? <Text style={[st.label, { color: c.textGhost }]}>{t('goals.what', 'What to keep an eye on')}</Text> : null}
            {(edit.action === 'think' || !edit.action) && <TextInput value={edit.instruction} onChangeText={(v) => setEdit({ ...edit, instruction: v })} multiline maxLength={4000}
              placeholder={t('goals.whatHint', 'Every morning, check the new orders and tell me which are late. If a courier is late twice, draft a message to them.')}
              placeholderTextColor={c.textGhost}
              style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, minHeight: 110 }]} />}
            <TextInput value={edit.title} onChangeText={(v) => setEdit({ ...edit, title: v })} maxLength={80}
              placeholder={t('goals.name', 'A short name (optional)')} placeholderTextColor={c.textGhost}
              style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated }]} />
            <Text style={[st.label, { color: c.textGhost }]}>{t('goals.whenLabel', 'How often it checks')}</Text>
            <Chips c={c} items={[...EVERY.filter(m => m >= limits.minEvery).map(m => `every:${m}`), 'daily', 'weekly', 'once', 'event']}
              value={['daily', 'weekly', 'once'].includes(sched.kind) ? sched.kind : edit.schedule}
              onPick={(v) => setEdit({ ...edit, schedule: v === 'daily' ? writeSchedule({ kind: 'daily', time: sched.time || '09:00' })
                : v === 'weekly' ? writeSchedule({ kind: 'weekly', days: ['mon'], time: sched.time || '09:00' })
                  : v === 'once' ? writeSchedule({ kind: 'once', at: localIso(today(), sched.time || '09:00', tzOffsetMin()) }) : v })}
              label={(v) => (v === 'daily' ? t('goals.onceADay', 'Once a day') : v === 'weekly' ? t('goals.someDays', 'Some days of the week') : v === 'once' ? t('goals.onceAt', 'Once, at a time') : scheduleText(v, t))} />
            {sched.kind === 'weekly' && (<>
              <Chips c={c} items={WEEK} value={null} label={(d) => `${sched.days.includes(d) ? '✓ ' : ''}${dayNames(t)[d]}`}
                onPick={(d) => setEdit({ ...edit, schedule: writeSchedule({ ...sched, days: sched.days.includes(d) ? sched.days.filter(x => x !== d) : [...sched.days, d] }) })} />
              <TextInput value={sched.time} onChangeText={(v) => setEdit({ ...edit, schedule: writeSchedule({ ...sched, time: v.replace(/[^\d:]/g, '').slice(0, 5) }) })}
                placeholder="09:00" placeholderTextColor={c.textGhost} keyboardType="numbers-and-punctuation"
                style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, width: 110 }]} />
            </>)}
            {sched.kind === 'once' && (() => {
              const m = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)/.exec(sched.at) || [null, today(), '09:00'];
              const set = (date, time) => setEdit({ ...edit, schedule: writeSchedule({ kind: 'once', at: localIso(date, time, tzOffsetMin()) }) });
              return (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput value={m[1]} onChangeText={(v) => set(v.replace(/[^\d-]/g, '').slice(0, 10), m[2])} placeholder="2026-12-24" placeholderTextColor={c.textGhost}
                    keyboardType="numbers-and-punctuation" style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, width: 140 }]} />
                  <TextInput value={m[2]} onChangeText={(v) => set(m[1], v.replace(/[^\d:]/g, '').slice(0, 5))} placeholder="09:00" placeholderTextColor={c.textGhost}
                    keyboardType="numbers-and-punctuation" style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, width: 90 }]} />
                </View>
              );
            })()}
            {sched.kind === 'event' && (
              <Text style={{ color: c.textGhost, fontSize: 12.5, lineHeight: 17 }}>{t('goals.eventHint', 'It checks only when another app calls its address — after saving, open the goal → Start it from another app.')}</Text>
            )}
            {sched.kind === 'daily' && (
              <TextInput value={sched.time} onChangeText={(v) => setEdit({ ...edit, schedule: writeSchedule({ kind: 'daily', time: v.replace(/[^\d:]/g, '').slice(0, 5) }) })}
                placeholder="09:00" placeholderTextColor={c.textGhost} keyboardType="numbers-and-punctuation"
                style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, width: 110 }]} />
            )}
            {edit.action === 'alarm' && <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 16 }}>{t('goals.alarmHint', 'At its time your phones ring like a call from the assistant; picking up shows this text. No model, no tokens.')}</Text>}
            {/* Round 123: what it follows and what it may reach — checked by the host before every tool. */}
            {(edit.action === 'think' || !edit.action) && <RailsFields value={edit.rails} onChange={(r) => setEdit(e => ({ ...e, rails: r }))} c={c} t={t} />}
            {/* Round 121 (phase 5): a mission — a plan worked through step by step, with helpers, until done. */}
            {(edit.action === 'think' || !edit.action) && (
              <View style={st.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.textPrimary, fontSize: 15 }}>{t('goals.mission', 'Mission: keep working until it is done')}</Text>
                  <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 16 }}>{t('goals.missionHint', 'For bigger work: the assistant makes a plan, does it step by step — with helpers for parts that can run at once — and goes on by itself until every step is done, within the daily limits.')}</Text>
                </View>
                <Toggle value={!!edit.mission} onValueChange={(v) => setEdit({ ...edit, mission: v })} />
              </View>
            )}
            {/* Round 120: a watch — the host looks without the model; only a change wakes it (no tokens meanwhile). */}
            <View style={st.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.textPrimary, fontSize: 15 }}>{t('goals.watch', 'Only when a page changes')}</Text>
                <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 16 }}>{t('goals.watchHint', 'The host looks at a page or an API on the schedule, without the model, and acts only when the condition becomes true.')}</Text>
              </View>
              <Toggle value={!!edit.watch} onValueChange={(v) => setEdit({ ...edit, watch: v ? { url: '', pick: '', when: 'changed' } : null })} />
            </View>
            {!!edit.watch && (() => {
              const w = readWhen(edit.watch.when);
              const setW = (x) => setEdit({ ...edit, watch: { ...edit.watch, ...x } });
              return (<>
                <Chips c={c} items={PRESETS.map(x => x.id)} value={null} onPick={(id) => setW({ ...PRESETS.find(x => x.id === id).watch })}
                  label={(id) => ({ feed: t('goals.preset.feed', 'A feed\'s new posts'), btc: t('goals.preset.btc', 'A Bitcoin address receives'), ltc: t('goals.preset.ltc', 'A Litecoin address receives'), price: t('goals.preset.price', 'A crypto price') }[id])} />
                <TextInput value={edit.watch.url} onChangeText={(v) => setW({ url: v.trim() })} autoCapitalize="none" autoCorrect={false} keyboardType="url"
                  placeholder="https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd" placeholderTextColor={c.textGhost}
                  style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated }]} />
                <TextInput value={edit.watch.pick} onChangeText={(v) => setW({ pick: v.trim() })} autoCapitalize="none" autoCorrect={false}
                  placeholder={t('goals.pickHint', 'Value: /bitcoin/usd (JSON) or after:Price — empty: the whole page')} placeholderTextColor={c.textGhost}
                  style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated }]} />
                <Chips c={c} items={WHEN} value={w.op} onPick={(op) => setW({ when: op === 'changed' || op === 'new' ? op : `${op}:${w.arg}` })}
                  label={(op) => ({ changed: t('goals.when.changed', 'changes'), above: t('goals.when.above', 'goes above'), below: t('goals.when.below', 'goes below'), contains: t('goals.when.contains', 'shows a text'), missing: t('goals.when.missing', 'a text is gone'), new: t('goals.when.new', 'new items (a feed or a list)') }[op])} />
                {w.op !== 'changed' && w.op !== 'new' && (
                  <TextInput value={w.arg} onChangeText={(v) => setW({ when: `${w.op}:${v}` })} keyboardType={w.op === 'above' || w.op === 'below' ? 'numbers-and-punctuation' : 'default'}
                    placeholder={w.op === 'above' || w.op === 'below' ? '100000' : t('goals.whenTextHint', 'In stock')} placeholderTextColor={c.textGhost}
                    style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, width: 200 }]} />
                )}
              </>);
            })()}
            {/* Round 121 (phase 4): then another goal of this room (one step — it never loops back). */}
            {goals.some(x => x.id !== edit.id) && (<>
              <Text style={[st.label, { color: c.textGhost }]}>{t('goals.then', 'Then start (optional)')}</Text>
              <Chips c={c} items={['', ...goals.filter(x => x.id !== edit.id).map(x => x.id)]} value={edit.thenGoal || ''} onPick={(v) => setEdit({ ...edit, thenGoal: v || null })}
                label={(v) => (v ? goals.find(x => x.id === v)?.title || v : t('goals.thenNone', 'Nothing'))} />
            </>)}
            <Text style={[st.label, { color: c.textGhost }]}>{t('goals.until', 'Ends (optional)')}</Text>
            <TextInput value={edit.until ? String(edit.until).slice(0, 10) : ''} placeholder="2027-01-31" placeholderTextColor={c.textGhost} keyboardType="numbers-and-punctuation"
              onChangeText={(v) => { const d = v.replace(/[^\d-]/g, '').slice(0, 10); setEdit({ ...edit, until: /^\d{4}-\d\d-\d\d$/.test(d) ? localIso(d, '23:59', tzOffsetMin()) : (d ? d : null) }); }}
              style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated, width: 140 }]} />
            <Text style={[st.label, { color: c.textGhost }]}>{t('goals.budget', 'At most a day')}</Text>
            <Chips c={c} items={RUNS} value={edit.runsPerDay} onPick={(v) => setEdit({ ...edit, runsPerDay: v })} label={(n) => t('goals.nChecks', '{{n}} checks', { n })} />
            <Chips c={c} items={TOKENS} value={edit.tokensPerDay} onPick={(v) => setEdit({ ...edit, tokensPerDay: v })} label={(n) => t('goals.nTokens', '{{n}} tokens', { n: k(n) })} />
            <View style={st.switchRow}>
              <Text style={{ color: c.textPrimary, fontSize: 15, flex: 1 }}>{t('goals.on', 'On')}</Text>
              <Toggle value={edit.state !== 'paused'} onValueChange={(v) => setEdit({ ...edit, state: v ? 'active' : 'paused' })} />
            </View>
            <Pressable onPress={busy ? undefined : save} disabled={!ready(edit)}
              style={({ pressed }) => [st.save, { backgroundColor: c.accent, opacity: !ready(edit) ? 0.5 : pressed ? 0.85 : 1 }]} accessibilityRole="button">
              {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '700', fontSize: 15 }}>{t('common.save', 'Save')}</Text>}
            </Pressable>
            <Text style={{ color: c.textGhost, fontSize: 12, lineHeight: 17 }}>{t('goals.budgetHint', 'Fewer checks and tokens cost less. The assistant is told what is left each time and does only what the goal needs then.')}</Text>
          </ScrollView>
        )}
      </BottomSheet>
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  head: { fontSize: 17, fontWeight: '700', paddingHorizontal: 20, paddingVertical: 10 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  save: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  logRow: { flexDirection: 'row', gap: 10, paddingVertical: 6 },
});
