/**
 * APPROVALS (round 121 — phase 3 of the autonomy plan). What your assistants asked to do — a command,
 * a post in another room, a decision — waits on your hosts (server approvals.rs) until you answer
 * from any device: here, on the Approvals screen, or with Approve / Reject on the notification. The
 * host then carries it out and tells the room.
 *
 * This module: the list from every host, the pending count (for the rooms list and Settings), and the
 * answer. Live: the hosts' `approval.changed` events (hostNotify) call `refreshApprovals`.
 */
import { connectionOf } from '../../services/server/instances';

let storeRef = null;
let state = { items: [], pending: 0, loading: false, at: 0 };
const listeners = new Set();
const emit = () => { for (const f of listeners) { try { f(state); } catch { /* a listener */ } } };

export const configureApprovals = (store) => { storeRef = store; };
export const approvalsState = () => state;
export function onApprovals(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const hosts = () => (storeRef?.getState().instances?.list || []).map(h => h.id);

/** Pending first (oldest asked first), then the decided ones, newest first. Pure — tested. */
export function sortApprovals(list) {
  const p = list.filter(a => a.state === 'pending').sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const d = list.filter(a => a.state !== 'pending').sort((a, b) => String(b.decidedAt || b.createdAt).localeCompare(String(a.decidedAt || a.createdAt)));
  return [...p, ...d];
}

/** This device's room for a host room (to name it and open it). Pure — tested. */
export function localRoomOf(rooms, instanceId, hostRoomId) {
  return (rooms || []).find(r => r?.sync?.instanceId === instanceId && r.sync.roomId === hostRoomId) || null;
}

/**
 * Only what was asked in one server's rooms (round 122 — the server's autonomy page). null: all.
 * Pure — tested.
 */
export function inServer(items, rooms, serverId) {
  if (!serverId) return items || [];
  return (items || []).filter(a => localRoomOf(rooms, a.instanceId, a.room)?.serverId === serverId);
}

let inflight = null;
/** Ask every host again. */
export function refreshApprovals() {
  if (inflight) return inflight;
  state = { ...state, loading: true };
  emit();
  inflight = (async () => {
    const all = [];
    await Promise.all(hosts().map(async (id) => {
      try {
        const r = await connectionOf(id)?.request('approval.list', {});
        for (const a of r?.approvals || []) all.push({ ...a, instanceId: id });
      } catch { /* an older host, or offline */ }
    }));
    const items = sortApprovals(all);
    state = { items, pending: items.filter(a => a.state === 'pending').length, loading: false, at: Date.now() };
    emit();
    return state;
  })().finally(() => { inflight = null; });
  return inflight;
}

/** Answer one. On which host: the one given, else every host is asked (a tap on a notification). */
export async function decideApproval({ id, approve, instanceId = null }) {
  const order = instanceId ? [instanceId, ...hosts().filter(h => h !== instanceId)] : hosts();
  let last = null;
  for (const h of order) {
    try {
      const r = await connectionOf(h)?.request('approval.decide', { id, approve: !!approve });
      if (r?.approval) { refreshApprovals(); return r.approval; }
    } catch (e) {
      last = e;
      if (e?.key && e.key !== 'server.approval.unknown') break;   // that host has it: its answer stands
    }
  }
  refreshApprovals();
  throw last || new Error('not found');
}
