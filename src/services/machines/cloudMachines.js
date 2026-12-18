/**
 * CLOUD MACHINES (round 62) — "Add a machine" on Vexyline Cloud: an isolated
 * container of your own on the service, for plans that include one. Your
 * assistants answering on the service run commands there; "Use on this phone"
 * adds it to this phone's machines (Providers → Command runner), reached
 * THROUGH the service with the machine's own token (kept in the keychain).
 *
 * Everything is the service's word: whether machines are offered, the plan's
 * compute pool and which are running.
 *
 * Round 78: no count of machines. The plan gives ONE pool of processor, memory
 * and disk for machines AND hosted projects; each machine is as big as its
 * owner picks. Processor and memory count while it runs, disk while it exists.
 */
import { addressOf } from '../server/projects';
import { store } from '../../store';
import { connectionOf } from '../server/instances';
import { addConnection, updateConnection, removeConnection } from '../../store/slices/connectionsSlice';
import { saveKey, deleteKey } from '../llm/secrets';

const conn = (id) => { const c = connectionOf(id); if (!c) throw Object.assign(new Error('offline'), { code: 'offline' }); return c; };

/** → { enabled, hosted, plan, included, compute: { pool, used, left, min }, idleMinutes, machines: [...] } */
export const cloudMachines = (instanceId) => conn(instanceId).request('machine.cloud.list', {});
/** A new machine: `spec` is a name, or { name, cpuPct, memMb, diskMb }. */
export const createCloudMachine = (instanceId, spec) => conn(instanceId).request('machine.cloud.create', typeof spec === 'object' && spec ? spec : { name: spec || '' }).then(r => r.machine);
/** A stopped machine's processor and memory (its disk stays). */
export const resizeCloudMachine = (instanceId, id, size) => conn(instanceId).request('machine.cloud.resize', { id, ...size }).then(r => r.machine);
export const startCloudMachine = (instanceId, id) => conn(instanceId).request('machine.cloud.start', { id }).then(r => r.machine);
export const stopCloudMachine = (instanceId, id) => conn(instanceId).request('machine.cloud.stop', { id }).then(r => r.machine);

/** This phone's connection id for a cloud machine (one per machine, stable). Pure — tested. */
export const phoneConnectionId = (machineId) => `conn_cloud_${String(machineId).replace(/[^A-Za-z0-9_]/g, '')}`;

/** "1.5 GB" / "512 MB". Pure. */
export const gbText = (mb) => (mb >= 1024 ? `${+(mb / 1024).toFixed(mb % 1024 ? 1 : 0)} GB` : `${mb} MB`);

/** "1 CPU · 1 GB memory · 5 GB disk" (disk left out when there is none). Pure — tested. */
export function sizeText(size, t) {
  if (!size?.memMb) return '';
  const cpu = +(size.cpuPct / 100).toFixed(2);
  return [t('machines.cpu', '{{n}} CPU', { n: cpu }), t('machines.mem', '{{n}} memory', { n: gbText(size.memMb) }),
    size.diskMb ? t('machines.disk', '{{n}} disk', { n: gbText(size.diskMb) }) : null].filter(Boolean).join(' · ');
}

/** The steps a size moves by: a quarter of a core, 256 MB, 1 GB. */
export const STEP = { cpuPct: 25, memMb: 256, diskMb: 1024 };
export const MIN = { cpuPct: 25, memMb: 256, diskMb: 1024 };

/** One step up or down, kept between the minimum and `max`. Pure — tested. */
export function stepSize(size, key, dir, max) {
  const v = (size?.[key] || 0) + dir * STEP[key];
  const top = Math.max(MIN[key], max ?? Infinity);
  return { ...size, [key]: Math.min(top, Math.max(MIN[key], Math.round(v / STEP[key]) * STEP[key])) };
}

/** A new machine's starting size: one core, 1 GB, 5 GB — never more than the pool (disk: what is left). Pure — tested. */
export function newMachineSize(compute) {
  const pool = compute?.pool || {};
  const left = compute?.left || {};
  return {
    cpuPct: Math.max(MIN.cpuPct, Math.min(100, pool.cpuPct || 0)),
    memMb: Math.max(MIN.memMb, Math.min(1024, pool.memMb || 0)),
    diskMb: Math.max(MIN.diskMb, Math.min(5120, left.diskMb || 0)),
  };
}

/** What the sheet may do now. Pure — tested. */
export function machinesView(info) {
  const list = info?.machines || [];
  const included = !!info?.included;
  const left = info?.compute?.left || {};
  return {
    offered: !!info?.enabled,
    needsPlan: !!info?.enabled && !included,
    canAdd: !!info?.enabled && included && (left.diskMb || 0) >= MIN.diskMb,
    noDisk: !!info?.enabled && included && (left.diskMb || 0) < MIN.diskMb,
    list,
  };
}

/** Is it on this phone's machines already? */
export const onThisPhone = (machineId) => (store.getState().connections?.connections || []).some(c => c.id === phoneConnectionId(machineId));

/** Add it to this phone's machines: its address through the service + its token into the keychain. */
export async function addToThisPhone(instanceId, machine) {
  const r = await conn(instanceId).request('machine.cloud.connect', { id: machine.id });
  const id = phoneConnectionId(machine.id);
  await saveKey(id, r.token);
  const c = { id, kind: 'runner', label: r.name || machine.name, baseUrl: r.baseUrl, hasKey: true, cloudMachine: { instanceId, id: machine.id } };
  store.dispatch(onThisPhone(machine.id) ? updateConnection(c) : addConnection(c));
  return id;
}

/** Off this phone's machines (the machine itself stays). */
export async function removeFromThisPhone(machineId) {
  const id = phoneConnectionId(machineId);
  store.dispatch(removeConnection(id));
  await deleteKey(id);
}

/** Delete it on the service — its files go with it — and take it off this phone. */
export async function deleteCloudMachine(instanceId, id) {
  await conn(instanceId).request('machine.cloud.delete', { id });
  await removeFromThisPhone(id).catch(() => {});
}

/** What runs with a machine's account on its host: sites and projects, in one list. Pure — tested. */
export function runsHere(sites, projects) {
  return [
    ...((sites?.sites) || []).map(s => ({ id: `site:${s.id}`, kind: 'site', name: s.name || s.slug, url: s.url, entry: s.entry || null, state: 'online' })),
    ...((projects?.projects) || []).map(p => ({ id: `project:${p.id}`, kind: 'project', name: p.name, url: addressOf(p), entry: p.entry || null, server: p.server || null, state: p.state, projectId: p.id })),
  ];
}

