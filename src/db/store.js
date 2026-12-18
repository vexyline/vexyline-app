import * as repo from './messages';
import { previewFrom } from '../features/rooms/previewKind';

/**
 * In-memory message windows over SQLite.
 *
 * Changes land in memory first and on disk after; the UI never waits on
 * SQLite. That's safe because repo runs statements in call order: a first
 * page requested after a write always sees that write.
 */

const MAX_WINDOWS = 8;
const EMPTY = Object.freeze({ data: [], hasMore: false, loading: true, loadingMore: false });

const windows = new Map();     // roomId -> { data, hasMore, loading, loadingMore }
const subs = new Map();        // roomId -> Set<listener>
const lru = [];
const inflight = new Map();    // roomId -> first-page promise

const previews = new Map();    // roomId -> { id, originalText, createdAt } | null
const previewSubs = new Map();
let backfill = null;
let backfillDone = false;

let activitySink = null;
let pageHook = null;     // (rows) => Promise: preload what renders with a page

// Date.now() alone gave two messages added in the same millisecond the same
// seq (a user message and its assistant placeholder), so their order was
// arbitrary and paging on `seq <` skipped one of them.
let lastSeq = 0;
const nextSeq = () => { lastSeq = Math.max(Date.now(), lastSeq + 1); return lastSeq; };

const warn = label => e => console.warn(`[db] ${label}`, e);

/**
 * A message that arrives into the loaded window goes to its place in TIME (round 82): one written
 * earlier but delivered late — a voice message still uploading, another device's history — was put
 * at the bottom, after what you had just sent, until the room was read again. `data` is newest
 * first. Pure — tested.
 */
export function placeBySeq(data, m) {
  const s = Number(m?.seq) || 0;
  const at = data.findIndex(x => (Number(x?.seq) || 0) <= s);
  if (at === -1) return [...data, m];
  return [...data.slice(0, at), m, ...data.slice(at)];
}
const matches = (m, id) => m.id === id || (m.clientMessageId != null && m.clientMessageId === id);

const setOf = (map, roomId) => {
  let s = map.get(roomId);
  if (!s) { s = new Set(); map.set(roomId, s); }
  return s;
};
const emit = roomId => subs.get(roomId)?.forEach(l => l());

// CHANGES made on this device (add / edit / patch / remove) for listeners
// outside the UI — the server sync (services/server/roomSync). Messages that
// came FROM a server go through receive() and are not announced back.
const changeListeners = new Set();
const announce = (kind, roomId, ids) => changeListeners.forEach((l) => { try { l(kind, roomId, ids); } catch { /* a listener's problem */ } });
const isSubscribed = roomId => !!subs.get(roomId)?.size;

// ── Previews ──────────────────────────────────────────────────────────────

const previewOf = (w) => {
  for (const m of w?.data || []) { const p = previewFrom(m); if (p) return p; }
  return null;
};
const json = (x) => { if (!x) return null; try { return JSON.parse(x); } catch { return null; } };
const rowPreview = r => previewFrom({
  id: r.id, originalText: r.original_text, createdAt: r.created_at,
  audio: json(r.audio), attachments: json(r.attachments), artifactId: r.artifact_id ?? null, artifactIds: json(r.artifact_ids),
});
/**
 * Round 115 — "when we sign in … it is loading chats many times and many updates and last message on
 * rooms is getting updated don't know how many times": a catch-up delivers a room's history message
 * by message, and each one told the room's card to paint again. Cards are told once per burst now
 * (the next tick), and a message OLDER than the card's is not shown as the last one.
 */
const previewDirty = new Set();
let previewTick = null;
const notifyPreview = (roomId) => {
  if (!previewSubs.get(roomId)?.size) return;
  previewDirty.add(roomId);
  if (previewTick) return;
  previewTick = setTimeout(() => {
    previewTick = null;
    const rooms = [...previewDirty]; previewDirty.clear();
    for (const r of rooms) previewSubs.get(r)?.forEach(l => l());
  }, 16);
};
/** Is `next` the room's last message, against the card's? (Undated: yes.) Pure — tested. */
export function newerPreview(cur, next) {
  if (!cur || !next || !cur.createdAt || !next.createdAt) return true;
  return String(next.createdAt) >= String(cur.createdAt);
}

const setPreview = (roomId, next) => {
  const cur = previews.get(roomId);
  if (cur === next || (cur && next && cur.id === next.id && cur.originalText === next.originalText && cur.media === next.media && cur.mediaCount === next.mediaCount)) return;
  previews.set(roomId, next);
  notifyPreview(roomId);
};

// One query for every room, the first time any card subscribes.
const ensureBackfill = () => {
  if (backfill) return;
  backfill = repo.latestMessagePerRoom()
    .then((rows) => {
      for (const r of rows) {
        if (!previews.has(r.room_id)) setPreview(r.room_id, rowPreview(r));  // a loaded window is newer
      }
      // Rooms without messages have no row. They flip from "unknown" to
      // "empty" here; before, their cards stayed blank forever.
      backfillDone = true;
      for (const roomId of previewSubs.keys()) {
        if (!previews.has(roomId)) notifyPreview(roomId);
      }
    })
    .catch((e) => { console.warn('[db] previews', e); backfill = null; });
};

// For changes to a room whose window isn't loaded, so nothing recomputed it.
const refreshColdPreview = (roomId) => {
  repo.latestMessage(roomId)
    .then((r) => { if (!loaded(roomId)) setPreview(roomId, r ? rowPreview(r) : null); })
    .catch(warn('preview'));
};

// ── Windows ───────────────────────────────────────────────────────────────

const loaded = (roomId) => {
  const w = windows.get(roomId);
  return w && !w.loading ? w : null;
};

const setWindow = (roomId, patch) => {
  const next = { ...(windows.get(roomId) || EMPTY), ...patch };
  windows.set(roomId, next);
  emit(roomId);
  if ('data' in patch) setPreview(roomId, previewOf(next));
  return next;
};

const touch = (roomId) => {
  const i = lru.indexOf(roomId);
  if (i !== -1) lru.splice(i, 1);
  lru.push(roomId);
  // One bounded pass. With more subscribed rooms than MAX_WINDOWS the old
  // `while` re-queued them forever and froze the JS thread.
  for (let n = lru.length; n > 0 && lru.length > MAX_WINDOWS; n--) {
    const drop = lru.shift();
    if (drop !== roomId && !isSubscribed(drop)) windows.delete(drop);
    else lru.push(drop);
  }
};

const untrack = (roomId) => {
  const i = lru.indexOf(roomId);
  if (i !== -1) lru.splice(i, 1);
};

/**
 * Apply `update(window) -> patch | null` now if the room is loaded, or once
 * its in-flight first page lands. Otherwise there's nothing in memory to
 * change, and the disk write alone is enough.
 */
const afterLoad = (roomId, update) => {
  const apply = () => {
    const w = loaded(roomId);
    if (!w) return false;
    const patch = update(w);
    if (patch) setWindow(roomId, patch);
    return true;
  };
  if (!apply()) inflight.get(roomId)?.then(apply);
};

/** Map one message (by id or client id) in memory. */
const updateMessage = (roomId, id, fn) => afterLoad(roomId, (w) => {
  let hit = false;
  const data = w.data.map((m) => {
    if (!matches(m, id)) return m;
    hit = true;
    return fn(m);
  });
  return hit ? { data } : null;
});

const fetchFirstPage = (roomId) => {
  const existing = inflight.get(roomId);
  if (existing) return existing;
  const p = repo.listMessages(roomId)
    .catch((e) => { console.warn('[db] listMessages', e); return []; })
    // Things drawn WITH the messages (the "Noted" chip) are read before the
    // page is shown, so nothing appears a moment later and shifts the list.
    // Capped: a slow read never holds the conversation back.
    .then(rows => (pageHook
      ? Promise.race([Promise.resolve(pageHook(rows)).catch(() => {}), new Promise(r => setTimeout(r, 120))]).then(() => rows)
      : rows))
    .then((rows) => {
      // clear() settled the window while this was reading: its answer wins.
      const cur = loaded(roomId);
      if (cur) return cur.data;
      // Evicted while loading and nobody is watching: keep the preview, not
      // an untracked window the LRU could never evict again.
      if (!lru.includes(roomId) && !isSubscribed(roomId)) {
        setPreview(roomId, previewOf({ data: rows }));
        return rows;
      }
      setWindow(roomId, {
        data: rows, hasMore: rows.length >= repo.PAGE, loading: false, loadingMore: false,
      });
      return rows;
    })
    .finally(() => inflight.delete(roomId));
  inflight.set(roomId, p);
  return p;
};

// ── Public API ────────────────────────────────────────────────────────────

/**
 * Opening a room: a message still "translating" that nothing is working on
 * (left over from a crash or an old bug) stops spinning — your own after a
 * minute, a reply after ten (long replies are legitimately slow; a live reply
 * clears its own flag when it ends).
 */
const STALE_USER_MS = 60 * 1000;
const STALE_REPLY_MS = 10 * 60 * 1000;
function settleStale(roomId) {
  const w = windows.get(roomId);
  if (!w?.data?.length) return;
  const now = Date.now();
  for (const m of w.data) {
    if (!m?.isTranslating) continue;
    const age = now - (Date.parse(m.createdAt) || now);
    if (age > (m.role === 'assistant' ? STALE_REPLY_MS : STALE_USER_MS)) messageStore.patch(roomId, m.id, { isTranslating: false, activity: null });
  }
}

export const messageStore = {
  /** Every room's latest message, loaded now (the boot gate awaits it, so the
   *  conversation list never opens with blank previews). */
  warmPreviews() { ensureBackfill(); return backfill || Promise.resolve(); },
  subscribe(roomId, l) {
    const s = setOf(subs, roomId);
    s.add(l);
    return () => s.delete(l);
  },
  snapshot(roomId) { return windows.get(roomId) || EMPTY; },
  peek(roomId) { return windows.get(roomId); },   // undefined = never loaded
  setActivitySink(fn) { activitySink = fn; },
  setPageHook(fn) { pageHook = fn; },

  async load(roomId) {
    if (!roomId) return;
    touch(roomId);
    if (loaded(roomId)) { settleStale(roomId); emit(roomId); return; }   // warm: paint now
    await fetchFirstPage(roomId);                    // joins any in-flight prefetch
  },

  /** First page without subscribing. Safe to call repeatedly. */
  prefetch(roomId) {
    if (!roomId) return;
    touch(roomId);
    if (loaded(roomId) || inflight.has(roomId)) return;
    fetchFirstPage(roomId);
  },

  /**
   * Paging has its own flag. Reusing `loading` made the room look cold while
   * a page was in flight, so a message sent meanwhile took the cold path and
   * never appeared.
   */
  async loadMore(roomId) {
    const w = windows.get(roomId);
    if (!w || w.loading || w.loadingMore || !w.hasMore) return;
    const oldest = w.data[w.data.length - 1];
    setWindow(roomId, { loadingMore: true });

    let older;
    try {
      older = await repo.listMessages(roomId, {
        before: oldest ? { seq: oldest.seq, id: oldest.id } : null,
      });
    } catch (e) {
      console.warn('[db] loadMore', e);
      // Stop paging instead of retrying on every onEndReached.
      if (windows.get(roomId)) setWindow(roomId, { loadingMore: false, hasMore: false });
      return;
    }

    // Read the window again: messages may have arrived during the await, and
    // appending to the old copy dropped them.
    const cur = windows.get(roomId);
    if (!cur) return;   // evicted meanwhile
    const seen = new Set(cur.data.map(m => m.id));
    setWindow(roomId, {
      data: [...cur.data, ...older.filter(m => !seen.has(m.id))],
      hasMore: older.length >= repo.PAGE,
      loadingMore: false,
    });
  },

  /**
   * Make sure the window reaches back to `messageId` (one read, not page after
   * page). → true when it is in the window afterwards.
   */
  async loadTo(roomId, messageId) {
    const w = windows.get(roomId);
    if (w?.data?.some(m => m.id === messageId)) return true;
    if (!repo.listMessagesDownTo) return false;
    const rows = await repo.listMessagesDownTo(roomId, messageId).catch(() => null);
    if (!rows?.length) return false;
    const cur = windows.get(roomId);
    if (!cur) return false;
    const seen = new Set(rows.map(m => m.id));
    // Newer messages that arrived meanwhile stay on top; older loaded ones below.
    const newer = cur.data.filter(m => !seen.has(m.id) && (m.seq ?? 0) > (rows[0]?.seq ?? 0));
    const older = cur.data.filter(m => !seen.has(m.id) && (m.seq ?? 0) < (rows[rows.length - 1]?.seq ?? 0));
    setWindow(roomId, { data: [...newer, ...rows, ...older], hasMore: cur.hasMore || older.length === 0, loading: false });
    return true;
  },

  /** Optimistic: memory first, disk after. */
  /**
   * `message.ephemeral` — a side reply only this user sees (a spirit asked
   * from the composer): it lives in the window for this session and is NEVER
   * written to SQLite, so it doesn't join the conversation or its history.
   */
  add(roomId, message) {
    const m = { ...message, roomId, seq: nextSeq() };
    if (!m.ephemeral) repo.insertMessage(m).catch(warn('insert'));
    if (!m.ephemeral) announce('add', roomId, [m.id]);
    // Every new message, warm or cold. Before, only the cold path reported it.
    activitySink?.(roomId, m.createdAt || new Date().toISOString());

    const w = loaded(roomId);
    if (w) {
      setWindow(roomId, { data: [m, ...w.data] });
      return m;
    }
    // Cold: never fake a loaded window. Update the card now; a page already
    // being read may predate the insert, so merge into it when it lands.
    setPreview(roomId, previewOf({ data: [m] }));
    afterLoad(roomId, cur => (cur.data.some(x => x.id === m.id) ? null : { data: [m, ...cur.data] }));
    return m;
  },

  /**
   * A message from the server. The echo of our own optimistic message (same
   * clientMessageId) replaces that copy in place, keeping its position and
   * translations. Anything else is a new message.
   */
  receive(roomId, message, { seq = null } = {}) {
    if (!message?.id) return null;
    const cid = message.clientMessageId || null;
    const echo = !!cid && cid !== message.id;
    // `seq`: its place in time (a message synced from another device keeps
    // the time it was written, not the time it arrived).
    const incoming = { ...message, roomId, seq: seq ?? nextSeq() };

    if (echo) repo.adoptClientMessage(cid, message.id).catch(warn('adopt'));
    repo.insertMessage(incoming).catch(warn('receive'));   // upsert: an existing row keeps its seq

    const find = w => w.data.findIndex(m => m.id === message.id || (cid && m.clientMessageId === cid));
    const merge = (w) => {
      const i = find(w);
      if (i === -1) return { data: placeBySeq(w.data, incoming) };
      const data = w.data.slice();
      data[i] = { ...data[i], ...message, roomId, seq: data[i].seq };
      return { data };
    };

    const w = loaded(roomId);
    if (w) {
      const isNew = find(w) === -1;
      setWindow(roomId, merge(w));
      if (isNew) activitySink?.(roomId, incoming.createdAt || new Date().toISOString());
      return incoming;
    }

    afterLoad(roomId, merge);
    if (!echo) {
      const p = previewOf({ data: [incoming] });
      if (newerPreview(previews.get(roomId), p)) setPreview(roomId, p);
      activitySink?.(roomId, incoming.createdAt || new Date().toISOString());
    }
    return incoming;
  },

  /** New text invalidates translations and audio: they described text that no longer exists. */
  edit(roomId, id, text) {
    const editedAt = new Date().toISOString();
    updateMessage(roomId, id, m => ({
      ...m, originalText: text, editedAt, translations: {}, audio: null, viewLang: null,
    }));
    repo.patchMessage(id, { originalText: text, editedAt, viewLang: null, audio: null })
      .catch(warn('edit'));
    repo.dropAllTranslations(id).catch(warn('edit'));
    if (!loaded(roomId)) refreshColdPreview(roomId);
    announce('edit', roomId, [id]);
  },

  patch(roomId, id, patch) {
    // An ephemeral message has no row to update.
    if (loaded(roomId)?.data.some(x => x.id === id && x.ephemeral)) {
      const w = loaded(roomId);
      setWindow(roomId, { data: w.data.map(x => (x.id === id ? { ...x, ...patch } : x)) });
      return;
    }
    updateMessage(roomId, id, m => ({ ...m, ...patch }));
    repo.patchMessage(id, patch).catch(warn('patch'));
    announce('patch', roomId, [id]);
  },

  /**
   * `generating`, `progress` and `error` stay in memory: writing SQLite per
   * progress tick is wasted, and a killed app would come back on a spinner.
   * `ready` and removal are persisted, even if the window is gone.
   */
  setAudio(roomId, id, audio) {
    updateMessage(roomId, id, m => ({
      ...m, audio: audio === null ? null : { ...(m.audio || {}), ...audio },
    }));
    if (audio !== null && audio.status !== 'ready') return;
    let stored = null;
    if (audio) {
      const { progress, ...rest } = audio;
      stored = rest;
    }
    repo.patchMessage(id, { audio: stored }).catch(warn('audio'));
  },

  subscribePreview(roomId, l) {
    ensureBackfill();
    const s = setOf(previewSubs, roomId);
    s.add(l);
    return () => s.delete(l);
  },

  /** undefined = not known yet, null = no messages. */
  preview(roomId) {
    const p = previews.get(roomId);
    return p === undefined && backfillDone ? null : p;
  },

  setTranslation(roomId, id, lang, text, engine = null) {
    updateMessage(roomId, id, m => ({
      ...m, translations: { ...m.translations, [lang]: text }, isTranslating: false,
      translationEngines: engine ? { ...(m.translationEngines || {}), [lang]: engine } : m.translationEngines,
    }));
    repo.saveTranslation(id, lang, text, engine).catch(warn('translation'));
  },

  removeTranslation(roomId, id, lang) {
    updateMessage(roomId, id, (m) => {
      const next = { ...m.translations };
      delete next[lang];
      return { ...m, translations: next };
    });
    repo.dropTranslation(id, lang).catch(warn('translation'));
  },

  /** Deletes from disk even when the room isn't loaded. Before, that returned early. */
  remove(roomId, ids) {
    if (!ids?.length) return;
    const set = new Set(ids);
    afterLoad(roomId, (w) => {
      const data = w.data.filter(m => !set.has(m.id) && !set.has(m.clientMessageId));
      return data.length === w.data.length ? null : { data };
    });
    repo.deleteMessages(ids).catch(warn('delete'));
    if (!loaded(roomId)) refreshColdPreview(roomId);
    announce('remove', roomId, ids);
  },

  /** (kind: 'add' | 'edit' | 'patch' | 'remove', roomId, ids) for changes made here. → unsubscribe */
  onChange(l) { changeListeners.add(l); return () => changeListeners.delete(l); },

  /** The message as it is now: from the window when loaded, else from disk. */
  async get(roomId, id) {
    const m = loaded(roomId)?.data.find(x => matches(x, id));
    return m || repo.getMessage(id);
  },

  /**
   * Re-read a loaded room from disk (messages arrived out of time order) —
   * IN PLACE: the old window stays on screen until the new one is read
   * (round 38 B12: deleting it first showed the skeleton to everyone in a
   * busy room).
   */
  reload(roomId) {
    if (!loaded(roomId)) return;
    repo.listMessages(roomId)
      .then((rows) => {
        if (!loaded(roomId)) return;
        setWindow(roomId, { data: rows, hasMore: rows.length >= repo.PAGE, loading: false, loadingMore: false });
      })
      .catch((e) => console.warn('[db] reload', e));
  },

  /** Empties the room but keeps it (clear history). */
  clear(roomId) {
    setWindow(roomId, { data: [], hasMore: false, loading: false, loadingMore: false });
    touch(roomId);   // the window it just created is tracked, so it can be evicted
    repo.clearRoom(roomId).catch(warn('clear'));
  },

  /** The room itself is gone: drop its messages, window and preview. */
  forget(roomId) {
    windows.delete(roomId);
    untrack(roomId);
    setPreview(roomId, null);
    emit(roomId);
    repo.clearRoom(roomId).catch(warn('forget'));
  },

  /** Memory ceiling. Never drops a window something is subscribed to. */
  evictAllBut(keep = []) {
    const k = new Set(keep);
    for (const id of [...windows.keys()]) {
      if (k.has(id) || isSubscribed(id)) continue;
      windows.delete(id);
      untrack(id);
    }
  },
};
