/**
 * Goals ON THIS DEVICE (round 121, phase 8) for a room the host cannot help in — an encrypted room,
 * or one on no host. They run while Vexyline is open here (missed checks when it opens again), with
 * the assistant's own model; nothing of them goes to a host.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import { notify } from '../../ui/notifyStore';
import { scheduleText, writeSchedule, readSchedule, localIso, tzOffsetMin } from './goals';
import RailsFields, { railsLine } from './RailsFields';
import { parseRails } from './rails';
import { listDeviceGoals, saveDeviceGoal, deleteDeviceGoal, runNow, onDeviceGoals } from '../../services/goals/deviceGoals';

const EVERY = [60, 240, 720];

// start (round 122): from the Autonomy page — { create: true } opens a new one, { edit: id } that one.
export default function DeviceGoals({ room, assistants, c, t, why, start = null }) {
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const load = useCallback(async () => setList(await listDeviceGoals(room.id)), [room.id]);
  useEffect(() => { load(); return onDeviceGoals(load); }, [load]);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (started || !start) return;
    if (start.create) { setStarted(true); setEdit({ assistantId: assistants[0]?.id, title: '', instruction: '', schedule: 'every:240', state: 'active' }); return; }
    const g = start.edit && list.find(x => x.id === start.edit);
    if (g) { setStarted(true); setEdit({ ...g }); }
  }, [start, started, list, assistants]);
  const nameOf = (id) => assistants.find(a => a.id === id)?.name || id;
  const save = async () => {
    try {
      await saveDeviceGoal({ ...edit, roomId: room.id, rails: edit.rails ? parseRails(edit.rails, u => /^https?:\/\//.test(u)) : null });
      setEdit(null);
      notify({ kind: 'ok', icon: 'check', text: t('goals.deviceSaved', 'Saved — it checks on this device') });
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: String(e?.message || e) }); }
  };
  const sched = readSchedule(edit?.schedule);
  return (
    <>
      <Footnote>{why}</Footnote>
      <SectionHeader title={t('goals.onDevice', 'On this device')} />
      <Card>
        {list.map(g => (
          <Row key={g.id} icon={g.state === 'done' ? 'check-circle' : g.state === 'paused' ? 'pause' : g.action === 'notify' ? 'bell' : g.action === 'alarm' ? 'phone-call' : 'smartphone'} iconColor={g.state === 'active' ? c.accent : undefined}
            label={g.title} value={[nameOf(g.assistantId), scheduleText(g.schedule, t), railsLine(g.rails, t), g.runs?.length ? `${g.runs[g.runs.length - 1].outcome}` : null].filter(Boolean).join(' · ')}
            onPress={() => setEdit({ ...g })} />
        ))}
        <Row icon="plus" iconColor={c.accent} label={t('goals.newOnDevice', 'New goal on this device')}
          onPress={() => setEdit({ assistantId: assistants[0]?.id, title: '', instruction: '', schedule: 'every:240', state: 'active' })} />
      </Card>
      {!!edit && (
        <View style={[st.box, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
          <View style={st.chips}>
            {assistants.map(a => (
              <Pressable key={a.id} onPress={() => setEdit({ ...edit, assistantId: a.id })} style={[st.chip, { borderColor: edit.assistantId === a.id ? c.accent : c.border }]}>
                <Text style={{ color: edit.assistantId === a.id ? c.accent : c.textSecondary, fontSize: 13 }}>{a.name}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={edit.instruction} onChangeText={(v) => setEdit({ ...edit, instruction: v })} multiline maxLength={4000}
            placeholder={t('goals.whatHint', 'Every morning, check the new orders and tell me which are late. If a courier is late twice, draft a message to them.')} placeholderTextColor={c.textGhost}
            style={[st.input, { color: c.textPrimary, borderColor: c.border, minHeight: 90 }]} />
          <View style={st.chips}>
            {[...EVERY.map(m => `every:${m}`), 'daily', 'once'].map(v => {
              const on = v === 'daily' ? sched.kind === 'daily' : v === 'once' ? sched.kind === 'once' : edit.schedule === v;
              return (
                <Pressable key={v} style={[st.chip, { borderColor: on ? c.accent : c.border }]}
                  onPress={() => setEdit({ ...edit, schedule: v === 'daily' ? writeSchedule({ kind: 'daily', time: '09:00' }) : v === 'once' ? writeSchedule({ kind: 'once', at: localIso(new Date().toISOString().slice(0, 10), '18:00', tzOffsetMin()) }) : v })}>
                  <Text style={{ color: on ? c.accent : c.textSecondary, fontSize: 13 }}>{v === 'daily' ? t('goals.onceADay', 'Once a day') : v === 'once' ? t('goals.onceAt', 'Once, at a time') : scheduleText(v, t)}</Text>
                </Pressable>
              );
            })}
          </View>
          {(sched.kind === 'daily') && (
            <TextInput value={sched.time} onChangeText={(v) => setEdit({ ...edit, schedule: writeSchedule({ kind: 'daily', time: v.replace(/[^\d:]/g, '').slice(0, 5) }) })}
              placeholder="09:00" placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary, borderColor: c.border, width: 110 }]} />
          )}
          {(sched.kind === 'once') && (
            <TextInput value={String(sched.at).slice(0, 16).replace('T', ' ')} placeholder="2026-12-24 18:00" placeholderTextColor={c.textGhost}
              onChangeText={(v) => { const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)$/.exec(v.trim()); setEdit({ ...edit, schedule: m ? writeSchedule({ kind: 'once', at: localIso(m[1], m[2], tzOffsetMin()) }) : edit.schedule }); }}
              style={[st.input, { color: c.textPrimary, borderColor: c.border, width: 180 }]} />
          )}
          {edit.action !== 'notify' && edit.action !== 'alarm' && <RailsFields value={edit.rails} onChange={(r) => setEdit(e => ({ ...e, rails: r }))} c={c} t={t} />}
          <View style={st.row}>
            {!!edit.id && <Pressable onPress={async () => { await deleteDeviceGoal(edit.id); setEdit(null); }} style={[st.btn, { borderColor: c.border }]}><Text style={{ color: c.danger }} numberOfLines={1}>{t('goals.delete', 'Delete')}</Text></Pressable>}
            {!!edit.id && <Pressable onPress={() => { runNow(edit.id); setEdit(null); }} style={[st.btn, { borderColor: c.border }]}><Text style={{ color: c.textPrimary }} numberOfLines={1}>{t('goals.runNow', 'Check now')}</Text></Pressable>}
            <Pressable onPress={save} disabled={!edit.instruction?.trim() || !edit.assistantId} style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent, opacity: edit.instruction?.trim() ? 1 : 0.5 }]}>
              <Text style={{ color: c.bgBase, fontWeight: '700' }} numberOfLines={1}>{t('common.save', 'Save')}</Text>
            </Pressable>
          </View>
        </View>
      )}
      <Footnote>{t('goals.deviceHow', 'These run while Vexyline is open on this device — the desktop app, often open all day, is a good place for them; a check missed while it was closed runs when it opens. Nothing of them goes to a host. For reminders at a time, just ask the assistant ("remind me at 9") — they arrive even with the app closed.')}</Footnote>
    </>
  );
}

const st = StyleSheet.create({
  box: { marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  // Round 130: the three buttons share the width and wrap on a narrow phone (they ran past the card).
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  btn: { borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, height: 42, alignItems: 'center', justifyContent: 'center', flexGrow: 1, flexBasis: 0, minWidth: 92 },
});
