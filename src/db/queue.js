/**
 * How writes (and reads) reach SQLite. The single rule:
 *
 *   ONE CONNECTION, ONE FIFO QUEUE, FOR EVERY STATEMENT.
 *
 * Every module that touches the database imports `queued` / `transaction`
 * from here. No module keeps its own promise chain over the connection.
 *
 * WHY
 *   expo-sqlite's async API multiplexes one connection. A transaction on it is
 *   not isolated from other async calls on the same connection: a statement
 *   issued while another caller is between BEGIN and COMMIT joins that
 *   transaction, and a rollback takes it with it. Before this file owned the
 *   rule there were four private queues (this one, messages.js, snapshots.js,
 *   rag/ingest.js), so an ingest transaction could swallow a message insert.
 *   With one queue, a transaction runs as ONE queue item and nothing can land
 *   inside it.
 *
 *   Reads go through the queue too. messageStore fires writes without
 *   awaiting them and relies on a later read seeing them; FIFO gives that.
 *
 * WHAT A QUEUED FUNCTION MAY DO
 *   Only run SQL on the `db` it is given. Never await network, a model, a
 *   timer or another queued() call inside it: the whole app's database waits
 *   behind it (and a nested queued() deadlocks). Bulk work is split into
 *   bounded transactions with the slow part outside — see rag/ingest.js,
 *   which embeds over the network between short write transactions.
 *
 * REJECTED ALTERNATIVE
 *   A second connection with exclusive transactions for bulk ingestion. At
 *   phone scale a document's chunks commit in milliseconds, so the isolation
 *   isn't needed, and under WAL a second writer brings SQLITE_BUSY handling we
 *   would have to get right everywhere. Revisit only if a single write
 *   transaction measurably stalls the UI (then: a dedicated connection used
 *   by one module, still never interleaved with this queue's transactions).
 */
import { getDB } from './db';

/*
 * TWO LANES (added when replies were measurably waiting behind background
 * work). Foreground: anything a person is waiting for — a reply's history,
 * facts, notes, knowledge, messages. Background: map syncs, indexing,
 * cleanup (`{ background: true }`). The runner always takes the next
 * FOREGROUND item first; within a lane order is FIFO, and each item still
 * runs alone (a transaction is one item), so the isolation rule above holds.
 *
 * A background item never overtakes an earlier foreground one; a foreground
 * item may overtake queued background ones — so background work must not be
 * something a foreground read depends on. It isn't: maps and indexes are
 * derived data, read with tolerance for being a moment behind.
 *
 * Every item is TIMED with a label, so "why was that slow" has an answer:
 * queueStats() for the live state, queueWindow() for what ran in a period.
 */
const lanes = { fg: [], bg: [] };
let running = null;                 // { label, lane, startedAt }
const recent = [];                  // ring buffer: { label, lane, waitMs, runMs, at }
const RECENT_MAX = 300;

function pump() {
  if (running) return;
  const item = lanes.fg.shift() || lanes.bg.shift();
  if (!item) return;
  const startedAt = Date.now();
  running = { label: item.label, lane: item.lane, startedAt };
  (async () => {
    try { item.resolve(await item.fn(await getDB())); } catch (e) { item.reject(e); }
    const end = Date.now();
    recent.push({ label: item.label, lane: item.lane, waitMs: startedAt - item.enqueuedAt, runMs: end - startedAt, at: startedAt, end });
    if (recent.length > RECENT_MAX) recent.shift();
    running = null;
    pump();
  })();
}

/**
 * Run `fn(db)` after everything queued before it IN ITS LANE (foreground
 * first). Resolves with fn's result.
 * @param opts  { label, background }  — label shows up in diagnostics.
 */
export function queued(fn, { label = 'db', background = false } = {}) {
  return new Promise((resolve, reject) => {
    const lane = background ? 'bg' : 'fg';
    lanes[lane].push({ fn, resolve, reject, label, lane, enqueuedAt: Date.now() });
    pump();
  });
}

/**
 * `fn(db)` inside BEGIN…COMMIT, as a single queue item. Rolls back on throw
 * and rethrows. Resolves with fn's result.
 */
export function transaction(fn, opts) {
  return queued(async (db) => {
    let out;
    await db.withTransactionAsync(async () => { out = await fn(db); });
    return out;
  }, opts);
}

/** Live: what runs now, what waits in each lane. */
export function queueStats() {
  return {
    running: running ? { ...running, forMs: Date.now() - running.startedAt } : null,
    waiting: { foreground: lanes.fg.length, background: lanes.bg.length },
    waitingLabels: [...lanes.fg, ...lanes.bg].slice(0, 12).map(i => `${i.lane}:${i.label}`),
  };
}

/**
 * What the database did between two times: per label, how long it ran and
 * how long foreground items waited. Used by a reply's timeline to say how
 * much of its preparation was spent waiting behind other work.
 */
export function queueWindow(from, to = Date.now()) {
  const byLabel = {};
  let fgWait = 0;
  for (const r of recent) {
    if (r.end < from || r.at > to) continue;
    const overlap = Math.max(0, Math.min(r.end, to) - Math.max(r.at, from));
    const k = `${r.lane}:${r.label}`;
    byLabel[k] = (byLabel[k] || 0) + overlap;
    if (r.lane === 'fg' && r.at >= from) fgWait += r.waitMs;
  }
  const background = Object.entries(byLabel).filter(([k]) => k.startsWith('bg:'))
    .reduce((n, [, v]) => n + v, 0);
  return { byLabel, backgroundMs: background, foregroundWaitMs: fgWait };
}

/** The slowest recent items (diagnostics). */
export const slowestRecent = (n = 8) => [...recent].sort((a, b) => (b.runMs + b.waitMs) - (a.runMs + a.waitMs)).slice(0, n);
