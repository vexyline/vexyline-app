/**
 * A PROJECT, OPENED ANYWHERE (round 96 — "Projects on the web should disappear completely … let it
 * just open right away the bottom sheet with all info"). One sheet over whatever screen asked:
 *
 *   openProject({ instanceId, serverId?, entryId?, entryTitle?, projectId? })
 *     a project (by id, or the entry's project) → its sheet;
 *     an entry with no project yet → "Host it" in the same sheet.
 *
 * Mounted once inside the navigator (AppStack), next to the other global hosts.
 */
import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useDispatch } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { addArtifact } from '../../store/slices/notebookSlice';
import * as P from '../../services/server/projects';
import { serverText } from '../../services/server/protocol';
import { refreshOnline } from '../../services/server/onlineState';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { ProjectSheet } from './ProjectSheet';

import { openWeb } from '../../utils/safeLink';
let want = null;
const subs = new Set();
const emit = () => subs.forEach(f => { try { f(); } catch { /* */ } });
export function openProject(params) { want = params && params.instanceId ? { ...params, at: Date.now() } : null; emit(); }
export function closeProject() { want = null; emit(); }
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
const snap = () => want;

export default function ProjectSheetHost() {
  const ask = useSyncExternalStore(subscribe, snap);
  return ask ? <Opened key={ask.at} ask={ask} /> : null;
}

function Opened({ ask }) {
  const { instanceId, serverId = null, entryId = null, entryTitle = null } = ask;
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const c = useTheme().colors;
  const t = useT();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [id, setId] = useState(ask.projectId || null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    // Round 138: in a server, its projects — a member sees one another member hosts (not "Host it" again).
    try { const d = await P.list(instanceId, serverId).catch(() => P.list(instanceId)); setData(d); setError(null); return d; }
    catch (e) { setError(serverText(e)); return null; }
  }, [instanceId, serverId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!data?.projects?.some(p => p.state === 'deploying')) return undefined;
    const iv = setInterval(load, 4000);
    return () => clearInterval(iv);
  }, [data, load]);

  const projects = data?.projects || [];
  const p = (id && projects.find(x => x.id === id)) || (entryId && projects.find(x => x.entry === entryId)) || null;

  const run = async (key, fn, ok) => {
    setBusy(key);
    try { const r = await fn(); if (ok) notify({ kind: 'ok', icon: 'check', text: ok }); await load(); refreshOnline(instanceId).catch(() => {}); P.projectsChanged(instanceId); return r; }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); return null; }
    finally { setBusy(null); }
  };

  // Still loading, an error, projects off, or "Host it" for an entry with none yet: a small sheet.
  if (!p) {
    const hostIt = () => run('create', async () => {
      const made = await P.create(instanceId, { server: serverId, entry: entryId, name: entryTitle || undefined });
      setId(made.id);
      return made;
    }, t('projects.created', 'Project made — add its variables, then Deploy'));
    return (
      <BottomSheet visible onClose={closeProject} eager>
        <View style={st.pad}>
          <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{entryTitle || t('projects.one', 'Project')}</Text>
          {!data && !error ? <ActivityIndicator color={c.accent} style={{ marginVertical: 18 }} /> : null}
          {error ? <Text style={[st.note, { color: c.danger }]}>{error}</Text> : null}
          {data && !data.enabled ? <Text style={[st.note, { color: c.textSecondary }]}>{t('projects.off', 'This host does not run projects. Its owner turns them on with VEXYLINE_PROJECTS=docker (see "Apps and hosting" in Help).')}</Text> : null}
          {data?.enabled && entryId ? (
            <>
              <Text style={[st.note, { color: c.textSecondary }]}>
                {t('projects.hostThisHint', 'Runs its docker-compose.yml (or Dockerfile) on {{host}}', { host: data.appsDomain || t('projects.thisHost', 'this host') })}
              </Text>
              <Pressable onPress={busy ? undefined : hostIt} style={[st.cta, { backgroundColor: c.accent }]} accessibilityRole="button">
                {busy === 'create' ? <ActivityIndicator color={c.bgBase} /> : <Feather name="upload-cloud" size={17} color={c.bgBase} />}
                <Text style={{ color: c.bgBase, fontWeight: '700', fontSize: 15 }}>{t('projects.hostThis', 'Host "{{name}}"', { name: entryTitle || t('projects.thisProject', 'this project') })}</Text>
              </Pressable>
            </>
          ) : null}
          {data?.enabled && !entryId ? <Text style={[st.note, { color: c.textSecondary }]}>{t('projects.gone', 'This project is no longer on the host.')}</Text> : null}
        </View>
      </BottomSheet>
    );
  }

  if (p.mine === false) {
    // Another member's: what it is and where — it runs on their machines, only they change it.
    return (
      <BottomSheet visible onClose={closeProject} eager>
        <View style={st.pad}>
          <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{p.name}</Text>
          <Text style={[st.note, { color: c.textSecondary }]}>
            {t('projects.byOther', '{{name}} hosts it — on their machines and plan; only they deploy, stop or delete it.', { name: p.owner?.name || t('projects.aMember', 'Another member') })}
          </Text>
          <Text style={[st.note, { color: p.state === 'running' ? c.accent : c.textGhost }]}>
            {p.state === 'running' ? t('projects.state.running', 'Running') : p.state === 'deploying' ? t('projects.state.deploying', 'Starting…') : t('projects.state.stopped', 'Stopped')}
          </Text>
          {p.state === 'running' && p.url ? (
            <Pressable onPress={() => openWeb(p.url)} style={[st.cta, { backgroundColor: c.accent }]} accessibilityRole="link">
              <Feather name="external-link" size={17} color={c.bgBase} />
              <Text style={{ color: c.bgBase, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>{p.url.replace(/^https?:\/\//, '')}</Text>
            </Pressable>
          ) : null}
        </View>
      </BottomSheet>
    );
  }

  return (
    <ProjectSheet p={p} c={c} t={t} busy={busy} instanceId={instanceId} appsDomain={data?.appsDomain} compute={data?.compute} onClose={closeProject}
      onNewMachine={() => navigation.navigate('CloudMachines', { instanceId })}
      onDeploy={() => run(`deploy:${p.id}`, () => P.deploy(instanceId, p.id), t('projects.deploying', 'Starting — this takes a minute the first time'))}
      onStop={() => run(`stop:${p.id}`, () => P.stop(instanceId, p.id), t('projects.stoppedNote', 'Stopped'))}
      onCancel={() => run(`cancel:${p.id}`, () => P.cancelDeploy(instanceId, p.id), t('projects.cancelled', 'Deploy cancelled — Deploy again when you\'re ready'))}
      onDelete={() => ConfirmDialogService.show({
        title: t('projects.deleteTitle', 'Delete "{{name}}"?', { name: p.name }),
        message: t('projects.deleteBody2', 'Its containers, its data (its volumes) and its variables are removed from the host — download its data first to keep it. The workspace in the Library stays.'),
        confirmLabel: t('common.delete', 'Delete'), destructive: true,
        onConfirm: () => run(`delete:${p.id}`, async () => { await P.remove(instanceId, p.id); closeProject(); }, t('projects.deleted', 'Deleted')),
      })}
      onOpenInApp={() => {
        const app = P.asWebApp(p);
        if (!app) return;
        dispatch(addArtifact(app));
        notify({ kind: 'ok', icon: 'grid', text: t('projects.inLibrary', 'Added to your Library as an app') });
        closeProject();
        navigation.navigate('ArtifactView', { artifactId: app.id });
      }}
      reload={load} run={run}
    />
  );
}

const st = StyleSheet.create({
  pad: { padding: 18, paddingBottom: 36, gap: 12 },
  title: { fontSize: 20, fontWeight: '700' },
  note: { fontSize: 13.5, lineHeight: 19 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14 },
});
