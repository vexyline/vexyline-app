/**
 * CLOUD MACHINES (round 62) — one bottom sheet: your machines on Vexyline
 * Cloud, "Add a machine", and for each: start / stop, size, use on this phone,
 * delete. Round 78: the plan's compute POOL (processor, memory, disk — shared
 * with hosted projects) is shown on top; there is no count — each machine is
 * as big as you pick. The numbers are the service's.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, TextInput } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import BottomSheet from '../ui/BottomSheet';
import Skeleton from '../ui/Skeleton';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import { SheetScroll } from '../sheets/EntitySheetKit';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import {
  cloudMachines, createCloudMachine, resizeCloudMachine, startCloudMachine, stopCloudMachine, deleteCloudMachine,
  addToThisPhone, removeFromThisPhone, phoneConnectionId, sizeText, machinesView, stepSize, newMachineSize, gbText,
} from '../../services/machines/cloudMachines';

/**
 * Round 90: `adding` — only what makes a new one (the pool, the form, the plan) — Add a machine's
 * Vexyline Cloud pill; `onOpen(machine)` — a machine's own page (Settings → Providers and machines).
 */
export default function CloudMachinesSheet({ visible, instanceId, onClose, onPlans, adding = false, onOpen = null, embedded = false }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const [info, setInfo] = useState(null);       // null: loading · false: could not load
  const [busy, setBusy] = useState(null);       // a machine's id, or 'add'
  const [form, setForm] = useState(null);       // { id?: machine being resized, name, cpuPct, memMb, diskMb }
  const connections = useSelector(st => st.connections?.connections) || [];

  const load = useCallback((quiet) => {
    if (!quiet) setInfo(null);
    cloudMachines(instanceId).then(setInfo).catch(() => { if (!quiet) setInfo(false); });
  }, [instanceId]);
  useEffect(() => { if (visible) load(); }, [visible, load]);

  const run = useCallback(async (key, fn, okText) => {
    if (busy) return false;
    setBusy(key);
    try { await fn(); if (okText) notify({ kind: 'ok', icon: 'check', text: okText }); return true; }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: e?.code === 'offline' ? t('machines.offline', 'Vexyline Cloud is not reachable right now') : serverText(e) }); return false; }
    finally { setBusy(null); load(true); }
  }, [busy, load, t]);
  useEffect(() => { if (!visible) setForm(null); }, [visible]);
  // Adding (round 90): the new machine's form is open from the start.
  useEffect(() => { if (adding && info && machinesView(info).canAdd && !form) setForm({ name: '', ...newMachineSize(info.compute) }); }, [adding, info]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!visible) return null;
  const v = machinesView(info || null);
  const header = (
    <View style={st.head}>
      <View style={st.headBtn} />
      <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{t('machines.title', 'Cloud machines')}</Text>
      <Pressable onPress={onClose} hitSlop={10} style={st.headBtn} accessibilityRole="button" accessibilityLabel={t('common.close', 'Close')}><Feather name="x" size={20} color={c.textSecondary} /></Pressable>
    </View>
  );

  const body = (
        <View style={[st.pad, embedded && { paddingHorizontal: 0 }]}>
          {info === null && <Skeleton.Rows rows={2} rowH={104} gap={12} />}

          {info === false && (
            <View style={st.center}>
              <Feather name="cloud-off" size={26} color={c.textGhost} />
              <Text style={{ color: c.textSecondary, textAlign: 'center' }}>{t('machines.offline', 'Vexyline Cloud is not reachable right now')}</Text>
              <Pressable onPress={() => load()} style={[st.cta, { backgroundColor: c.bgElevated }]}><Text style={{ color: c.textPrimary, fontWeight: '700' }}>{t('common.retry', 'Try again')}</Text></Pressable>
            </View>
          )}

          {!!info && (
            <Text style={{ color: c.textSecondary, lineHeight: 20, fontSize: 13.5 }}>
              {t('machines.about', 'A computer of your own on Vexyline Cloud, closed off from everyone else\'s. Your assistants run commands, build and keep files there.')}
            </Text>
          )}

          {!!info && v.offered && !v.needsPlan && !!info.compute && <PoolCard c={c} t={t} compute={info.compute} />}

          {!!info && !v.offered && (
            <Text style={{ color: c.textGhost, textAlign: 'center', paddingVertical: 18 }}>{t('machines.notOffered', 'Cloud machines are not open on this service yet.')}</Text>
          )}

          {!!info && v.needsPlan && (
            <Pressable onPress={onPlans} accessibilityRole="button" style={({ pressed }) => [st.card, { backgroundColor: c.bgElevated, borderColor: c.border }, pressed && { opacity: 0.85 }]}>
              <View style={[st.badge, { backgroundColor: `${c.accent}22` }]}><Feather name="zap" size={18} color={c.accent} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: c.textPrimary }}>{t('machines.needsPlan', 'Part of Plus and Pro')}</Text>
                <Text style={{ fontSize: 13, color: c.textSecondary }}>{t('machines.seePlans', 'See the plans')}</Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.textGhost} />
            </Pressable>
          )}

          {/* Round 94: the service makes the machine image itself the first time. */}
          {info?.image?.state === 'building' && (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: c.bgElevated }}>
              <ActivityIndicator size="small" color={c.textSecondary} />
              <Text style={{ flex: 1, fontSize: 13, color: c.textSecondary }}>{t('machines.imageBuilding', 'Preparing machines on the service for the first time — a few minutes. Machines start as soon as it is ready.')}</Text>
            </View>
          )}
          {!adding && v.list.map((m) => (
            <MachineCard key={m.id} m={m} c={c} t={t} instanceId={instanceId} busy={busy} run={run} form={form} setForm={setForm} compute={info?.compute} connections={connections} onOpen={onOpen} />
          ))}

          {!!info && v.canAdd && form && !form.id && (
            <View style={[st.box, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
              <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.textPrimary }}>{t('machines.newTitle', 'A new machine')}</Text>
              <SizeForm c={c} t={t} form={form} setForm={setForm} compute={info.compute} busy={busy === 'add'}
                onSave={() => run('add', () => createCloudMachine(instanceId, form), t('machines.added', 'Your machine is ready — it starts when it is first used')).then(ok => { if (ok) { setForm(null); if (adding) onClose?.(); } })} />
            </View>
          )}
          {!!info && v.canAdd && !(form && !form.id) && (
            <Pressable onPress={() => setForm({ name: '', ...newMachineSize(info.compute) })} disabled={!!busy} accessibilityRole="button"
              style={({ pressed }) => [st.cta, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]}>
              <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 15.5 }}>{t('machines.addMachine', 'Add a machine')}</Text>
            </Pressable>
          )}
          {!!info && v.noDisk && (
            <Text style={{ fontSize: 12.5, color: c.textSecondary, textAlign: 'center' }}>{t('machines.noDisk', 'All the disk in your plan is given out — delete a machine to make another.')}</Text>
          )}
          {!!info && v.offered && !v.needsPlan && (
            <Text style={{ fontSize: 12, color: c.textGhost, textAlign: 'center', lineHeight: 17 }}>
              {[t('machines.poolHint', 'Make as many machines as you like. Processor and memory count only while a machine runs (hosted projects share them); disk counts while it exists.'),
                t('machines.idle', 'A machine nobody uses for {{n}} minutes goes to sleep; its files stay, and it wakes on the next use.', { n: info.idleMinutes })].join('\n')}
            </Text>
          )}
        </View>
  );
  if (embedded) return body;
  return (
    <BottomSheet visible onClose={onClose} header={header} snapTo={0.8} eager>
      <SheetScroll>{body}</SheetScroll>
    </BottomSheet>
  );
}

/** Why a machine did not start, in words (round 90: it only said "Did not start"). */
export function failWords(code, t) {
  return ({
    image: t('machines.why.image2', 'The machine image could not be made on the service yet — try again in a few minutes.'),
    limits: t('machines.why.limits', 'The service could not set its processor and memory limits — its owner runs update.sh.'),
    engine: t('machines.why.engine', 'The service\'s container engine is not answering — try again in a minute.'),
    runner: t('machines.why.runner', 'It started, but the runner inside did not answer.'),
    port: t('machines.why.port', 'It started without an address — try again.'),
    start: t('machines.why.start', 'The service could not start it. Its owner sees why with update.sh (the machines check), or in its log.'),
  })[code] || null;
}

/** One cloud machine: its state, and start / sleep, size, use on this phone, delete (and open its page). */
export function MachineCard({ m, c, t, instanceId, busy, run, form, setForm, compute, connections, onOpen }) {
  const stateText = (s) => ({ running: t('machines.state.running', 'Running'), stopped: t('machines.state.stopped', 'Asleep'), creating: t('machines.state.creating', 'Starting…'), failed: t('machines.state.failed', 'Did not start') }[s] || s);
  const why = m.state === 'failed' ? failWords(m.error, t) : null;
  const here = connections.some(x => x.id === phoneConnectionId(m.id));
  const running = m.state === 'running';
  const working = busy === m.id;
  return (
    <View key={m.id} style={[st.box, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[st.badge, { backgroundColor: running ? `${c.accent}22` : c.bgBase }]}><Feather name="server" size={18} color={running ? c.accent : c.textGhost} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.textPrimary }} numberOfLines={1}>{m.name}</Text>
          <Text style={{ fontSize: 12.5, color: m.state === 'failed' ? c.danger : c.textSecondary }} numberOfLines={1}>{stateText(m.state)} · {sizeText(m, t)}</Text>
          {!!why && <Text style={{ fontSize: 12, color: c.textSecondary }}>{why}</Text>}
        </View>
        {working && <ActivityIndicator color={c.accent} />}
      </View>
      <View style={st.actions}>
        <Chip c={c} icon={running ? 'moon' : 'play'} label={running ? t('machines.stop', 'Put to sleep') : t('machines.start', 'Start')} disabled={!!busy}
          onPress={() => run(m.id, () => (running ? stopCloudMachine(instanceId, m.id) : startCloudMachine(instanceId, m.id)))} />
        {!running && (
          <Chip c={c} icon="sliders" label={t('machines.size', 'Size')} disabled={!!busy} on={form?.id === m.id}
            onPress={() => setForm(form?.id === m.id ? null : { id: m.id, name: m.name, cpuPct: m.cpuPct, memMb: m.memMb, diskMb: m.diskMb })} />
        )}
        <Chip c={c} icon={here ? 'check' : 'smartphone'} label={here ? t('machines.onPhone', 'On this phone') : t('machines.usePhone', 'Use on this phone')} disabled={!!busy} on={here}
          onPress={() => run(m.id, () => (here ? removeFromThisPhone(m.id) : addToThisPhone(instanceId, m)),
            here ? t('machines.removedPhone', 'Taken off this phone\'s machines') : t('machines.addedPhone', 'Added to this phone\'s machines'))} />
        {!!onOpen && <Chip c={c} icon="arrow-right" label={t('machines.open', 'Open')} disabled={!!busy} onPress={() => onOpen(m)} />}
        <Chip c={c} icon="trash-2" label={t('common.delete', 'Delete')} danger disabled={!!busy}
          onPress={() => ConfirmDialogService.show({
            title: t('machines.deleteTitle', 'Delete "{{name}}"?', { name: m.name }),
            message: t('machines.deleteBody', 'The machine and every file on it are removed. This cannot be undone.'),
            confirmLabel: t('common.delete', 'Delete'), destructive: true,
            onConfirm: () => run(m.id, () => deleteCloudMachine(instanceId, m.id)),
          })} />
      </View>
      {form?.id === m.id && (
        <SizeForm c={c} t={t} form={form} setForm={setForm} compute={compute} resize busy={busy === m.id}
          onSave={() => run(m.id, () => resizeCloudMachine(instanceId, m.id, { name: form.name, cpuPct: form.cpuPct, memMb: form.memMb }), t('machines.resized', 'Saved — the new size counts from its next start')).then(ok => { if (ok) setForm(null); })} />
      )}
    </View>
  );
}

/** The plan's pool: processor and memory in use (running machines and projects), disk given out. */
function PoolCard({ c, t, compute }) {
  const rows = [
    ['cpuPct', t('machines.pool.cpu', 'Processor'), (n) => t('machines.cores', '{{n}} cores', { n: +(n / 100).toFixed(2) })],
    ['memMb', t('machines.pool.mem', 'Memory'), gbText],
    ['diskMb', t('machines.pool.disk', 'Disk'), gbText],
  ];
  return (
    <View style={[st.box, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
      <Text style={{ fontSize: 13, fontWeight: '800', color: c.textSecondary, textTransform: 'uppercase', letterSpacing: 0.6 }}>{t('machines.pool.title', 'Your cloud compute')}</Text>
      {rows.map(([k, label, fmt]) => {
        const total = compute.pool?.[k] || 0;
        const used = Math.min(total, compute.used?.[k] || 0);
        const pct = total ? Math.round((used / total) * 100) : 0;
        return (
          <View key={k} style={{ gap: 5 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.textPrimary }}>{label}</Text>
              <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{t('machines.pool.of', '{{used}} of {{total}}', { used: fmt(used), total: fmt(total) })}</Text>
            </View>
            <View style={[st.meter, { backgroundColor: c.bgBase }]}><View style={[st.meterFill, { width: `${pct}%`, backgroundColor: pct >= 90 ? c.danger : c.accent }]} /></View>
          </View>
        );
      })}
    </View>
  );
}

/** Name and size of a new machine (or a stopped one's processor and memory), in steps, within the pool. */
function SizeForm({ c, t, form, setForm, compute, resize, busy, onSave }) {
  const pool = compute?.pool || {};
  const left = compute?.left || {};
  const rows = [
    ['cpuPct', t('machines.pool.cpu', 'Processor'), (n) => t('machines.cores', '{{n}} cores', { n: +(n / 100).toFixed(2) }), pool.cpuPct],
    ['memMb', t('machines.pool.mem', 'Memory'), gbText, pool.memMb],
    ...(resize ? [] : [['diskMb', t('machines.pool.disk', 'Disk'), gbText, left.diskMb]]),
  ];
  return (
    <View style={{ gap: 10 }}>
      <TextInput value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder={t('machines.namePh', 'Name (optional)')} placeholderTextColor={c.textGhost}
        maxLength={60} style={[st.input, { color: c.textPrimary, backgroundColor: c.bgBase }]} />
      {rows.map(([k, label, fmt, max]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: c.textPrimary }}>{label}</Text>
          <Pressable onPress={() => setForm(stepSize(form, k, -1, max))} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('machines.less', 'Less')} style={[st.step, { backgroundColor: c.bgBase }]}><Feather name="minus" size={16} color={c.textPrimary} /></Pressable>
          <Text style={{ minWidth: 76, textAlign: 'center', fontSize: 14, fontWeight: '800', color: c.textPrimary }}>{fmt(form[k])}</Text>
          <Pressable onPress={() => setForm(stepSize(form, k, 1, max))} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('machines.more', 'More')} style={[st.step, { backgroundColor: c.bgBase }]}><Feather name="plus" size={16} color={c.textPrimary} /></Pressable>
        </View>
      ))}
      {resize && <Text style={{ fontSize: 12, color: c.textGhost }}>{t('machines.diskStays', 'Its disk stays {{n}}.', { n: gbText(form.diskMb) })}</Text>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={() => setForm(null)} accessibilityRole="button" style={[st.cta, { flex: 1, height: 44, backgroundColor: c.bgBase }]}><Text style={{ color: c.textPrimary, fontWeight: '700' }}>{t('common.cancel', 'Cancel')}</Text></Pressable>
        <Pressable onPress={onSave} disabled={busy} accessibilityRole="button" style={[st.cta, { flex: 1, height: 44, backgroundColor: c.accent }]}>
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{resize ? t('common.save', 'Save') : t('machines.make', 'Make it')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

function Chip({ c, icon, label, onPress, disabled, danger, on }) {
  const col = danger ? c.danger : on ? c.accent : c.textPrimary;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [st.chip, { backgroundColor: c.bgBase, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}>
      <Feather name={icon} size={14} color={col} />
      <Text style={{ fontSize: 12.5, fontWeight: '700', color: col }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10 },
  headBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  pad: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 30 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, borderWidth: 1 },
  box: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  badge: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17 },
  meter: { height: 6, borderRadius: 3, overflow: 'hidden' },
  meterFill: { height: 6, borderRadius: 3 },
  input: { height: 42, borderRadius: 12, paddingHorizontal: 12, fontSize: 14.5 },
  step: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cta: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
});
