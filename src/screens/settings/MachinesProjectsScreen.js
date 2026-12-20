/**
 * MACHINES AND PROJECTS (round 95, asked for: "a separate settings page Machines and projects in the
 * Intelligence section, on personal Settings and server Settings … make containers, projects and
 * machines non-confusing, like a complete ecosystem").
 *
 * One picture, three things:
 *   MACHINES  computers where assistants work and run commands — yours (the runner on a PC) and
 *             machines on Vexyline Cloud (a container of yours there: its own processor, memory,
 *             disk; asleep it keeps its files).
 *   PROJECTS  apps with containers put online from a workspace — from a server's Library or from
 *             your own Library. They run beside machines, on the host.
 *   WEBSITES  apps and pages put online as they are (no containers).
 * Round 96: machines first; no explanations, no pool and nothing to buy here; a website opens a sheet
 * (its artifact, its page, Take offline); a project opens its sheet (no Projects page).
 *
 * Personal: every machine of yours and every project you host, wherever its workspace is.
 * With `serverId`: only that server's machines (its runners) and the projects hosted from its Library.
 *   navigate('SettingsMachinesProjects') · navigate('ServerMachinesProjects', { serverId })
 */
import { onProjectsChanged } from '../../services/server/projects';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View, Pressable, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row } from '../../components/settings/SettingsPrimitives';
import Skeleton from '../../components/ui/Skeleton';
import AddMachineSheet from '../../components/machines/AddMachineSheet';
import BottomSheet from '../../components/ui/BottomSheet';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { refreshOnline } from '../../services/server/onlineState';
import { useNavigation } from '@react-navigation/native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { useServerAi } from '../../features/servers/useServerAi';
import { asConnection } from '../../services/server/serverAi';
import { connectionOf } from '../../services/server/instances';
import { cloudMachines, gbText } from '../../services/machines/cloudMachines';
import * as Projects from '../../services/server/projects';
import * as Sites from '../../services/server/sites';
import { hostedRows } from '../../services/machines/hostedRows';
import { openProject } from '../../components/projects/ProjectSheetHost';

import { openWeb } from '../../utils/safeLink';
const cloudState = (s, t) => ({ running: t('machines.state.running', 'Running'), stopped: t('machines.state.stopped', 'Asleep'), creating: t('machines.state.creating', 'Starting…'), failed: t('machines.state.failed', 'Did not start') }[s] || s);

export default function MachinesProjectsScreen({ navigation, route }) {
  const c = useTheme().colors;
  const t = useT();
  const serverId = route?.params?.serverId || null;
  const sv = useServerAi(serverId);
  const instances = useSelector(st => st.instances?.list || []);
  const servers = useSelector(st => st.contacts?.servers || []);
  const mine = useSelector(st => st.connections?.connections || []);
  const cloud = instances.find(h => h.mode === 'hosted') || null;
  const space = serverId ? servers.find(s => s.id === serverId) || null : null;
  const [machines, setMachines] = useState(null);   // Vexyline Cloud: { machines, compute }
  const [hosts, setHosts] = useState(null);
  const [adding, setAdding] = useState(false);
  const [site, setSite] = useState(null);       // a website's sheet (round 96)

  const serverName = useCallback((id) => servers.find(s => s.id === id)?.name || null, [servers]);
  const load = useCallback(async () => {
    if (!serverId && cloud?.id) cloudMachines(cloud.id).then(setMachines).catch(() => setMachines(false));
    const which = serverId ? instances.filter(i => i.id === space?.instanceId) : instances.filter(i => connectionOf(i.id));
    const got = await Promise.all(which.map(async (i) => {
      const [p, s] = await Promise.all([Projects.list(i.id).catch(() => null), serverId ? null : Sites.list(i.id).catch(() => null)]);
      return { instanceId: i.id, name: i.mode === 'hosted' ? t('site.cloud', 'Vexyline Cloud') : (i.displayName || i.name || null), projects: p?.projects || [], sites: s?.sites || [] };
    }));
    setHosts(got);
  }, [serverId, cloud?.id, instances, space?.instanceId, t]);
  // Round 138: the project sheet (over this screen) deployed, stopped or deleted one.
  useEffect(() => onProjectsChanged(() => { load(); }), [load]);
  useEffect(() => {
    load();
    const off = navigation.addListener?.('focus', load);
    return () => off?.();
  }, [load, navigation]);

  const runners = (sv ? (sv.providers || []).map(asConnection) : mine).filter(x => x.kind === 'runner' && !String(x.id).startsWith('conn_cloud_'));
  const rows = useMemo(() => hostedRows(hosts, serverName, serverId), [hosts, serverName, serverId]);
  const projects = rows.filter(r => r.kind === 'project');
  const sites = rows.filter(r => r.kind === 'site');
  const cores = (n) => t('machines.cores', '{{n}} cores', { n: +((n || 0) / 100).toFixed(2) });

  const showProject = (r) => openProject({ instanceId: r.instanceId, serverId: r.server, entryId: r.entry, projectId: r.id });
  const fromWords = (r) => (r.from === 'mine' ? t('mp.fromMine', 'From your Library') : r.from ? t('mp.fromServer', 'From {{server}}', { server: r.from }) : null);

  return (
    <SettingsPage title={t('mp.title', 'Machines and projects')}
      subtitle={serverId ? t('mp.serverSubtitle', 'What {{server}} runs', { server: space?.name || sv?.server?.name || '' }) : t('mp.subtitle', 'Where your assistants work and your apps run')} icon="layers">
      {/* Round 96: machines first, no explanations and nothing to buy here ("no Vexyline Cloud pool for now"). */}
      <SectionHeader title={t('mp.machines', 'Machines')} />
      <Card>
        {!serverId && machines === null && cloud ? <Skeleton.Rows rows={1} rowH={44} inset={12} /> : null}
        {runners.map(x => (
          <Row key={x.id} icon="monitor" iconColor={x.status?.ok ? c.accent : undefined} label={x.label || x.kind} value={t('mp.ownComputer', 'A computer with the runner')}
            onPress={sv && !sv.manage ? undefined : () => navigation.navigate('ConnectionEditor', serverId ? { serverId, serverProvider: (sv?.providers || []).find(p => p.id === x.id) || null } : { connectionId: x.id })} />
        ))}
        {!serverId && (machines?.machines || []).map(m => (
          <Row key={m.id} icon="cloud" iconColor={m.state === 'running' ? c.accent : undefined} label={m.name}
            value={[t('machines.page.subtitle', 'On Vexyline Cloud'), cloudState(m.state, t), `${cores(m.cpuPct)} · ${gbText(m.memMb)} · ${gbText(m.diskMb)}`].join(' · ')}
            onPress={() => navigation.navigate('SettingsMachine', { instanceId: cloud.id, machineId: m.id })} />
        ))}
        {!runners.length && !(machines?.machines || []).length && (machines !== null || serverId) && (
          <Row icon="monitor" label={t('mp.noMachines', 'No machines yet')} value={serverId ? t('mp.noMachinesServer', 'Add one: a computer with the runner') : t('mp.noMachinesHint', 'Add one on Vexyline Cloud, or a computer of yours')} />
        )}
        {(!sv || sv.manage) && (
          <Row icon="plus" iconColor={c.accent} label={t('settings.providers.addRunner', 'Add a machine')}
            value={serverId ? t('settings.providers.addRunnerHint', 'A PC running the command runner') : t('settings.providers.addMachineHint', 'On Vexyline Cloud, or a computer of yours')}
            onPress={() => (serverId ? navigation.navigate('ConnectionEditor', { serverId, startKind: 'runner' }) : setAdding(true))} />
        )}
      </Card>

      <SectionHeader title={t('mp.projects', 'Projects')} />
      <Card>
        {hosts === null ? <Skeleton.Rows rows={2} rowH={44} inset={12} /> : null}
        {hosts && !projects.length && <Row icon="box" label={t('mp.noProjects', 'No projects yet')} value={t('mp.noProjectsHint', 'A workspace with a docker-compose file → ⋯ → Go online → With containers')} />}
        {projects.map(r => (
          <Row key={r.key} icon="box" iconColor={r.state === 'running' ? c.accent : undefined} label={r.name}
            value={[Projects.stateWords({ state: r.state }, t), fromWords(r), !serverId && r.host].filter(Boolean).join(' · ')} onPress={() => showProject(r)} />
        ))}
      </Card>

      {!serverId && sites.length > 0 && (
        <>
          <SectionHeader title={t('mp.sites', 'Websites')} />
          <Card>
            {sites.map(r => <Row key={r.key} icon="globe" label={r.name} value={[r.url ? r.url.replace(/^https?:\/\//, '') : null, r.host].filter(Boolean).join(' · ')} onPress={() => setSite(r)} />)}
          </Card>
        </>
      )}
      {!serverId && <AddMachineSheet visible={adding} cloudId={cloud?.id || null} onClose={() => { setAdding(false); load(); }}
        onOwn={() => { setAdding(false); setTimeout(() => navigation.navigate('ConnectionEditor', { startKind: 'runner' }), 250); }}
        onPlans={() => setAdding(false)} />}
      {site && <SiteSheet site={site} onClose={() => setSite(null)} onGone={() => { setSite(null); load(); }} />}
    </SettingsPage>
  );
}

/**
 * A website's sheet (round 96, asked for): open its artifact (the one in your Library — never a copy),
 * open the page, take it offline.
 */
function SiteSheet({ site, onClose, onGone }) {
  const c = useTheme().colors;
  const t = useT();
  const navigation = useNavigation();
  const entry = useSelector(st => (site.entry ? (st.notebook?.artifacts || []).find(a => a.id === site.entry) : null) || null);
  const [busy, setBusy] = useState(false);
  const offline = () => ConfirmDialogService.show({
    title: t('site.offlineTitle', 'Take "{{name}}" offline?', { name: site.name }),
    message: t('site.offlineBody', 'Its address stops working for everyone. The artifact stays in your Library; you can put it online again.'),
    confirmLabel: t('site.takeOffline', 'Take offline'), destructive: true,
    onConfirm: async () => {
      setBusy(true);
      try { await Sites.takeOffline(site.instanceId, site.id); notify({ kind: 'ok', icon: 'globe', text: t('site.offlineDone', 'Taken offline') }); refreshOnline(site.instanceId).catch(() => {}); onGone(); }
      catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); }
      finally { setBusy(false); }
    },
  });
  const Action = ({ icon, label, hint, onPress, danger = false }) => (
    <Pressable onPress={onPress} disabled={!onPress || busy} style={({ pressed }) => [ss.action, { borderColor: c.border, opacity: onPress ? 1 : 0.45 }, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
      <View style={[ss.icon, { backgroundColor: danger ? 'transparent' : c.accentMuted || c.bgElevated }]}><Feather name={icon} size={17} color={danger ? c.danger : c.accent} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: danger ? c.danger : c.textPrimary }}>{label}</Text>
        {!!hint && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{hint}</Text>}
      </View>
    </Pressable>
  );
  return (
    <BottomSheet visible onClose={onClose} eager>
      <View style={ss.pad}>
        <Text style={[ss.title, { color: c.textPrimary }]} numberOfLines={2}>{site.name}</Text>
        {!!site.url && <Text style={{ fontSize: 13, color: c.accent }} numberOfLines={1}>{site.url.replace(/^https?:\/\//, '')}</Text>}
        <View style={{ gap: 8, marginTop: 12 }}>
          <Action icon="layout" label={t('site.openArtifact', 'Open the artifact')} hint={entry ? entry.title : t('site.noArtifact', 'Not in your Library on this device')}
            onPress={entry ? () => { onClose(); navigation.navigate('ArtifactView', { artifactId: entry.id }); } : null} />
          <Action icon="external-link" label={t('site.openPage', 'Open the page')} hint={site.url ? site.url.replace(/^https?:\/\//, '') : null}
            onPress={site.url ? () => openWeb(site.url) : null} />
          <Action icon="cloud-off" label={t('site.takeOffline', 'Take offline')} hint={t('site.takeOfflineHint', 'The address stops working; the artifact stays')} onPress={offline} danger />
        </View>
      </View>
    </BottomSheet>
  );
}

const ss = StyleSheet.create({
  pad: { padding: 18, paddingBottom: 34 },
  title: { fontSize: 20, fontWeight: '700' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
