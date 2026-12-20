import { getContinuation } from '../../db/continuation';
/**
 * In-app controls for workflows and workspaces (not assistant-only):
 *   WorkflowPanel   Run now · Run by itself (routine: YOUR approval, pinned
 *                   to this exact text) · recent runs with step output
 *   WorkspacePanel  Push to a machine · Checkpoint · history with Undo
 */
import { t as tx } from '../../i18n';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet, TextInput } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector, shallowEqual } from 'react-redux';
import { Toggle } from '../settings/SettingsPrimitives';
import { parseWorkflow } from '../../services/workflows/workflow';
import { runWorkflow, recentRuns, liveRun, deleteRun, clearRuns } from '../../services/workflows/engine';
import { sandboxState } from '../../services/exec/sandbox';
import { setRoutine, routineState, afterSync } from '../../services/workflows/scheduler';
import { history, changeFiles, undoChangeSet, checkpoint } from '../../services/workspace/journal';
import HostHistoryRow from './HostHistoryRow';
import { syncBoth } from '../../services/workspace/sync';
import { loadKey } from '../../services/llm/secrets';
import Skeleton from '../ui/Skeleton';
import WorkspaceFiles, { FileSheet, FoldHeader } from './WorkspaceFiles';
import AppReadme from './app/AppReadme';

const Btn = ({ icon, label, onPress, busy, primary, c, disabled, small }) => (
  <Pressable onPress={onPress} disabled={busy || disabled}
    style={({ pressed }) => [st.btn, small && st.btnSmall, primary ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: c.border }, (pressed || disabled) && { opacity: 0.7 }]}>
    {busy ? <ActivityIndicator size="small" color={primary ? c.bgBase : c.textSecondary} /> : <Feather name={icon} size={small ? 13 : 15} color={primary ? c.bgBase : c.textSecondary} />}
    <Text style={{ fontWeight: '700', fontSize: small ? 12.5 : 14, color: primary ? c.bgBase : c.textSecondary }} numberOfLines={1}>{label}</Text>
  </Pressable>
);

const FROM = {
  answer: () => tx('notebook.ui.workflowPanels.fromAnswer', 'your answer'),
  input: () => tx('notebook.ui.workflowPanels.fromInput', 'run input'),
  step: () => tx('notebook.ui.workflowPanels.fromStep', 'earlier step'),
};
/** "city = Paris (your answer) · step 1 stdout (earlier step)" */
const usesLine = (raw) => {
  let list = [];
  try { list = JSON.parse(raw || '[]') || []; } catch { list = []; }
  return list.map(u => (u.from === 'step' ? `${u.name} (${FROM.step()})` : `${u.name} = ${u.value} (${FROM[u.from]?.() || u.from})`)).join(' · ');
};
const RUN_ICON = { ok: 'check-circle', running: 'loader', waiting: 'pause-circle', unreachable: 'wifi-off', refused: 'slash' };

/** One input: chips for a choice, a text field otherwise (numeric keyboard for numbers). */
function InputField({ def, value, onChange, c, missing = false }) {
  return (
    <View style={{ gap: 6 }}>
      {!!def.label && <Text style={{ fontSize: 12.5, color: missing ? c.danger : c.textSecondary }}>{def.label}</Text>}
      {def.type === 'choice' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {def.choices.map(ch => {
            const on = ch === value;
            return (
              <Pressable key={ch} onPress={() => onChange(ch)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
                <Text style={{ fontSize: 13, fontWeight: on ? '700' : '500', color: on ? c.accent : c.textSecondary }}>{ch}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <TextInput value={String(value ?? '')} onChangeText={onChange} keyboardType={def.type === 'number' ? 'numeric' : 'default'}
          placeholder={def.name} placeholderTextColor={c.textGhost} autoCapitalize="none"
          style={[st.input, { color: c.textPrimary, borderColor: missing ? c.danger : c.border, backgroundColor: c.bgBase }]} />
      )}
    </View>
  );
}

export function WorkflowPanel({ artifact, theme, autoRun = false }) {
  const c = theme.colors;
  const w = parseWorkflow(artifact.content);
  const [runs, setRuns] = useState(null);   // null: still reading (a skeleton, not a sudden list)
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const [down, setDown] = useState(null);   // { machine, detail }: a run that could not reach its machine
  const load = useCallback(() => recentRuns(artifact.id, { limit: 8 }).then(setRuns).catch(() => {}), [artifact.id]);
  useEffect(() => { load(); }, [load, artifact.routine?.lastRunAt]);
  const state = routineState(artifact);
  // A run in progress (started here, by an assistant, or by a routine):
  // show its current step, and refresh the list when it ends.
  const [live, setLive] = useState(() => liveRun.get(artifact.id) || null);
  useEffect(() => {
    let was = !!liveRun.get(artifact.id);
    const id = setInterval(() => {
      const now = liveRun.get(artifact.id) || null;
      setLive(now);
      if (was && !now) { load(); setRunsOpen(true); }   // a run just ended: show it
      was = !!now;
    }, 700);
    return () => clearInterval(id);
  }, [artifact.id, load]);

  const [more, setMore] = useState(false);
  const [runsOpen, setRunsOpen] = useState(false);
  const runners = useSelector(st2 => (st2.connections?.connections || []).filter(x => x.kind === 'runner'));
  // Inputs: editable before a run (defaults filled); a paused run's question.
  const [values, setValues] = useState(() => Object.fromEntries(w.inputs.map(d => [d.name, d.default || ''])));
  const [needs, setNeeds] = useState(null);       // names the last Run was missing
  const [waiting, setWaiting] = useState(null);   // { name, label, type, choices } — the run is paused on it
  const [answer, setAnswer] = useState('');
  const loadWaiting = useCallback(() => {
    getContinuation(`workflow:${artifact.id}`).then((cn) => {
      const a = cn?.status === 'paused' ? cn.meta?.awaiting : null;
      setWaiting(a || null); setAnswer(a?.default || '');
    }).catch(() => setWaiting(null));
  }, [artifact.id]);
  useEffect(() => { loadWaiting(); }, [loadWaiting, runs]);
  const machineOf = (s2) => (s2.kind === 'sync' ? `sync → ${s2.target || w.machine || '?'}`
    : (s2.target && s2.target.toLowerCase() !== 'sandbox') ? s2.target
      : s2.lang === 'sh' ? (w.machine || tx('notebook.ui.workflowPanels.aMachine', 'a machine'))
        : tx('notebook.ui.workflowPanels.inSandbox', 'in-app sandbox'));
  const run = async (override = null, extra = null) => {
    setBusy(true); setNeeds(null);
    try {
      const r = extra
        ? await runWorkflow(artifact, { trigger: 'manual', resume: true, inputs: extra })
        : await runWorkflow(artifact, { trigger: 'manual', override, inputs: values });
      if (r?.status === 'needs_input') setNeeds(r.inputs.map(d => d.name));
      setDown(r?.status === 'unreachable' ? { machine: r.machine, detail: r.summary, override } : null);
    } finally { setBusy(false); load(); loadWaiting(); }
  };
  // Opened with "Run (without AI)" from the Notebook: start once.
  const started = React.useRef(false);
  useEffect(() => {
    if (autoRun && !started.current && !liveRun.get(artifact.id)) { started.current = true; run(); }
  }, [autoRun]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[st.card, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
      {w.steps.some(s2 => s2.kind === 'code' && s2.lang !== 'sh' && !(s2.target && s2.target.toLowerCase() !== 'sandbox')) && (() => {
        const sb = sandboxState();
        return (
          <Text style={{ fontSize: 12, color: sb === 'ready' ? c.accent : sb === 'missing' ? c.danger : c.textGhost }}>
            {sb === 'ready' ? tx('notebook.ui.workflowPanels.sandboxReady', 'In-app sandbox: ready')
              : sb === 'missing' ? tx('notebook.ui.workflowPanels.sandboxMissing', 'In-app sandbox: not in this build (react-native-webview) — js/python steps cannot run')
                : tx('notebook.ui.workflowPanels.sandboxStarting', 'In-app sandbox: starting…')}
          </Text>
        );
      })()}
      <Text style={[st.meta, { color: c.textSecondary }]}>
        {tx('notebook.ui.workflowPanels.lengthStepsV1V2Trigger', '{{length}} steps{{v1}}{{v2}} · trigger: {{label}}', { length: w.steps.length, v1: w.machine ? ` · ${w.machine}` : '', v2: w.workspace ? ` · ${w.workspace}` : '', label: w.trigger.label })}
      </Text>
      {/* Each step and WHERE it runs: the phone's sandbox or a machine. */}
      <View style={{ gap: 3 }}>
        {w.steps.map((s2, i) => {
          const local = machineOf(s2) === tx('notebook.ui.workflowPanels.inSandbox', 'in-app sandbox');
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 12.5, color: c.textGhost, width: 18 }}>{i + 1}.</Text>
              <Text style={{ flex: 1, fontSize: 13, color: c.textPrimary }} numberOfLines={1}>{s2.name}{s2.ask ? '  ?' : ''}</Text>
              <View style={[st.where, { borderColor: local ? c.border : c.accent }]}>
                <Feather name={local ? 'smartphone' : 'monitor'} size={11} color={local ? c.textSecondary : c.accent} />
                <Text style={{ fontSize: 11.5, color: local ? c.textSecondary : c.accent }} numberOfLines={1}>{machineOf(s2)}</Text>
              </View>
            </View>
          );
        })}
      </View>
      {/* A machine that did not answer: nothing ran. Try again, or run here — your choice. */}
      {!!down && !busy && (
        <View style={[st.ask, { borderColor: c.danger, backgroundColor: c.bgBase }]}>
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.danger }}>{tx('notebook.ui.workflowPanels.notReached', 'Could not reach {{name}} — nothing ran', { name: down.machine })}</Text>
          <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{down.detail}</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Btn small icon="refresh-cw" label={tx('notebook.ui.workflowPanels.retry', 'Try again')} c={c} onPress={() => run(down.override || null)} />
            <Btn small icon="smartphone" label={tx('notebook.ui.workflowPanels.runHereInstead', 'Run here instead')} c={c} onPress={() => run({ local: true })} />
          </View>
        </View>
      )}
      {/* The workflow's inputs, editable before running. */}
      {w.inputs.length > 0 && (
        <View style={{ gap: 8 }}>
          {w.inputs.map(d => (
            <InputField key={d.name} def={d} value={values[d.name] ?? ''} c={c} missing={!!needs?.includes(d.name)}
              onChange={v => setValues(x => ({ ...x, [d.name]: v }))} />
          ))}
        </View>
      )}
      {/* Paused at a step that asks: answer here and continue. */}
      {!!waiting && !live && (
        <View style={[st.ask, { borderColor: c.accent, backgroundColor: c.bgBase }]}>
          <Text style={[st.label, { color: c.accent, marginTop: 0 }]}>{tx('notebook.ui.workflowPanels.waitingForInput', 'Waiting for your answer · step {{n}}', { n: (waiting.step ?? 0) + 1 })}</Text>
          <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.textPrimary }}>{waiting.label}</Text>
          <InputField def={{ ...waiting, label: null }} value={answer} c={c} onChange={setAnswer} missing={!!waiting.error} />
          {!!waiting.error && <Text style={{ fontSize: 12, color: c.danger }}>{waiting.error}</Text>}
          <Btn icon="play" label={tx('notebook.ui.workflowPanels.continue', 'Continue')} primary c={c} busy={busy}
            disabled={!String(answer).trim()} onPress={() => run(null, { [waiting.name]: answer })} />
        </View>
      )}
      {/* A long Run button and, right beside it, a small ⋯ with more ways to run. */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Btn icon="play" label={tx('notebook.ui.workflowPanels.runNow', 'Run now')} onPress={() => run()} busy={busy || !!live} primary c={c} disabled={!w.steps.length || !!live} />
        </View>
        <Pressable onPress={() => setMore(v => !v)} disabled={!!live} accessibilityLabel={tx('notebook.ui.workflowPanels.more', 'More ways to run')}
          style={({ pressed }) => [st.moreBtn, { backgroundColor: c.accent }, (pressed || live) && { opacity: 0.8 }]}>
          <Feather name="more-horizontal" size={18} color={c.bgBase} />
        </Pressable>
      </View>
      {more && (
        <View style={[st.menu, { borderColor: c.border, backgroundColor: c.bgBase }]}>
          <MenuRow c={c} icon="smartphone" label={tx('notebook.ui.workflowPanels.runLocal', 'Run here, on the phone')}
            note={tx('notebook.ui.workflowPanels.runLocalNote', 'js / python in the in-app sandbox; steps that need a machine are skipped')}
            onPress={() => { setMore(false); run({ local: true }); }} />
          {runners.map(r => (
            <MenuRow key={r.id} c={c} icon="monitor" label={tx('notebook.ui.workflowPanels.runOn', 'Run on {{name}}', { name: r.label || r.baseUrl })}
              note={tx('notebook.ui.workflowPanels.runOnNote', 'every machine step goes to this machine')}
              onPress={() => { setMore(false); run({ machine: r.label }); }} />
          ))}
          <MenuRow c={c} icon="trash-2" label={tx('notebook.ui.workflowPanels.clearRecentRuns', 'Clear recent runs')}
            onPress={async () => { setMore(false); await clearRuns(artifact.id); load(); }} />
        </View>
      )}
      {!!live && (
        <Text style={{ fontSize: 12.5, color: c.textSecondary }}>
          {tx('notebook.ui.workflowPanels.runningStep', 'Running step {{step}} of {{of}}: {{name}}', { step: live.step, of: live.of, name: live.name })}
        </Text>
      )}
      {w.trigger.kind !== 'manual' && (
        <View style={st.row}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14.5, color: c.textPrimary, fontWeight: '600' }}>{tx('notebook.ui.workflowPanels.runByItself', 'Run by itself (')}{w.trigger.label})</Text>
            <Text style={{ fontSize: 12, color: state === 'changed' ? c.danger : c.textGhost, marginTop: 2 }}>
              {state === 'approved' ? tx('notebook.ui.workflowPanels.approvedForThisExactVersion', 'Approved for this exact version of the steps.')
                : state === 'changed' ? tx('notebook.ui.workflowPanels.theStepsChangedSinceYou', 'The steps changed since you approved — it will not run until you approve again.')
                  : tx('notebook.ui.workflowPanels.offTurningItOnApproves', 'Off. Turning it on approves these exact steps; any change needs your approval again.')}
            </Text>
          </View>
          <Toggle value={state === 'approved'} onValueChange={v => setRoutine(artifact, { enabled: v })} />
        </View>
      )}
      {/* Recent runs: a closed row that says whether there are any (a spinner
          while reading) — the screen opens at its final height, and the list
          shows only when asked for. */}
      <Pressable onPress={() => runs?.length && setRunsOpen(v => !v)} style={st.runsHead} accessibilityRole="button"
        accessibilityState={{ expanded: runsOpen }}>
        <Feather name={runsOpen ? 'chevron-down' : 'chevron-right'} size={14} color={runs?.length ? c.textSecondary : c.textGhost} />
        <Text style={[st.label, { color: c.textGhost, flex: 1 }]}>{tx('notebook.ui.workflowPanels.recentRuns', 'Recent runs')}</Text>
        {runs === null
          ? <ActivityIndicator size="small" color={c.textGhost} />
          : <Text style={{ fontSize: 12, color: c.textGhost }}>{runs.length ? String(runs.length) : tx('notebook.ui.workflowPanels.noRuns', 'none yet')}</Text>}
        {runsOpen && !!runs?.length && (
          <Pressable hitSlop={8} onPress={async () => { await clearRuns(artifact.id); load(); }} style={{ marginLeft: 12 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: c.textSecondary }}>{tx('notebook.ui.workflowPanels.clearRuns', 'Clear')}</Text>
          </Pressable>
        )}
      </Pressable>
      {(runsOpen ? runs || [] : []).map(r => (
        <Pressable key={r.id} onPress={() => setOpen(open === r.id ? null : r.id)} style={st.run}>
          <View style={st.runHead}>
            <Feather name={RUN_ICON[r.status] || 'x-circle'} size={14}
              color={r.status === 'ok' ? c.accent : r.status === 'running' || r.status === 'waiting' ? c.textSecondary : c.danger} />
            <Text style={{ flex: 1, fontSize: 13, color: c.textPrimary }} numberOfLines={open === r.id ? 3 : 1}>{r.summary || r.status}</Text>
            <Text style={{ fontSize: 11.5, color: c.textGhost }}>{`${r.trigger} · ${String(r.started_at).slice(5, 16).replace('T', ' ')}`}</Text>
          </View>
          {open === r.id && r.status !== 'running' && (
            <Pressable hitSlop={8} onPress={async () => { await deleteRun(r.id); setOpen(null); load(); }} style={{ alignSelf: 'flex-end' }}>
              <Text style={{ fontSize: 12, color: c.danger }}>{tx('notebook.ui.workflowPanels.deleteRun', 'Delete this run')}</Text>
            </Pressable>
          )}
          {open === r.id && r.steps.map(s => (
            <View key={s.seq} style={[st.step, { borderColor: c.border }]}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: s.exit_code === 0 ? c.textPrimary : c.danger }}>{tx('notebook.ui.workflowPanels.seqNameTargetExitExit', '{{seq}}. {{name}} — {{target}} · exit {{exit_code}} · {{ms}} ms{{v5}}', { seq: s.seq, name: s.name, target: s.target, exit_code: s.exit_code, ms: s.ms, v5: s.attempts > 1 ? ` · ${s.attempts} tries` : '' })}</Text>
              {!!s.uses && <Text style={{ fontSize: 11.5, color: c.textSecondary }}>{tx('notebook.ui.workflowPanels.uses', 'Used: {{list}}', { list: usesLine(s.uses) })}</Text>}
              {!!(s.stdout || s.stderr) && <Text selectable style={[st.out, { color: c.textSecondary }]}>{`${s.stdout || ''}${s.stderr ? `\n${s.stderr}` : ''}`.trim().slice(-1200)}</Text>}
            </View>
          ))}
        </Pressable>
      ))}
    </View>
  );
}

export function WorkspacePanel({ artifact, theme }) {
  const c = theme.colors;
  const wsId = artifact.workspaceId;
  const runners = useSelector(s => (s.connections?.connections || []).filter(x => x.kind === 'runner'), shallowEqual);
  const [items, setItems] = useState(null);   // null: still reading (skeleton)
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState(null);
  const load = useCallback(() => history(wsId, { limit: 15 }).then(setItems).catch(() => {}), [wsId]);
  const [showHistory, setShowHistory] = useState(false);   // History: folded by default (read when opened)
  const [open, setOpen] = useState({});      // changeSet → 'loading' | { files, all }
  const [diffOf, setDiffOf] = useState(null);
  const toggleChange = useCallback((h) => {
    if (open[h.changeSet]) { setOpen(o => { const n = { ...o }; delete n[h.changeSet]; return n; }); return; }
    setOpen(o => ({ ...o, [h.changeSet]: 'loading' }));
    changeFiles(wsId, h.changeSet).then(files => setOpen(o => ({ ...o, [h.changeSet]: { files, all: false } }))).catch(() => {});
  }, [open, wsId]);
  useEffect(() => { if (showHistory) load(); }, [load, showHistory]);

  const doPush = async (r) => {
    setBusy(`push-${r.id}`); setNote(null);
    try {
      const token = r.hasKey ? await loadKey(r.id) : null;
      // Both ways: what was made on the machine comes back first (round 33 B6).
      const b = await syncBoth({ id: wsId, name: artifact.title }, r, { token, actor: 'you' });
      afterSync(wsId);
      if (showHistory) load();
      setNote(tx('notebook.ui.workflowPanels.synced', 'Synced with {{name}}: {{inN}} from the machine, {{outN}} sent{{conflicts}}.', {
        name: r.label, inN: b.pulled.length + b.binary.length, outN: b.pushed.upload.length,
        conflicts: b.conflicts.length ? tx('notebook.ui.workflowPanels.syncConflicts', ' · {{n}} changed on both (yours kept, theirs as .machine)', { n: b.conflicts.length }) : '',
      }));
    } catch (e) { setNote(tx('notebook.ui.workflowPanels.syncFailed', 'Sync failed: {{why}}', { why: e?.message || e })); } finally { setBusy(null); }
  };

  return (
    <View style={{ gap: 14 }}>
    <View style={[st.card, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {runners.map(r => <Btn small key={r.id} icon="refresh-cw" label={r.label} onPress={() => doPush(r)} busy={busy === `push-${r.id}`} c={c} />)}
        {/* A server's project: its history is the host's (round 161) — no checkpoint here that never reaches it. */}
        {!artifact.serverId && <Btn small icon="flag" label={tx('notebook.ui.workflowPanels.checkpoint', 'Checkpoint')} c={c} onPress={async () => { await checkpoint(wsId, new Date().toLocaleString()); load(); }} />}
      </View>
      {!runners.length && <Text style={{ fontSize: 12, color: c.textGhost }}>{tx('notebook.ui.workflowPanels.addACommandRunnerSettings', 'Add a Command runner (Settings → Providers) to push this workspace to a machine.')}</Text>}
      {!!note && <Text style={{ fontSize: 12.5, color: /fail/i.test(note) ? c.danger : c.accent }}>{note}</Text>}
      {/* Inspect: the folder tree; a file opens with its structure and content. */}
      <WorkspaceFiles workspaceId={wsId} theme={theme} />
      {!!artifact.serverId && <HostHistoryRow artifact={artifact} theme={theme} />}
      {!artifact.serverId && <FoldHeader label={tx('notebook.ui.workflowPanels.history', 'History')} open={showHistory} onToggle={() => setShowHistory(v => !v)} c={c} />}
      {showHistory && items === null && <Skeleton.Rows rows={3} rowH={26} inset={0} />}
      {showHistory && items?.length === 0 && <Text style={{ fontSize: 12.5, color: c.textGhost }}>{tx('notebook.ui.workflowPanels.noHistory', 'No changes yet.')}</Text>}
      {(showHistory ? items || [] : []).map(h => (
        <View key={h.changeSet}>
          <View style={st.hist}>
            <Pressable onPress={() => toggleChange(h)} disabled={!h.files.length} hitSlop={4} style={{ flexDirection: 'row', gap: 8, flex: 1, alignItems: 'flex-start' }}>
              <Feather name={h.checkpoint ? 'flag' : open[h.changeSet] ? 'chevron-down' : 'git-commit'} size={13} color={h.undone ? c.textGhost : c.textSecondary} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, color: h.undone ? c.textGhost : c.textPrimary, textDecorationLine: h.undone ? 'line-through' : 'none' }} numberOfLines={1}>{h.label || 'change'}</Text>
                {!!h.files.length && !open[h.changeSet] && <Text style={{ fontSize: 11.5, color: c.textGhost }} numberOfLines={1}>{tx('notebook.ui.workflowPanels.filesChanged', '{{n}} file(s) changed', { n: h.files.length })}</Text>}
              </View>
            </Pressable>
            {!h.checkpoint && !h.undone && (
              <Pressable hitSlop={8} onPress={async () => { const r = await undoChangeSet(wsId, h.changeSet); setNote(r.ok ? `Undone${r.refused.length ? ` (left alone: ${r.refused.join(', ')})` : ''}.` : `Not undone: ${r.reason || r.refused.join(', ')}`); load(); }}>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.accent }}>{tx('notebook.ui.workflowPanels.undo', 'Undo')}</Text>
              </Pressable>
            )}
          </View>
          {/* The change's files: a short list, more on request; a file opens its diff. */}
          {!!open[h.changeSet] && (
            <View style={{ paddingLeft: 22, paddingBottom: 6 }}>
              {open[h.changeSet] === 'loading' ? <Skeleton.Rows rows={2} rowH={26} inset={0} /> : (<>
                {open[h.changeSet].files.slice(0, open[h.changeSet].all ? undefined : 6).map(f => (
                  <Pressable key={f.path} onPress={() => setDiffOf(f)} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5 }, pressed && { opacity: 0.6 }]}>
                    <Text style={{ width: 12, fontSize: 12.5, fontWeight: '800', color: f.kind === 'create' ? '#3fb950' : f.kind === 'delete' ? '#f85149' : c.accent }}>{f.kind === 'create' ? '+' : f.kind === 'delete' ? '−' : '~'}</Text>
                    <Text style={{ flex: 1, fontSize: 12.5, color: c.textPrimary }} numberOfLines={1}>{f.path}</Text>
                  </Pressable>
                ))}
                {open[h.changeSet].files.length > 6 && !open[h.changeSet].all && (
                  <Pressable onPress={() => setOpen(o => ({ ...o, [h.changeSet]: { ...o[h.changeSet], all: true } }))} hitSlop={6}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.accent, paddingVertical: 4 }}>{tx('notebook.ui.workflowPanels.moreFiles', 'Show {{n}} more', { n: open[h.changeSet].files.length - 6 })}</Text>
                  </Pressable>
                )}
              </>)}
            </View>
          )}
        </View>
      ))}
      <FileSheet file={diffOf ? { path: diffOf.path, size: 0 } : null} diff={diffOf} workspaceId={wsId} onClose={() => setDiffOf(null)} theme={theme} />
    </View>
    {/* Its README.md, rendered BELOW the box, as a page (round 38 W1) — none: nothing. */}
    {/* The same side margins as a document's text on this screen (round 54: it sat at 4 px). */}
    <View style={{ paddingHorizontal: 16 }}><AppReadme workspaceId={wsId} theme={theme} tr={tx} tint={c.accent} plain /></View>
    </View>
  );
}

const MenuRow = ({ c, icon, label, note, onPress }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 }, pressed && { opacity: 0.7 }]}>
    <Feather name={icon} size={16} color={c.textSecondary} />
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 14, color: c.textPrimary }}>{label}</Text>
      {!!note && <Text style={{ fontSize: 11.5, color: c.textGhost }}>{note}</Text>}
    </View>
  </Pressable>
);

const st = StyleSheet.create({
  runsHead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30 },
  ask: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  chip: { paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { height: 42, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 14.5 },
  moreBtn: { width: 44, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  menu: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: 'hidden' },
  card: { marginHorizontal: 16, marginBottom: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  meta: { fontSize: 12.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1 },
  btnSmall: { height: 32, paddingHorizontal: 12, borderRadius: 16, gap: 5, borderWidth: StyleSheet.hairlineWidth, maxWidth: 180 },
  where: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, height: 20, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, maxWidth: 150 },
  label: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 4 },
  run: { gap: 6, paddingVertical: 4 },
  runHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { borderLeftWidth: 2, paddingLeft: 10, marginLeft: 6, gap: 2 },
  out: { fontSize: 11.5, fontFamily: 'monospace' },
  hist: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
});
