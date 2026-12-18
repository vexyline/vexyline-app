/**
 * WHAT AGENTS DO IN A SERVER, LIVE (round 136). Claude (or any MCP agent) building inside a server
 * through a "build" token acts as its owner; every step reaches the server's members as
 * `agent.activity` ({ server, item }), and `agent.activity` { server } lists the latest. This keeps
 * them per server and tells the Library's live pill (components/agents/AgentLivePill.js).
 *
 * item: { at, agent, assistant, tool, kind: read | change | run, target, ok, summary }
 */
import { useEffect, useState } from 'react';
import { connectionOf, onServerEvent } from '../../services/server/instances';

const KEEP = 100;
/** An agent counts as "working now" this long after its last step. */
export const LIVE_MS = 90_000;

const byServer = new Map();      // server id → items (oldest first)
const listeners = new Set();
let listening = false;

function tell(server) { for (const l of [...listeners]) { try { l(server); } catch { /* a view's own problem */ } } }

/** New items into a server's list: no duplicates (the same step from the list and the event), in time order. Pure — tested. */
export function merge(list, add) {
  const seen = new Set(list.map(keyOf));
  const out = [...list];
  for (const it of add || []) { if (it && !seen.has(keyOf(it))) { seen.add(keyOf(it)); out.push(it); } }
  out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return out.slice(-KEEP);
}
const keyOf = (it) => `${it.at}|${it.tool}|${it.target}|${it.agent}`;

function listen() {
  if (listening) return;
  listening = true;
  onServerEvent((_inst, e) => {
    if (e?.t !== 'agent.activity' || !e.d?.server || !e.d.item) return;
    byServer.set(e.d.server, merge(byServer.get(e.d.server) || [], [e.d.item]));
    tell(e.d.server);
  });
}

/** For the tests and the event path: add steps as if they arrived. */
export function __receive(server, items) { byServer.set(server, merge(byServer.get(server) || [], items)); tell(server); }

/** Is an agent working there now (a step in the last 90 s)? Pure — tested. */
export function liveNow(items, now = Date.now()) {
  const last = (items || [])[items?.length - 1];
  return !!last && now - Date.parse(last.at) < LIVE_MS;
}

/** One step in words people know — "edited src/app.js", "moved src/ui → src/views". Pure — tested. */
export function describe(it, t) {
  const target = it?.target ? ` ${it.target}` : '';
  const o = { target };
  switch (it?.tool) {
    case 'server_overview': return t('agents.did.overview', 'looked around the server', o);
    case 'build_room': return t('agents.did.room', 'read its room', o);
    case 'workspace_list': return t('agents.did.projects', 'looked at the projects', o);
    case 'workspace_files': return t('agents.did.files', 'listed the files of a project', o);
    case 'workspace_read': return t('agents.did.read', 'read{{target}}', o);
    case 'workspace_search': return t('agents.did.search', 'searched for{{target}}', o);
    case 'workspace_edit': return t('agents.did.edit', 'edited{{target}}', o);
    case 'workspace_write': return t('agents.did.write', 'wrote{{target}}', o);
    case 'workspace_write_many': return t('agents.did.writeMany', 'wrote{{target}}', o);
    case 'workspace_delete': return t('agents.did.delete', 'deleted{{target}}', o);
    case 'workspace_move': return t('agents.did.move', 'moved{{target}}', o);
    case 'workspace_create': return t('agents.did.create', 'made the project{{target}}', o);
    case 'workflow_save': return t('agents.did.workflow', 'saved the workflow{{target}}', o);
    case 'library_list': return t('agents.did.list', 'looked through the Library', o);
    case 'library_folders': return t('agents.did.folders', 'looked at the folders', o);
    case 'library_read': return t('agents.did.libRead', 'read an entry', o);
    case 'library_save': return t('agents.did.libSave', 'saved{{target}}', o);
    case 'library_folder_create': return t('agents.did.folderNew', 'made the folder{{target}}', o);
    case 'library_folder_rename': return t('agents.did.folderRename', 'renamed the folder{{target}}', o);
    case 'library_folder_move': return t('agents.did.folderMove', 'moved the folder{{target}}', o);
    case 'library_move': return t('agents.did.libMove', 'filed{{target}}', o);
    case 'library_rename': return t('agents.did.libRename', 'renamed{{target}}', o);
    case 'hosting_list': return t('agents.did.hosted', 'looked at the hosted projects', o);
    case 'hosting_add': return t('agents.did.host', 'hosted{{target}}', o);
    case 'hosting_deploy': return t('agents.did.deploy', 'deployed{{target}}', o);
    case 'hosting_status': return t('agents.did.status', 'checked{{target}}', o);
    case 'hosting_logs': return t('agents.did.logs', 'read the logs of{{target}}', o);
    case 'hosting_stop': return t('agents.did.stop', 'stopped{{target}}', o);
    case 'machine_run': return t('agents.did.run', 'ran{{target}}', o);
    case 'machine_browse': return t('agents.did.browse', 'opened{{target}}', o);
    default: return t('agents.did.other', 'used {{tool}}{{target}}', { tool: it?.tool || '?', target });
  }
}

/** Load a server's latest steps (once per open) and follow it. → { items, live }. */
export function useAgentActivity(server) {
  const id = server?.id || null;
  const [items, setItems] = useState(() => (id ? byServer.get(id) || [] : []));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!id) return undefined;
    listen();
    setItems(byServer.get(id) || []);
    const on = (sv) => { if (sv === id) { setItems(byServer.get(id) || []); setNow(Date.now()); } };
    listeners.add(on);
    connectionOf(server.instanceId)?.request('agent.activity', { server: id })
      .then((r) => { byServer.set(id, merge(byServer.get(id) || [], r?.items || [])); tell(id); })
      .catch(() => {});
    // "Working now" fades by itself: look again every 15 s.
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => { listeners.delete(on); clearInterval(tick); };
  }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps
  return { items, live: liveNow(items, now) };
}
