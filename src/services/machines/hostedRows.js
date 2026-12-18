/** Machines and projects (round 95): what runs, from every host — pure, tested. */
import { addressOf, PERSONAL } from '../server/projects';

/**
 * Every host's projects and websites → rows, with where each workspace is. Pure — tested.
 * `hosts`: [{ instanceId, name, projects, sites }]; `serverName(id)`; `only`: a server id or null.
 */
export function hostedRows(hosts, serverName, only = null) {
  const out = [];
  for (const h of hosts || []) {
    for (const p of h.projects || []) {
      if (only && p.server !== only) continue;
      out.push({ key: `p:${h.instanceId}:${p.id}`, kind: 'project', instanceId: h.instanceId, id: p.id, name: p.name, state: p.state, url: addressOf(p),
        server: p.server || null, entry: p.entry || null, from: p.server === PERSONAL ? 'mine' : (serverName(p.server) || null), host: h.name || null });
    }
    if (only) continue;   // a server's page: its projects only (websites are each person's)
    for (const s of h.sites || []) {
      out.push({ key: `s:${h.instanceId}:${s.id}`, kind: 'site', instanceId: h.instanceId, id: s.id, name: s.name || s.slug, state: 'online', url: s.url || null, entry: s.entry || null, host: h.name || null });
    }
  }
  return out;
}
