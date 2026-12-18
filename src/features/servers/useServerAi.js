/**
 * THE APP'S OWN AI SCREENS FOR A SERVER (round 41 P1–P3): Providers, the
 * provider editor, Routing and MCP servers are the SAME screens as Settings —
 * given `serverId`, they read and write the server's (on its host) instead of
 * this phone's. This is the one place that knows where the data comes from.
 *
 *   const sv = useServerAi(serverId)   // null outside a server
 *   sv.server, sv.manage               the server, may I change its AI
 *   sv.providers / sv.mcp / sv.routing loaded (null while loading)
 *   sv.reload()                        again (on focus, after a save)
 */
import { useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import { can } from '../../services/server/serverSync';
import { listProviders, listMcp, getRouting } from '../../services/server/serverAi';
import { serverText } from '../../services/server/protocol';

/**
 * What was last seen of each server's AI (round 43 S7): a page opens with it
 * at once (and refreshes behind it); before anything was seen, the Assistants
 * page has fetched it ahead, so even the first open knows HOW MANY rows to
 * draw as skeletons — they turn into the rows in place.
 */
const seen = new Map();   // serverId → { providers, mcp, routing }
const remember = (id, key, v) => { seen.set(id, { ...(seen.get(id) || {}), [key]: v }); return v; };
const MAX_SKELETONS = 6;

/** How many skeleton rows a list should show while it loads (1…6; `fallback` when unknown). */
export function skeletonRows(serverId, key, fallback = 2) {
  const v = seen.get(serverId)?.[key];
  return Array.isArray(v) ? Math.max(1, Math.min(MAX_SKELETONS, v.length)) : fallback;
}

/** Fetch ahead (the Assistants page does): the counts and the lists, quietly. */
export function prefetchServerAi(server) {
  if (!server?.id) return;
  listProviders(server).then(v => remember(server.id, 'providers', v)).catch(() => {});
  listMcp(server).then(v => remember(server.id, 'mcp', v)).catch(() => {});
  getRouting(server).then(v => remember(server.id, 'routing', v)).catch(() => {});
}

export function useServerAi(serverId, { providers: wantP = true, mcp: wantM = false, routing: wantR = false } = {}) {
  const server = useSelector(st => (serverId ? (st.contacts?.servers || []).find(x => x.id === serverId) || null : null));
  const manage = !!server && can(server, 'MANAGE_ASSISTANTS');
  const [providers, setProviders] = useState(() => seen.get(serverId)?.providers ?? null);
  const [mcp, setMcp] = useState(() => seen.get(serverId)?.mcp ?? null);
  const [routing, setRoutingState] = useState(() => seen.get(serverId)?.routing ?? null);
  const setRouting = useCallback((v) => setRoutingState(remember(serverId, 'routing', v)), [serverId]);
  const [error, setError] = useState(null);
  const reload = useCallback(() => {
    if (!server) return;
    setError(null);
    if (wantP) listProviders(server).then(v => setProviders(remember(server.id, 'providers', v))).catch((e) => { setProviders(p => p || []); setError(serverText(e)); });
    if (wantM) listMcp(server).then(v => setMcp(remember(server.id, 'mcp', v))).catch((e) => { setMcp(m => m || []); setError(serverText(e)); });
    if (wantR) getRouting(server).then(v => setRoutingState(remember(server.id, 'routing', v))).catch((e) => setError(serverText(e)));
  }, [server, wantP, wantM, wantR]);
  useFocusEffect(reload);   // on open, and back from an editor
  if (!serverId) return null;
  return { server, manage, providers, mcp, routing, setRouting, error, setError, reload };
}

export default useServerAi;
