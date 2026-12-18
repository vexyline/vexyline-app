/**
 * What each job uses — the app asks for ROLES (chat, translation, vision,
 * speech, web search…), never for a provider, so "Translation → my Ollama
 * box" changes translation everywhere. Semantic search (how documents and the
 * Notebook are indexed for semantic search) is here too: it is a job.
 *
 * Machines (command runners) are not models: they never appear as a choice.
 */
import { checkDeviceStep, statusAction } from '../../features/routing/check';
import React, { useMemo } from 'react';
import { Text } from 'react-native';
import { useTheme } from '../../theme';
import { useServerAi } from '../../features/servers/useServerAi';
import { setRouting as setServerRouting } from '../../services/server/serverAi';
import { serverText } from '../../services/server/protocol';
import { useSelector, useDispatch } from 'react-redux';
import { useT } from '../../i18n/useT';
import { t as tx } from '../../i18n';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle } from '../../components/settings/SettingsPrimitives';
import ServerRouteBoard from '../../components/routing/ServerRouteBoard';
import { setRoleChain } from '../../store/slices/connectionsSlice';
import { getPreset } from '../../services/llm/types';
import { stepIds } from '../../services/llm/registry';
import RouteBoard from '../../components/routing/RouteBoard';
import { jobsFor, deviceOptions, deviceChoice, maxSteps } from '../../features/routing/jobs';

const NONE = {};
import { getEmbedModel } from '../../constants/embedModels';


/**
 * A SERVER's routing (round 41 P2) — the same page, the same rows and
 * pickers: who answers (and who answers when that one fails before writing a
 * word), and the web engine its assistants search with. These are the
 * server's DEFAULTS: an assistant can have its own order (its Settings →
 * Model). Saved on the host at once.
 */
function ServerRolesScreen({ serverId }) {
  const t = useT();
  const theme = useTheme();
  const sv = useServerAi(serverId, { providers: true, routing: true });
  if (!sv?.server) return null;
  const providers = sv.providers || [];
  const routing = sv.routing || { chat: [], search: [], members: false };
  const commit = async (next) => {
    sv.setRouting(next);
    try { sv.setRouting(await setServerRouting(sv.server, next)); sv.setError(null); } catch (e) { sv.setError(serverText(e)); sv.reload(); }
  };
  const can = sv.manage && sv.routing !== null;
  // Round 133: the jobs the HOST does, each an order (RouteBoard, the same as on the device). Round 138:
  // chat too — fallbacks, and "pick the model by task" — the same as an assistant's own Routing.
  return (
    <SettingsPage title={t('settings.nav.routing', 'Routing')} subtitle={t('serverAi.routingSub2', 'What {{server}}\'s assistants use by default', { server: sv.server.name })} icon="git-branch">
      <SectionHeader title={t('settings.routing.tasks', 'Tasks')} hint={t('serverAi.routingTasksHint', 'The default for this server\'s assistants; each can have its own (its settings → Model)')} />
      {sv.routing === null ? <Text style={{ color: theme.colors.textGhost, paddingHorizontal: 20 }}>…</Text> : (
        <ServerRouteBoard jobs={jobsFor('server').map(j => j.id)} rules={routing} providers={providers} editable={can} t={t}
          onChange={(job, steps) => commit({ ...routing, [job]: steps })} />
      )}
      {(routing.chat || []).length > 1 ? (
        <Card>
          <Row icon="shuffle" label={t('serverAi.byTask', 'Pick the model by task')}
            value={t('serverAi.byTaskHint', 'Short or simple turns go to its lightest model, long writing and analysis to its strongest; a light model can hand a harder turn to a stronger one')}
            right={<Toggle value={routing.byTask === true} disabled={!can} onValueChange={v => commit({ ...routing, byTask: v })} />} />
        </Card>
      ) : null}
      <SectionHeader title={t('serverAi.members', 'Members')} />
      <Card>
        <Row icon="user" label={t('serverAi.membersOwn', 'Members may use their own provider')} value={t('serverAi.membersOwnHint', 'The default for new assistants; each assistant decides too')}
          right={<Toggle value={!!routing.members} disabled={!can} onValueChange={v => commit({ ...routing, members: v })} />} />
      </Card>
      {!!sv.error && <Text style={{ color: theme.colors.danger, fontSize: 12.5, paddingHorizontal: 20 }}>{sv.error}</Text>}
      <Footnote>{t('serverAi.routingNote5', 'Each job is an order: #1 does it, the next ones when it fails. Chat is what assistants with no models of their own here answer with; each assistant can have its own order (its settings → Model). Add providers and search engines in Providers.')}</Footnote>
    </SettingsPage>
  );
}

export default function RolesScreen({ navigation, route }) {
  if (route?.params?.serverId) return <ServerRolesScreen serverId={route.params.serverId} />;
  return <PhoneRolesScreen navigation={navigation} />;
}

function PhoneRolesScreen({ navigation }) {
  const t = useT();
  const dispatch = useDispatch();
  const connections = useSelector(s => s.connections.connections);
  const dispatchStatus = (id, r) => dispatch(statusAction(id, r));
  const roles = useSelector(s => s.connections.roles);
  const fallbacks = useSelector(s => s.connections.fallbacks) || NONE;
  const embedId = useSelector(s => s.ui.localEmbedModel) || null;
  // Things that can answer: never machines (command runners).
  const answering = useMemo(() => connections.filter(c => c.kind !== 'runner'), [connections]);
  const byId = useMemo(() => new Map(answering.map(c => [c.id, c])), [answering]);
  // Round 133: every job's ORDER — the first does it, the next when it fails (RouteBoard, as everywhere).
  const order = (job) => [...stepIds(roles[job]), ...stepIds(fallbacks[job])].filter((id, k, a) => byId.has(id) && a.indexOf(id) === k);
  const label = (c) => c.label || getPreset(c.kind)?.label || c.kind;

  return (
    <SettingsPage title={t('settings.nav.routing', 'Routing')} subtitle={t('settings.routing.subtitle2', 'Who does each job — in order: the next one when one fails; none chosen runs on this device')} icon="git-branch">
      <SectionHeader title={t('settings.routing.tasks', 'Tasks')} hint={t('settings.routing.defaultsHint', 'The default for every assistant on this device; each can have its own (its settings → Model → Routing)')} />
      <RouteBoard jobs={jobsFor('app').map(j => j.id)} t={t}
        order={order}
        inherit={null}
        nameOf={(job, id) => { const c = byId.get(id); return c ? { label: label(c), meta: deviceOptions(job, [c])[0]?.meta || '', warn: c.status?.ok === false } : { label: id }; }}
        options={(job) => deviceOptions(job, answering)}
        emptyText={(job) => deviceChoice(job, t)}
        max={(job) => maxSteps(job, 'app')}
        onChange={(job, ids) => dispatch(setRoleChain({ role: job, ids }))}
        check={(job, id) => checkDeviceStep(id, job).then((r) => { dispatchStatus(id, r); return r; })} />

      <SectionHeader title={t('settings.jobs.indexing', 'Search indexing')} hint={t('settings.jobs.indexingHint', 'How documents and the Library are found by meaning')} />
      <Card>
        <Row icon="search" label={t('settings.embed.row', 'Semantic search')}
          value={embedId ? (getEmbedModel(embedId)?.label || embedId) : tx('settings.embed.offShort', 'Off')}
          onPress={() => navigation.navigate('SettingsModelsKind', { kind: 'meaning' })} />
      </Card>
      <Footnote>
        {t('settings.jobs.footnote2', 'When every provider of a job fails, the on-device model does it where there is one, rather than failing the turn.')}
      </Footnote>

    </SettingsPage>
  );
}
