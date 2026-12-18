/**
 * GOALS ON THIS DEVICE (round 121 — phase 8 of the autonomy plan). For rooms the host cannot help in:
 * an ENCRYPTED room (the host cannot read it), a room on no host, or no connection at all. The goal
 * lives in a file on this device (never synced, never on a host) and its checks run here, with the
 * assistant's own (on-device in an encrypted room) model:
 *
 *   · while Vexyline is open — the desktop app, often open all day, makes a good always-on agent;
 *   · a check missed while it was closed runs when it opens again (once, not once per missed slot).
 *
 * A check is an ordinary turn of the assistant in the room, shown as "⏱ <goal>"; when it finds
 * nothing to do (it answers "—"), both lines go away. Reminders need no goal here: they are phone
 * notifications (services/notify/reminders.js) that arrive even with the app closed.
 *
 *   nextLocal(schedule, from)   pure — tested
 *   briefOf(goal)               pure — tested
 */
import { railsBrief, railsEmpty, holdRails, releaseRails } from '../../features/goals/rails';
import { sourcesNow } from '../../features/goals/sources';
import { AppState } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { readSchedule, validSchedule } from '../../features/goals/goals';
import { isDesktop, invoke, listen } from '../../platform/desktop';

const FILE = 'device-goals.json';
const TICK_MS = 60 * 1000;
const MAX_RUNS_KEPT = 20;
export const QUIET = '—';

let storeRef = null;
let goals = null;            // [{ id, roomId, assistantId, title, instruction, schedule, action?: 'notify' | 'alarm', text?, notified?, rails?, sourcesLast?, runsPerDay, state, nextRunAt, lastRunAt, runs: [] }]
const running = new Set();
const listeners = new Set();
const emit = () => { for (const f of listeners) { try { f(); } catch { /* listener */ } } };

const file = () => new File(Paths.document, FILE);
async function load() {
  if (goals) return goals;
  try { const f = file(); goals = f.exists ? JSON.parse(await f.text()) : []; } catch { goals = []; }
  if (!Array.isArray(goals)) goals = [];
  return goals;
}
async function save() {
  try { const f = file(); if (!f.exists) f.create(); f.write(JSON.stringify(goals)); } catch { /* full disk: kept in memory */ }
  arm();
  emit();
}

/** When a schedule fires next, from a moment (ms), in this device's local time. → ms | null. Pure — tested. */
export function nextLocal(schedule, from) {
  const x = readSchedule(schedule);
  if (x.kind === 'event') return null;
  if (x.kind === 'every') return from + Math.max(15, x.minutes) * 60000;
  if (x.kind === 'once') { const t = new Date(x.at).getTime(); return Number.isFinite(t) && t > from ? t : null; }
  const [h, m] = String(x.time || '09:00').split(':').map(Number);
  const days = x.kind === 'weekly' ? x.days.map(d => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(d)) : [0, 1, 2, 3, 4, 5, 6];
  for (let add = 0; add < 8; add += 1) {
    const d = new Date(from);
    d.setDate(d.getDate() + add);
    d.setHours(h, m, 0, 0);
    if (days.includes(d.getDay()) && d.getTime() > from) return d.getTime();
  }
  return null;
}

/** What the assistant is told at a check (round 123: + its rules and what its sources brought). Pure — tested. */
export function briefOf(g, more = '') {
  const last = (g.runs || []).slice(-3).map(r => `- ${r.at.slice(0, 16)} ${r.outcome}: ${String(r.summary || '').slice(0, 200)}`).join('\n') || 'This is its first check.';
  return `[GOAL CHECK — "${g.title}", on this device. Nobody wrote to you: its schedule (${g.schedule}) started it.]\n\nThe goal, in their words:\n${g.instruction}${railsBrief(g.rails || {})}${more}\n\nYour last checks:\n${last}\n\nDo what the goal needs now with your tools and report briefly. If nothing needs doing now, answer with just: ${QUIET}`;
}

// Round 122: the next due goal gets its own timer — "in a minute" waited up to another minute for
// the tick. The tick stays (a timer can be late after the computer slept).
let soon = null;
function arm() {
  clearTimeout(soon); soon = null;
  planOnDesktop();
  const next = (goals || []).filter(g => g.state === 'active' && g.nextRunAt != null).map(g => g.nextRunAt).sort((a, b) => a - b)[0];
  if (next == null) return;
  const wait = next - Date.now();
  if (wait < TICK_MS) soon = setTimeout(() => { if (AppState.currentState !== 'background') tick(); }, Math.max(250, wait + 50));
}

// Round 122 (asked: "autonomy in Rust on the client too"): in the desktop app its Rust side keeps the
// time with the host's own rules (rust/vexyline-autonomy) — a hidden window's timers are slowed, its
// clock is not — and says when goals are due. With goals running, closing the window hides it.
const desktopNow = () => { try { return isDesktop(); } catch { return false; } };
/** What the desktop clock gets: the active goals and their next moments. Pure — tested. */
export function desktopPlan(list) {
  // Round 123: reminders and alarms carry their words — the Rust side shows them itself.
  return (list || []).filter(g => g.state === 'active' && g.nextRunAt != null).map(g => ({ id: g.id, schedule: g.schedule, nextRunAt: g.nextRunAt, tzOffsetMin: -new Date().getTimezoneOffset(),
    action: g.action || 'think', ...(g.action === 'notify' || g.action === 'alarm' ? { title: g.title || null, text: String(g.text || g.instruction || '').slice(0, 1000) } : {}) }));
}
function planOnDesktop() {
  if (!desktopNow()) return;
  invoke('autonomy_plan', { goals: desktopPlan(goals) }).catch(() => {});
}

export const configureDeviceGoals = (store) => {
  storeRef = store;
  if (desktopNow()) listen('vexy://goals-due', () => { tick(); });
  load().then(() => tick());
  setInterval(() => { if (AppState.currentState === 'active') tick(); }, TICK_MS);
  AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
};
export function onDeviceGoals(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export async function listDeviceGoals(roomId = null) {
  const all = await load();
  return roomId ? all.filter(g => g.roomId === roomId) : all.slice();
}

/**
 * Which goal a save changes (round 122): the id given; else one of this room with the same title —
 * "change it to 16:40" set a SECOND goal beside the first. Pure — tested.
 */
export function sameGoal(list, g) {
  if (g.id) return (list || []).find(x => x.id === g.id) || null;
  const title = String(g.title || '').trim().toLowerCase();
  if (!title) return null;
  return (list || []).find(x => x.roomId === g.roomId && x.state !== 'done' && String(x.title || '').trim().toLowerCase() === title) || null;
}

export async function saveDeviceGoal(g) {
  await load();
  if (g.schedule != null && !validSchedule(g.schedule)) throw new Error(`Unknown schedule "${g.schedule}" — use every:<minutes>, daily:HH:MM, weekly:mon,thu@HH:MM or at:<ISO time with offset>.`);
  if (g.id && !goals.some(x => x.id === g.id)) throw new Error(`No goal ${g.id} on this device.`);
  const id = sameGoal(goals, g)?.id || `dgl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const prev = goals.find(x => x.id === id);
  const next = {
    runs: [], runsPerDay: 6, state: 'active', ...prev, ...g, id,
    title: String(g.title || prev?.title || g.instruction || '').trim().slice(0, 80) || 'Goal',
    instruction: String(g.instruction ?? prev?.instruction ?? '').trim().slice(0, 4000),
  };
  if (!next.instruction || !next.roomId || !next.assistantId) throw new Error('A goal needs what to do, its room and its assistant.');
  if (readSchedule(next.schedule).kind === 'every' && readSchedule(next.schedule).minutes < 15 && next.action !== 'notify' && next.action !== 'alarm') throw new Error('Checks at most every 15 minutes — for one moment use at:<time>.');
  if (next.state === 'done' && prev?.state === 'done' && g.schedule && g.schedule !== prev.schedule) next.state = 'active';   // a new time for a finished one-time goal
  next.nextRunAt = next.state === 'active' ? nextLocal(next.schedule, Date.now()) : null;
  if (next.state === 'active' && next.nextRunAt == null && readSchedule(next.schedule).kind === 'once') throw new Error('That time has already passed.');
  goals = [...goals.filter(x => x.id !== id), next];
  await save();
  return next;
}

export async function deleteDeviceGoal(id) { await load(); goals = goals.filter(g => g.id !== id); await save(); }

const today = () => new Date().toISOString().slice(0, 10);
const runsToday = (g) => (g.runs || []).filter(r => r.at.slice(0, 10) === today() && r.outcome !== 'skipped').length;

/** Due goals start a check (one at a time per goal). */
// Rooms whose goals were handed to their host this session (round 122).
const handed = new Set();

export async function tick() {
  await load();
  const now = Date.now();
  // A room that now syncs (not encrypted): its goals belong on its host — they ran here unseen by
  // the host's assistant. Handed over once; one the host refuses stays and runs here.
  const rooms = storeRef?.getState()?.rooms?.rooms || [];
  for (const id of new Set(goals.map(g => g.roomId))) {
    const room = rooms.find(r => r.id === id);
    if (!room?.sync || room.e2e || handed.has(id)) continue;
    handed.add(id);
    // eslint-disable-next-line global-require
    require('../server/roomSync').moveGoalsToHost(id).catch(() => {});
  }
  for (const g of goals) {
    if (g.state !== 'active' || g.nextRunAt == null || g.nextRunAt > now || running.has(g.id)) continue;
    // Missed slots while closed: one check now, then the next slot from now.
    g.nextRunAt = nextLocal(g.schedule, now);
    if (readSchedule(g.schedule).kind === 'once') { g.state = 'done'; g.nextRunAt = null; }
    runNow(g.id).catch(() => {});
  }
  await save();
}

/** A reminder's moment: its text in the room as the assistant's message, and a notification when this
 *  device can show one and none was scheduled for it already. */
function say(g, assistant) {
  // eslint-disable-next-line global-require
  const { messageStore } = require('../../db/store');
  const id = `rem_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const text = String(g.text || g.instruction || '').trim();
  try {
    messageStore.add(g.roomId, {
      id, clientMessageId: id, userId: assistant.id, assistantId: assistant.id, displayName: assistant.name, avatarColor: assistant.avatarColor || null,
      originalText: `🔔 ${text}`, role: 'assistant', isOwn: false, createdAt: new Date().toISOString(), reminder: true,
    });
  } catch { /* the room is gone */ }
  // Round 123: an ALARM rings here too (the app's ringtone and vibration, up to 45 s) — on a phone the
  // notification scheduled for it rings on the calls channel even with the app closed.
  if (g.action === 'alarm') {
    try {
      // eslint-disable-next-line global-require
      require('../calls/ringtone').startRinging(`alarm:${g.roomId}`);
    } catch { /* no sound here */ }
  }
  // Already scheduled on the phone — or, on the desktop, shown by its Rust side when due (round 123).
  if (g.notified || desktopNow()) return;
  try {
    // eslint-disable-next-line global-require
    const N = require('expo-notifications');
    N.getPermissionsAsync?.().then((p) => { if (p?.granted) N.scheduleNotificationAsync({ content: { title: assistant.name || 'Reminder', body: text, data: { kind: g.action === 'alarm' ? 'alarm' : 'reminder', roomId: g.roomId }, ...(g.action === 'alarm' ? { sound: 'call_ring.mp3' } : {}) }, trigger: g.action === 'alarm' ? { channelId: 'calls' } : null }).catch(() => {}); }).catch(() => {});
  } catch { /* no notifications in this build */ }
}

/** A check now ("Check now", or due). */
export async function runNow(id) {
  await load();
  const g = goals.find(x => x.id === id);
  if (!g || running.has(id)) return false;
  const log = (outcome, summary) => {
    g.runs = [...(g.runs || []), { at: new Date().toISOString(), outcome, summary: String(summary || '').slice(0, 400) }].slice(-MAX_RUNS_KEPT);
    g.lastRunAt = new Date().toISOString();
    save();
  };
  const st = storeRef?.getState();
  const room = (st?.rooms?.rooms || []).find(r => r.id === g.roomId);
  const assistant = (st?.contacts?.contacts || []).find(c => c.id === g.assistantId);
  if (!room || !assistant) { log('failed', !room ? 'Its room is gone.' : 'Its assistant is gone.'); return false; }
  // A reminder (round 122): the text, as the assistant's message in the room — no model, no limits.
  if (g.action === 'notify' || g.action === 'alarm') { say(g, assistant); log('acted', g.text || g.instruction); return true; }
  if (runsToday(g) >= (g.runsPerDay || 6)) { log('skipped', 'Today\'s checks are used.'); return false; }
  running.add(id);
  // Round 123: its sources (new items, changed pages — as data) and its rules, held for this room
  // while the check runs: the agent loop asks them before every tool.
  let more = '';
  const rails = g.rails && !railsEmpty(g.rails) ? g.rails : null;
  if (rails?.sources?.length) {
    try {
      // eslint-disable-next-line global-require
      const { readPage } = require('../search/readPage');
      const got = await sourcesNow(rails.sources, g.sourcesLast, {
        // On the desktop its Rust side fetches (public addresses only, no browser CORS).
        fetchRaw: async (url) => { if (desktopNow()) { const r = await invoke('autonomy_fetch', { url }); return { type: r.type, text: r.text }; } const r = await fetch(url, { headers: { Accept: 'application/rss+xml, application/atom+xml, application/json, text/xml, text/html;q=0.8' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return { type: (r.headers.get('content-type') || '').toLowerCase(), text: (await r.text()).slice(0, 2_000_000) }; },
        readText: async (url) => (await readPage(url, { maxChars: 6000 })).text,
      });
      g.sourcesLast = got.last; more = got.text;
    } catch { /* the check goes on without them */ }
  }
  if (rails) holdRails(g.roomId, rails);
  const release = () => { if (rails) releaseRails(g.roomId); };
  // eslint-disable-next-line global-require
  const { sendAssistantMessage } = require('../chat/assistantTurns');
  // eslint-disable-next-line global-require
  const { messageStore } = require('../../db/store');
  return new Promise((resolve) => {
    let ids = null;
    const done = (text) => {
      running.delete(id);
      release();
      const t = String(text || '').trim();
      if (text == null) log('failed', 'It could not answer here.');
      else if (!t || t === QUIET || t === '-') {
        log('nothing', 'Nothing to do.');
        // A quiet check leaves no trace in the room.
        if (ids) try { messageStore.remove(g.roomId, [ids.userMessageId, ids.replyId].filter(Boolean)); } catch { /* gone */ }
      } else log('acted', t);
      resolve(true);
    };
    Promise.resolve(sendAssistantMessage({ roomId: g.roomId, assistant, text: briefOf(g, more), shownAs: `⏱ ${g.title}`, onFinished: done }))
      .then((r) => { ids = r; if (!r && running.has(id)) { running.delete(id); release(); log('failed', 'It could not start here.'); resolve(false); } })
      .catch((e) => { running.delete(id); release(); log('failed', e?.message || 'It could not start here.'); resolve(false); });
  });
}
