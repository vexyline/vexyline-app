/**
 * THE AUTONOMY OVERVIEW (round 121 — phase 6 of the autonomy plan): every goal on every host — what
 * runs, what waits, what it used today — and Pause all. The goals stay where they are (each room's
 * Goals); this is the one place to see them together.
 */
import { connectionOf, statusOf, onStatusChange } from '../../services/server/instances';
import { listDeviceGoals, saveDeviceGoal } from '../../services/goals/deviceGoals';
import { tzOffsetMin } from './goals';

/**
 * A goal kept on this device, in the shape of a host's (round 122 — the overview showed none of
 * them: "after all those manipulations the autonomy page doesn't even show any running goals").
 * Pure — tested.
 */
export function fromDevice(g, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  return {
    id: g.id, title: g.title, instruction: g.instruction, schedule: g.schedule, state: g.state, action: g.action === 'notify' || g.action === 'alarm' ? g.action : 'think', text: g.text || null, rails: g.rails || null,
    assistant: g.assistantId, localRoomId: g.roomId, device: true, runsPerDay: g.runsPerDay || 6,
    nextRunAt: g.nextRunAt ? new Date(g.nextRunAt).toISOString() : null, lastRunAt: g.lastRunAt || null,
    today: { runs: (g.runs || []).filter(r => String(r.at).slice(0, 10) === day && r.outcome !== 'skipped').length, tokens: 0 },
  };
}

/**
 * Every goal of yours: on every host, and on this device: [{ ...goal, instanceId | device }].
 * `server` (round 122 — a server's autonomy): that server's goals only, from its host (all of them
 * for who manages it).
 */
// Round 173 — "The autonomy page always shows loading spinner... Not cached?": what was seen last, shown at
// once while it is asked again; a host that is not connected is not waited for, and one that is gets
// LIST_WAIT at most (a request waited 15 s for an answer that would not come).
const LIST_WAIT = 6000;
const last = new Map();   // 'all' | a server's id → goals
/** The goals shown last time (null: never loaded here). */
export const cachedGoals = (key) => last.get(key) || null;
const online = (id) => statusOf(id)?.status === 'online';
/**
 * Round 173, after the desktop build — "skeletons on autonomy still not present": a host still CONNECTING
 * (the app just started) was skipped like an offline one, and with nothing seen before the page went
 * straight to "No goals yet". Now one connecting (or about to) is waited for, LIST_WAIT at most, the
 * skeletons showing meanwhile; offline, stopped or signed out: not waited for.
 */
const GONE = new Set(['offline', 'stopped', 'signedOut']);
export function reachable(id, ms = LIST_WAIT, { status = statusOf, onChange = onStatusChange } = {}) {
  const now = () => status(id)?.status;
  if (now() === 'online') return Promise.resolve(true);
  if (GONE.has(now())) return Promise.resolve(false);
  return new Promise((done) => {
    let off = null;
    let over = false;
    const end = (v) => { if (over) return; over = true; clearTimeout(timer); off?.(); done(v); };
    const timer = setTimeout(() => end(now() === 'online'), ms);
    off = onChange(() => {
      if (now() === 'online') end(true);
      else if (GONE.has(now())) end(false);
    });
  });
}

export async function allGoals(store, { server = null } = {}) {
  if (server) {
    const r = await reachable(server.instanceId)
      ? await connectionOf(server.instanceId)?.request('goal.list', { server: server.id }, { timeoutMs: LIST_WAIT }).catch(() => null)
      : null;
    // Not reached: what was known stays (an empty list would say "no goals").
    if (!r && last.has(server.id)) return last.get(server.id);
    const goals = (r?.goals || []).map(g => ({ ...g, instanceId: server.instanceId }));
    last.set(server.id, goals);
    return goals;
  }
  const hosts = (store?.getState().instances?.list || []).map(h => h.id);
  const before = last.get('all') || [];
  const out = [];
  await Promise.all(hosts.map(async (id) => {
    try {
      if (!(await reachable(id))) throw new Error('offline');
      const r = await connectionOf(id)?.request('goal.list', {}, { timeoutMs: LIST_WAIT });
      for (const g of r?.goals || []) out.push({ ...g, instanceId: id });
    } catch {
      // An older host, or offline: its goals as last seen.
      for (const g of before) if (g.instanceId === id) out.push(g);
    }
  }));
  try { for (const g of await listDeviceGoals()) out.push(fromDevice(g)); } catch { /* none */ }
  last.set('all', out);
  return out;
}

const ORDER = { active: 0, paused: 1, stopped: 2, done: 3 };

/** Totals and the order to show them in. Pure — tested. */
export function summarize(goals) {
  const list = [...(goals || [])].sort((a, b) => (ORDER[a.state] ?? 9) - (ORDER[b.state] ?? 9)
    || String(a.nextRunAt || '9').localeCompare(String(b.nextRunAt || '9')));
  const active = list.filter(g => g.state === 'active');
  return {
    list,
    active: active.length,
    missions: active.filter(g => g.mission).length,
    watches: active.filter(g => g.watch).length,
    checksToday: list.reduce((n, g) => n + (g.today?.runs || 0), 0),
    tokensToday: list.reduce((n, g) => n + (g.today?.tokens || 0), 0),
    stopped: list.filter(g => g.state === 'stopped').length,
    next: active.map(g => g.nextRunAt).filter(Boolean).sort()[0] || null,
  };
}

/** Pause (or resume) one goal where it lives — this device, or its host (round 122: `goal.state`,
 *  which also pauses one of a server you manage; an older host gets the whole goal again). */
export async function setGoalState(g, state) {
  if (g.device) return saveDeviceGoal({ id: g.id, state });
  const c = connectionOf(g.instanceId);
  try { return await c?.request('goal.state', { id: g.id, state }); } catch (e) {
    if (e?.key !== 'server.error.unknownRequest') throw e;   // an older host
  }
  return c?.request('goal.save', { id: g.id, assistant: g.assistant, room: g.room, instruction: g.instruction, schedule: g.schedule, tzOffsetMin: g.tzOffsetMin ?? tzOffsetMin(), state });
}

// ── round 122: the Autonomy page as the home of goals (asked: "the goals should be displayed on the
// autonomy page, with pagination, something to create a new goal, a friendly UX; a goal opens in a
// bottom sheet") ──────────────────────────────────────────────────────────────────────────────

/** What kind of goal, for its icon and label. Pure — tested. */
export function kindOf(g) {
  if (g.action === 'notify') return 'reminder';
  if (g.action === 'alarm') return 'alarm';
  if (g.action === 'call') return 'call';
  if (g.mission) return 'mission';
  if (g.watch?.url) return 'watch';
  return 'goal';
}
export const KIND_ICON = { reminder: 'bell', alarm: 'phone-call', call: 'send', mission: 'flag', watch: 'eye', goal: 'target' };

/** The filter chips: all | active | paused | done (done and stopped together). Pure — tested. */
export function filterGoals(list, f = 'all') {
  if (f === 'active') return list.filter(g => g.state === 'active');
  if (f === 'paused') return list.filter(g => g.state === 'paused');
  if (f === 'done') return list.filter(g => g.state === 'done' || g.state === 'stopped');
  return list;
}
export function counts(list) {
  return { all: list.length, active: filterGoals(list, 'active').length, paused: filterGoals(list, 'paused').length, done: filterGoals(list, 'done').length };
}

/** Rooms a new goal can live in — any with an assistant, the latest first. Pure — tested. */
export function roomsForGoals(rooms, serverId = null) {
  return (rooms || []).filter(r => ((r.assistantIds || []).length > 0 || !!r.assistantId) && !r.archived && (serverId ? r.serverId === serverId : true))
    .sort((a, b) => String(b.updatedAt || b.lastMessageAt || '').localeCompare(String(a.updatedAt || a.lastMessageAt || '')));
}

const hostFor = (g) => ({ c: connectionOf(g.instanceId), roomId: g.room });

/** "Check now" wherever it lives. → { started, reason? } */
export async function runGoalAnywhere(g) {
  if (g.device) { const D = await import('../../services/goals/deviceGoals'); await D.runNow(g.id); return { started: true }; }
  return hostFor(g).c?.request('goal.run', { id: g.id });
}
/** Remove it wherever it lives. */
export async function deleteGoalAnywhere(g) {
  if (g.device) { const D = await import('../../services/goals/deviceGoals'); return D.deleteDeviceGoal(g.id); }
  return hostFor(g).c?.request('goal.delete', { id: g.id });
}
/** Its last checks: [{ at, outcome, summary, tokens }]. */
export async function runsOf(g) {
  if (g.device) {
    const D = await import('../../services/goals/deviceGoals');
    const d = (await D.listDeviceGoals()).find(x => x.id === g.id);
    return (d?.runs || []).slice(-12).reverse().map(r => ({ at: r.at, outcome: r.outcome, summary: r.summary || r.note || '', tokens: r.tokens || 0 }));
  }
  const r = await hostFor(g).c?.request('goal.runs', { id: g.id, limit: 12 }).catch(() => null);
  return (r?.runs || []).map(x => ({ at: x.at || x.createdAt, outcome: x.outcome, summary: x.summary || '', tokens: x.tokens || 0 }));
}
