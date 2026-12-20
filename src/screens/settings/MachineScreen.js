/**
 * Round 95 — "the cloud machine page should list only this machine's info": a machine's page is that
 * machine, its card (round 96: no resources section — nothing extra is sold for now). Projects and websites
 * run BESIDE machines (not inside one) — they are listed on Machines and projects; the list of all of
 * them stays only on the page without a machine (an app's "Online — where it runs").
 *
 * A MACHINE'S PAGE (round 90, asked for: "every existing machine displayed as a separate element",
 * "which projects it runs … on the info page of the cloud machine"). A Cloud machine: its state and
 * actions (start / sleep, size, use on this phone, delete), and what runs on Vexyline Cloud with it
 * — websites put online and projects with containers, sharing the plan's compute. Each opens.
 *   navigate('SettingsMachine', { instanceId, machineId })
 */
import { onProjectsChanged } from '../../services/server/projects';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import Skeleton from '../../components/ui/Skeleton';
import { MachineCard } from '../../components/machines/CloudMachinesSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { cloudMachines, runsHere } from '../../services/machines/cloudMachines';
import * as Sites from '../../services/server/sites';
import * as Projects from '../../services/server/projects';
import { instantBack } from '../../features/navigation/instantBack';
import { openProject } from '../../components/projects/ProjectSheetHost';

import { openWeb } from '../../utils/safeLink';
export default function MachineScreen({ navigation, route }) {
  const c = useTheme().colors;
  const t = useT();
  const cloudId = useSelector(st => (st.instances?.list || []).find(h => h.mode === 'hosted')?.id || null);
  const machineId = route?.params?.machineId;
  const instanceId = route?.params?.instanceId || cloudId;   // opened by its address: Vexyline Cloud
  const connections = useSelector(st => st.connections?.connections) || [];
  const [info, setInfo] = useState(null);
  const [runs, setRuns] = useState(null);
  const [busy, setBusy] = useState(null);
  const [form, setForm] = useState(null);

  const load = useCallback(async () => {
    try { setInfo(await cloudMachines(instanceId)); } catch { setInfo(false); }
    if (machineId) return;   // one machine: only its own things
    const [s, p] = await Promise.all([Sites.list(instanceId).catch(() => null), Projects.list(instanceId).catch(() => null)]);
    setRuns(runsHere(s, p));
  }, [instanceId, machineId]);
  // Round 138: the project sheet (over this screen) deployed, stopped or deleted one.
  useEffect(() => onProjectsChanged(() => { load(); }), [load]);
  useEffect(() => { load(); }, [load]);

  const run = useCallback(async (key, fn, okText) => {
    if (busy) return false;
    setBusy(key);
    try { await fn(); if (okText) notify({ kind: 'ok', icon: 'check', text: okText }); return true; }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); return false; }
    finally { setBusy(null); load(); }
  }, [busy, load]);

  // Without a machine (round 90: an app that is online → "where it runs"): every Cloud machine.
  const all = !machineId;
  const m = info && !all ? (info.machines || []).find(x => x.id === machineId) : null;
  const list = info ? (all ? (info.machines || []) : (m ? [m] : [])) : [];
  // Deleted from here: back to the list.
  useEffect(() => { if (info && !all && !m) instantBack(navigation); }, [info, all, m, navigation]);

  const stateWord = (r) => (r.kind === 'site' ? t('machines.runs.site', 'Website') : `${t('machines.runs.project', 'Project with containers')} · ${Projects.stateWords({ state: r.state }, t)}`);
  return (
    <SettingsPage title={all ? t('site.cloud', 'Vexyline Cloud') : (m?.name || t('machines.title', 'Cloud machines'))} subtitle={t('machines.page.subtitle', 'On Vexyline Cloud')} icon="server">
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        {info === null && <Skeleton.Rows rows={1} rowH={120} />}
        {info === false && <Text style={{ color: c.textSecondary }}>{t('machines.offline', 'Vexyline Cloud is not reachable right now')}</Text>}
        {list.map(x => (
          <MachineCard key={x.id} m={x} c={c} t={t} instanceId={instanceId} busy={busy} run={run} form={form} setForm={setForm} compute={info?.compute} connections={connections}
            onOpen={all ? () => navigation.push?.(route?.name === 'CloudMachines' ? 'CloudMachines' : 'SettingsMachine', { instanceId, machineId: x.id }) : null} />
        ))}
        {all && info && list.length === 0 && <Text style={{ color: c.textSecondary }}>{t('machines.page.noMachines', 'No machines yet — Settings → Providers and machines → Add a machine.')}</Text>}
      </View>
      {all && <SectionHeader title={t('machines.runs.title', 'Runs on Vexyline Cloud')} hint={t('machines.runs.hint', 'Websites and projects you put online share your plan\'s processor, memory and disk with your machines.')} />}
      {all && <Card>
        {runs === null ? <Skeleton.Rows rows={2} rowH={44} inset={12} /> : null}
        {runs?.length === 0 && <Row icon="globe" label={t('machines.runs.none', 'Nothing online yet')} value={t('machines.runs.noneHint', 'An app or a project → ⋯ → Go online')} />}
        {(runs || []).map(r => (
          <Row key={r.id} icon={r.kind === 'site' ? 'globe' : 'box'} label={r.name} value={[stateWord(r), r.url].filter(Boolean).join(' · ')}
            onPress={() => {
              if (r.kind === 'project') { openProject({ instanceId, serverId: r.server, entryId: r.entry, projectId: r.id }); return; }
              if (r.url) openWeb(r.url);
            }} />
        ))}
      </Card>}
      <Footnote>{t('machines.page.note', 'A machine asleep keeps its files; it wakes when you or an assistant use it.')}</Footnote>
    </SettingsPage>
  );
}
