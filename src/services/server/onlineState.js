/**
 * WHAT IS ONLINE (round 91 — "it still says Go online for an app that is already online"). When a
 * host greets, its sites and projects are read once and each entry learns where it is online
 * (`online: { instanceId, url, kind: 'site' | 'project', id }`) — so its ⋯ says "Online — where it
 * runs" from the start, also for what went online before entries remembered it.
 */
import { store } from '../../store';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { connectionOf } from './instances';

/** Each entry's place online from a host's lists. Pure — tested. → Map(entryId → online) */
export function onlineOf(instanceId, sites, projects) {
  const out = new Map();
  for (const s of sites || []) if (s?.entry) out.set(s.entry, { instanceId, url: s.url || null, kind: 'site', id: s.id || null });
  for (const p of projects || []) {
    // Round 94: a stopped or failed project is not online ("it still showed Online — where it runs").
    if (!p?.entry || (p.state && !['running', 'deploying'].includes(p.state))) continue;
    const d0 = Array.isArray(p.domains) ? p.domains[0] : null;
    const url = p.url || (d0 ? `https://${d0.domain || d0}` : null);
    out.set(p.entry, { instanceId, url, kind: 'project', id: p.id, server: p.server || null });
  }
  return out;
}

const lastRead = new Map();
/** The same, at most every 15 s per host — when an entry's ⋯ opens (round 94). */
export function refreshOnlineSoon(instanceId) {
  if (!instanceId) return;
  const t = lastRead.get(instanceId) || 0;
  if (Date.now() - t < 15000) return;
  lastRead.set(instanceId, Date.now());
  refreshOnline(instanceId).catch(() => {});
}

const same = (a, b) => !!a && !!b && a.instanceId === b.instanceId && a.url === b.url && a.kind === b.kind && (a.id || null) === (b.id || null);

/** Read a host's sites and projects; mark entries online there, and no longer online there. */
export async function refreshOnline(instanceId) {
  const c = connectionOf(instanceId);
  if (!c) return 0;
  const [sites, projects] = await Promise.all([
    c.request('site.list', {}).then(r => r?.sites || []).catch(() => null),
    c.request('project.list', {}).then(r => r?.projects || []).catch(() => null),
  ]);
  if (sites == null && projects == null) return 0;
  const map = onlineOf(instanceId, sites || [], projects || []);
  let n = 0;
  for (const a of store.getState().notebook?.artifacts || []) {
    const want = map.get(a.id) || null;
    if (want && !same(a.online, want)) { store.dispatch(patchArtifact({ id: a.id, online: want })); n += 1; }
    // Online HERE before, not any more (taken offline elsewhere): forgotten. Elsewhere: left alone.
    else if (!want && a.online?.instanceId === instanceId && (sites != null || a.online.kind !== 'site') && (projects != null || a.online.kind !== 'project')) {
      store.dispatch(patchArtifact({ id: a.id, online: null })); n += 1;
    }
  }
  return n;
}
