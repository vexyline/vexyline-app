/**
 * AN ASSISTANT'S OWN ROUTING (round 132; round 133 — every job it does, each with fallbacks, drawn like
 * every other Routing: components/routing/RouteBoard).
 *
 * Its jobs: web search (its engines), seeing pictures, making pictures, translating its room, reading its
 * replies aloud, and its background work (notes, summaries). Each is the DEFAULT (Settings → Routing) or
 * an order of its own — #1 does it, the next when one fails. Answering is its models above.
 * Stored as `assistant.roles` = { job: [ids] } and `assistant.searchEngines`; services/llm/registry
 * (connectionsForRole) reads them first. Removed connections drop out.
 */
import { checkDeviceStep, statusAction } from '../../features/routing/check';
import React, { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { SectionHeader } from '../settings/SettingsPrimitives';
import RouteBoard from '../routing/RouteBoard';
import { jobsFor, deviceOptions, deviceChoice, maxSteps } from '../../features/routing/jobs';
import { stepIds } from '../../services/llm/registry';
import { getPreset } from '../../services/llm/types';

export const ROUTED_JOBS = jobsFor('assistant').map(j => j.id).filter(j => j !== 'search');

/** The roles to save: each job's order of connections that still exist (pure — tested). */
export function cleanRoles(roles, connections = []) {
  const out = {};
  for (const job of ROUTED_JOBS) {
    const ids = stepIds(roles?.[job]).filter(id => connections.some(c => c.id === id));
    if (ids.length) out[job] = ids;
  }
  return out;
}

const nameOf = (c) => c?.label || getPreset(c?.kind)?.label || c?.kind || '?';
const EMPTY = [];

export default function AssistantRouting({ value, onChange, searchEngines = EMPTY, onSearchEngines, disabled, t }) {
  const connections = useSelector(s => s.connections.connections) || EMPTY;
  const dispatch = useDispatch();
  const dispatchStatus = (id, r) => dispatch(statusAction(id, r));
  const appRoles = useSelector(s => s.connections.roles) || {};
  const appFallbacks = useSelector(s => s.connections.fallbacks) || {};
  const byId = useMemo(() => new Map(connections.map(c => [c.id, c])), [connections]);
  const jobs = useMemo(() => jobsFor('assistant').map(j => j.id), []);
  const appOrder = useCallback((job) => [...stepIds(appRoles[job]), ...stepIds(appFallbacks[job])].filter(id => byId.has(id)), [appRoles, appFallbacks, byId]);
  const order = (job) => (job === 'search' ? searchEngines : stepIds(value?.[job])).filter(id => byId.has(id));
  const set = (job, ids) => {
    if (job === 'search') { onSearchEngines?.(ids); return; }
    const next = { ...(value || {}) };
    if (ids.length) next[job] = ids; else delete next[job];
    onChange(next);
  };
  return (
    <View>
      <SectionHeader title={t('assistant.routing.title', 'Routing')}
        hint={t('assistant.routing.hint2', 'Who does each job for this assistant. "Default" follows Settings → Routing; its own order is tried from the top — the next one when one fails.')} />
      <RouteBoard jobs={jobs} t={t} editable={!disabled}
        order={order}
        inherit={(job) => ({ names: appOrder(job).map(id => nameOf(byId.get(id))) })}
        nameOf={(job, id) => { const c = byId.get(id); return c ? { label: nameOf(c), meta: deviceOptions(job, [c])[0]?.meta || '', warn: c.status?.ok === false } : { label: id }; }}
        options={(job) => deviceOptions(job, connections)}
        emptyText={(job) => deviceChoice(job, t)}
        max={(job) => maxSteps(job, 'app')}
        onChange={set}
        check={(job, id) => checkDeviceStep(id, job).then((r) => { dispatchStatus(id, r); return r; })} />
    </View>
  );
}
